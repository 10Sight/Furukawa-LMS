/**
 * In-memory active-editor lock & per-sheet save mutex for LPA Observation PDCA Sheets.
 * Tracks which users are actively editing which row, automatically expires stale locks,
 * and serializes save requests per sheet so simultaneous API calls cannot overwrite each other.
 */

export const LOCK_TTL_MS = 30_000;

// Map<sheetId, Map<lockKey, EditorLock>>
const activeEditorsBySheet = new Map();

// Map<sheetId, Promise<void>>
const saveMutexBySheet = new Map();

/**
 * Determine whether a PDCA sheet belongs to the LPA Observation PDCA module.
 */
export const isLpaPdcaSheet = (recordId, body = null, record = null) => {
    const idStr = String(recordId || record?.recordId || record?.id || '').trim().toUpperCase();
    if (idStr.startsWith('PDCA-LPA-')) return true;

    const candidates = [
        body?.lpaCategory,
        body?.category,
        body?.topic,
        body?.headerInfo?.topicName,
        record?.lpaCategory,
        record?.category,
        record?.topic,
    ];
    return candidates.some((val) => {
        const s = String(val || '').toLowerCase();
        return s.includes('lpa observation') || s === 'assembly' || s === 'cc' || s === 'c&c';
    });
};

/**
 * Normalize authenticated user identity for lock tracking and conflict reporting.
 */
export const resolveEditorIdentity = (user = {}) => {
    const userId = user?.id ?? user?._id ?? user?.userId ?? '';
    const employeeId = String(user?.empId || user?.employeeId || user?.code || user?.userName || userId || '').trim();
    const employeeName = String(user?.fullName || user?.name || user?.userName || employeeId || 'Unknown User').trim();
    const userKey = String(employeeId || userId || employeeName).trim().toUpperCase();
    return {
        userId: String(userId || employeeId || ''),
        employeeId,
        employeeName,
        userKey,
    };
};

const getSheetLockMap = (sheetId) => {
    const key = String(sheetId || '').trim();
    if (!key) return null;
    if (!activeEditorsBySheet.has(key)) {
        activeEditorsBySheet.set(key, new Map());
    }
    return activeEditorsBySheet.get(key);
};

const pruneExpiredLocks = (sheetId, now = Date.now()) => {
    const key = String(sheetId || '').trim();
    const lockMap = activeEditorsBySheet.get(key);
    if (!lockMap) return;
    for (const [lockKey, entry] of lockMap.entries()) {
        if (!entry || now - entry.lastActivityAt > LOCK_TTL_MS) {
            lockMap.delete(lockKey);
        }
    }
    if (lockMap.size === 0) {
        activeEditorsBySheet.delete(key);
    }
};

const buildLockKey = (identity, sessionId) => {
    const cleanSession = String(sessionId || '').trim();
    return cleanSession ? `${identity.userKey}::${cleanSession}` : identity.userKey;
};

/**
 * Register or refresh an active editing lock for a user/session on a sheet row.
 */
export const upsertActiveEditor = ({ sheetId, user, sessionId = '', rowNumber = null }) => {
    const key = String(sheetId || '').trim();
    if (!key) return null;

    const now = Date.now();
    pruneExpiredLocks(key, now);

    const identity = resolveEditorIdentity(user);
    if (!identity.userKey) return null;

    const lockMap = getSheetLockMap(key);
    const lockKey = buildLockKey(identity, sessionId);
    const parsedRow = Number(rowNumber);

    const entry = {
        sheetId: key,
        userId: identity.userId,
        userKey: identity.userKey,
        employeeId: identity.employeeId,
        employeeName: identity.employeeName,
        sessionId: String(sessionId || '').trim(),
        rowNumber: Number.isInteger(parsedRow) && parsedRow > 0 ? parsedRow : null,
        status: 'editing',
        lastActivityAt: now,
    };

    lockMap.set(lockKey, entry);
    return entry;
};

/**
 * Release an active editing lock when a user stops editing, saves, navigates away, or closes the tab.
 */
export const releaseActiveEditor = ({ sheetId, user, sessionId = '' }) => {
    const key = String(sheetId || '').trim();
    const lockMap = activeEditorsBySheet.get(key);
    if (!lockMap) return false;

    const identity = resolveEditorIdentity(user);
    const cleanSession = String(sessionId || '').trim();
    let removed = false;

    if (cleanSession) {
        removed = lockMap.delete(buildLockKey(identity, cleanSession));
    } else if (identity.userKey) {
        for (const [lockKey, entry] of lockMap.entries()) {
            if (entry.userKey === identity.userKey) {
                lockMap.delete(lockKey);
                removed = true;
            }
        }
    }

    if (lockMap.size === 0) {
        activeEditorsBySheet.delete(key);
    }
    return removed;
};

/**
 * Return non-stale active editors for a sheet, optionally excluding the requesting user/session.
 */
export const getActiveEditors = (sheetId, { excludeUser = null, excludeSessionId = '' } = {}) => {
    const key = String(sheetId || '').trim();
    if (!key) return [];

    const now = Date.now();
    pruneExpiredLocks(key, now);

    const lockMap = activeEditorsBySheet.get(key);
    if (!lockMap || lockMap.size === 0) return [];

    const excludeIdentity = excludeUser ? resolveEditorIdentity(excludeUser) : null;
    const cleanExcludeSession = String(excludeSessionId || '').trim();

    const editors = [];
    for (const entry of lockMap.values()) {
        if (cleanExcludeSession && entry.sessionId && entry.sessionId === cleanExcludeSession) {
            continue;
        }
        if (excludeIdentity?.userKey && entry.userKey === excludeIdentity.userKey) {
            continue;
        }
        editors.push({
            employeeName: entry.employeeName,
            employeeId: entry.employeeId,
            rowNumber: entry.rowNumber,
            status: entry.status,
            lastActivityAt: entry.lastActivityAt,
        });
    }

    return editors;
};

/**
 * Serialize async operations (such as savePDCASheet) per sheetId to prevent race conditions
 * from simultaneous API requests.
 */
export const withSheetSaveMutex = async (sheetId, fn) => {
    const key = String(sheetId || '').trim() || '__default__';
    const prev = saveMutexBySheet.get(key) || Promise.resolve();
    let releaseNext;
    const next = new Promise((resolve) => {
        releaseNext = resolve;
    });
    const chained = prev.then(() => next);
    saveMutexBySheet.set(key, chained);

    try {
        await prev;
        return await fn();
    } finally {
        releaseNext();
        if (saveMutexBySheet.get(key) === chained) {
            saveMutexBySheet.delete(key);
        }
    }
};

/**
 * Clear all locks (intended for unit tests only).
 */
export const _resetAllEditLocksForTest = () => {
    activeEditorsBySheet.clear();
    saveMutexBySheet.clear();
};
