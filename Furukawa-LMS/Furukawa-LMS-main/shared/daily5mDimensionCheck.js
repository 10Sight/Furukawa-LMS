// Daily 5M "Dimension Check (Every 2 hours)" rules, shared by the admin UI and the server.
//
// Each row has three checks that are filled in order: the 2nd opens once the 1st is complete and
// the 3rd once the 2nd is complete. Saving the sheet (Save) or mailing it (Mail) locks every
// complete check of an active row
// (rec_N_DimCheckLockedCount: 1, 2 or 3). Once all three are locked the whole row is locked
// (rec_N_DimCheckLocked). Only an admin, with a remark, changes a locked check or row; row
// approve/reject still works on a locked row.

import { rowKey, isRowActive, DAILY_5M_MAX_ROWS } from './daily5mRowStatus.js';

// Fields of the 1st, 2nd and 3rd check per form type. A check is complete when all its fields are
// filled (Crimping: C/H Std + Obs and Length Std + Obs; type N/A where one does not apply).
export const DIM_CHECK_STAGES = Object.freeze({
    standard: Object.freeze([['Cont_Dim_1'], ['Cont_Dim_2'], ['Cont_Dim_3']].map(Object.freeze)),
    src: Object.freeze([['Cont_Dim_1'], ['Cont_Dim_2'], ['Cont_Dim_3']].map(Object.freeze)),
    crimping: Object.freeze([1, 2, 3].map(n =>
        Object.freeze([`Cont_CH_Std${n}`, `Cont_CH_Obs${n}`, `Cont_Len_Std${n}`, `Cont_Len_Obs${n}`]))),
});
export const DIM_CHECK_COUNT = 3;
export const DIM_CHECK_LABELS = Object.freeze(['1st', '2nd', '3rd']);

const CHECK_STAMP = (n) => [`DimCheck${n}LockedAt`, `DimCheck${n}LockedBy`, `DimCheck${n}LockedById`];
const ROW_STAMP = ['DimCheckLocked', 'DimCheckLockedAt', 'DimCheckLockedBy', 'DimCheckLockedById'];

// Lock stamp written by the server only; a client-sent value is ignored.
export const DIM_LOCK_FIELDS = Object.freeze([
    'DimCheckLockedCount', ...CHECK_STAMP(1), ...CHECK_STAMP(2), ...CHECK_STAMP(3), ...ROW_STAMP,
]);
// Row decision fields: still changeable on a locked row (governed by the approval rules).
const DECISION_FIELDS = new Set(['RowStatus', 'ActionBy', 'ActionById', 'ActionAt', 'RejectReason']);
const LOCK_FIELD_SET = new Set(DIM_LOCK_FIELDS);
const LEGACY_LOCKER = { fullName: 'Submitted before the lock rule', id: null };

// Sheets submitted or approved before this rule existed carry no lock stamp: there, a saved row's
// complete checks count as locked too. Every save recomputes the sheet status, so this only covers
// sheets nobody has saved since.
export const isLegacyDimLockStatus = (status) => ['SUBMITTED', 'APPROVED'].includes(String(status || '').toUpperCase());

const stagesFor = (formType) => DIM_CHECK_STAGES[formType] || DIM_CHECK_STAGES.standard;
const isFilled = (value) => value !== undefined && value !== null && String(value).trim() !== '';
const normalize = (value) => {
    if (value === undefined || value === null) return '';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value).trim();
};

// 0, 1 or 2 for a check field of this form type, otherwise -1.
export function getStageIndexForField(formType, field) {
    return stagesFor(formType).findIndex(fields => fields.includes(field));
}

const isStageComplete = (recordData, rowIndex, fields) => fields.every(f => isFilled(recordData?.[rowKey(rowIndex, f)]));
const isStageTouched = (recordData, rowIndex, fields) => fields.some(f => isFilled(recordData?.[rowKey(rowIndex, f)]));

// Whether any field of a check (0 = 1st, 1 = 2nd, 2 = 3rd) holds a value, complete or not.
export function isDimCheckStarted(recordData, rowIndex, formType, stage) {
    const fields = stagesFor(formType)[stage];
    return !!fields && isStageTouched(recordData, rowIndex, fields);
}

// How many checks are complete counting from the 1st, stopping at the first incomplete one (0..3).
export function countCompletedDimChecks(recordData, rowIndex, formType) {
    const stages = stagesFor(formType);
    let completed = 0;
    while (completed < stages.length && isStageComplete(recordData, rowIndex, stages[completed])) completed++;
    return completed;
}

// How many checks of the row are locked in this (saved) data, 0..3. Pass the saved version, never
// unsaved edits, so typing a check never locks it. Reads the lock count, a full-row lock (3), or on a
// legacy submitted sheet the row's complete checks.
export function getRowDimCheckLockedCount(recordData, rowIndex, formType, { legacyLock = false } = {}) {
    if (recordData?.[rowKey(rowIndex, 'DimCheckLocked')] === true) return DIM_CHECK_COUNT;
    const count = Number(recordData?.[rowKey(rowIndex, 'DimCheckLockedCount')]);
    if (Number.isInteger(count) && count > 0) return Math.min(count, DIM_CHECK_COUNT);
    return legacyLock ? countCompletedDimChecks(recordData, rowIndex, formType) : 0;
}

// Whether the whole row is locked in this (saved) data.
export function isRowDimCheckFinalized(recordData, rowIndex, formType, options) {
    return getRowDimCheckLockedCount(recordData, rowIndex, formType, options) >= DIM_CHECK_COUNT;
}

// What the sheet shows for one row. `recordData` is what is on screen; `savedLockedCount` comes from
// getRowDimCheckLockedCount on the saved version, whose stamps are read from `lockedData`.
// Per check:
//  - savedLocked: saved and locked; shown sharp (never blurred);
//  - openByPrefix: every check before it is complete;
//  - open: can be typed into (not saved-locked, and openByPrefix);
//  - blurred: not reached yet (not openByPrefix) on a row that is not fully locked.
export function getRowDimensionCheckState(recordData, rowIndex, formType, { savedLockedCount = 0, lockedData = null } = {}) {
    const completed = countCompletedDimChecks(recordData, rowIndex, formType);
    const locked = Math.max(0, Math.min(DIM_CHECK_COUNT, savedLockedCount || 0));
    const isFinalized = locked >= DIM_CHECK_COUNT;
    const stamps = lockedData || recordData;
    const rowLockedAt = stamps?.[rowKey(rowIndex, 'DimCheckLockedAt')] || null;
    const rowLockedBy = stamps?.[rowKey(rowIndex, 'DimCheckLockedBy')] || null;
    return {
        completed,
        lockedCount: locked,
        isFinalized,
        lockedAt: rowLockedAt,
        lockedBy: rowLockedBy,
        stages: DIM_CHECK_LABELS.map((label, stageIndex) => {
            const savedLocked = stageIndex < locked;
            const openByPrefix = stageIndex <= completed;
            const lockedAt = savedLocked ? (stamps?.[rowKey(rowIndex, `DimCheck${stageIndex + 1}LockedAt`)] || rowLockedAt) : null;
            const lockedBy = savedLocked ? (stamps?.[rowKey(rowIndex, `DimCheck${stageIndex + 1}LockedBy`)] || rowLockedBy) : null;
            let hint = null;
            if (savedLocked) {
                const when = [lockedAt ? new Date(lockedAt).toLocaleString() : null, lockedBy].filter(Boolean).join(', ');
                hint = `${label} Check locked after save${when ? ` (${when})` : ''}. Only an admin can change it.`;
            } else if (!openByPrefix) {
                hint = `Complete the ${DIM_CHECK_LABELS[stageIndex - 1]} Check to unlock`;
            }
            return {
                label,
                savedLocked,
                openByPrefix,
                open: !savedLocked && openByPrefix,
                blurred: !isFinalized && !savedLocked && !openByPrefix,
                lockedAt,
                lockedBy,
                hint,
            };
        }),
    };
}

const checkFieldsChanged = (recordData, previousRecordData, rowIndex, formType) =>
    stagesFor(formType).some(fields => fields.some(f =>
        normalize(recordData?.[rowKey(rowIndex, f)]) !== normalize(previousRecordData?.[rowKey(rowIndex, f)])));

// First row whose checks are out of order: a later check holds data while an earlier one is incomplete.
// Only rows whose check fields this save changes are looked at, so sheets saved before the rule
// never block a save. Returns { rowIndex, rowNo, message } or null.
export function findDimCheckSequenceError(recordData, previousRecordData, formType) {
    const stages = stagesFor(formType);
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        if (!checkFieldsChanged(recordData, previousRecordData, i, formType)) continue;
        const completed = countCompletedDimChecks(recordData, i, formType);
        const later = stages.findIndex((fields, s) => s > completed && isStageTouched(recordData, i, fields));
        if (later !== -1) {
            return {
                rowIndex: i,
                rowNo: i + 1,
                message: `Row ${i + 1}: Complete the ${DIM_CHECK_LABELS[completed]} Dimension Check before filling the ${DIM_CHECK_LABELS[later]} Check.`,
            };
        }
    }
    return null;
}

const fieldsOfRow = (recordData, rowIndex) => {
    const prefix = `rec_${rowIndex}_`;
    const fields = new Set();
    for (const key of Object.keys(recordData || {})) {
        if (key.startsWith(prefix)) fields.add(key.slice(prefix.length));
    }
    return fields;
};

const differs = (recordData, previousRecordData, rowIndex, field) =>
    normalize(recordData?.[rowKey(rowIndex, field)]) !== normalize(previousRecordData?.[rowKey(rowIndex, field)]);

// What this save changes that is locked in `previousRecordData`. Values compare as trimmed text and a
// missing value equals an empty one. Returns [{ rowIndex, rowNo, scope, lockedCount, stages, fields }]:
//  - scope 'row': the whole row is locked; any field counts except the decision fields (and
//    Approved_By when the decision itself changes, since approving sets it);
//  - scope 'check': only the 1st (and 2nd) check is locked; only their fields count. `stages` lists
//    the locked checks changed (0-based).
export function findChangedLockedRows(recordData, previousRecordData, formType, { legacyLock = false } = {}) {
    const changed = [];
    if (!previousRecordData) return changed;
    const stages = stagesFor(formType);
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        const lockedCount = getRowDimCheckLockedCount(previousRecordData, i, formType, { legacyLock });
        if (lockedCount === 0) continue;
        if (lockedCount >= DIM_CHECK_COUNT) {
            const decisionChanged = ['RowStatus', 'ActionAt'].some(f => differs(recordData, previousRecordData, i, f));
            const fields = [];
            for (const f of new Set([...fieldsOfRow(previousRecordData, i), ...fieldsOfRow(recordData, i)])) {
                if (DECISION_FIELDS.has(f) || LOCK_FIELD_SET.has(f)) continue;
                if (f === 'Approved_By' && decisionChanged) continue;
                if (differs(recordData, previousRecordData, i, f)) fields.push(f);
            }
            if (fields.length > 0) changed.push({ rowIndex: i, rowNo: i + 1, scope: 'row', lockedCount, stages: [0, 1, 2], fields });
            continue;
        }
        const changedStages = [];
        const fields = [];
        for (let s = 0; s < lockedCount; s++) {
            const stageFields = stages[s].filter(f => differs(recordData, previousRecordData, i, f));
            if (stageFields.length > 0) {
                changedStages.push(s);
                fields.push(...stageFields);
            }
        }
        if (fields.length > 0) changed.push({ rowIndex: i, rowNo: i + 1, scope: 'check', lockedCount, stages: changedStages, fields });
    }
    return changed;
}

// Message for the first entry of findChangedLockedRows.
export function describeLockedChange(change) {
    if (!change) return '';
    if (change.scope === 'row') {
        return `Row ${change.rowNo} is locked because all three Dimension Checks were completed and saved.`;
    }
    const names = change.stages.map(s => DIM_CHECK_LABELS[s]).join(' and ');
    return `Row ${change.rowNo}: the ${names} Dimension Check${change.stages.length > 1 ? 's are' : ' is'} already saved and locked.`;
}

const setStamp = (recordData, rowIndex, keys, user, nowIso) => {
    recordData[rowKey(rowIndex, keys[0])] = nowIso;
    recordData[rowKey(rowIndex, keys[1])] = user?.fullName || user?.name || null;
    recordData[rowKey(rowIndex, keys[2])] = user?.id ?? null;
};

const copyFields = (from, to, rowIndex, keys) => {
    let copied = false;
    for (const key of keys) {
        const value = from?.[rowKey(rowIndex, key)];
        if (value !== undefined) {
            to[rowKey(rowIndex, key)] = value;
            copied = true;
        }
    }
    return copied;
};

// Server side of a save or submit, run after the permission checks. Mutates `recordData`:
//  - any lock stamp the client sent is dropped;
//  - checks locked in the previous version stay locked with their stamps (legacy-locked checks get one
//    now); if an admin edit leaves fewer complete checks, the lock drops back to what is complete;
//  - with `finalize`, every complete check of an active row is locked; reaching three locks the row.
// `previousRecordData` must already have this save's deleted rows removed, and must not be
// `recordData` itself (pass a copy).
// Returns { lockedChecks: [{ rowIndex, check }], lockedRows: [rowIndex], reopenedRows: [{ rowIndex, from, to }] }
// with `check` 1..3.
export function applyDimCheckLocks({ recordData, previousRecordData, formType, finalize, user, nowIso, legacyLock = false }) {
    const lockedChecks = [];
    const lockedRows = [];
    const reopenedRows = [];
    if (!recordData || typeof recordData !== 'object') return { lockedChecks, lockedRows, reopenedRows };
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        const previousCount = previousRecordData ? getRowDimCheckLockedCount(previousRecordData, i, formType, { legacyLock }) : 0;
        for (const f of DIM_LOCK_FIELDS) delete recordData[rowKey(i, f)];

        const completed = countCompletedDimChecks(recordData, i, formType);
        const kept = Math.min(previousCount, completed);
        if (kept < previousCount) reopenedRows.push({ rowIndex: i, from: previousCount, to: kept });

        for (let n = 1; n <= kept; n++) {
            if (copyFields(previousRecordData, recordData, i, CHECK_STAMP(n))) continue;
            // Locked by v1 (row lock only) or a legacy sheet: carry the row stamp, or mark it legacy
            const rowStamped = previousRecordData?.[rowKey(i, 'DimCheckLocked')] === true;
            if (rowStamped) {
                recordData[rowKey(i, `DimCheck${n}LockedAt`)] = previousRecordData[rowKey(i, 'DimCheckLockedAt')] ?? nowIso;
                recordData[rowKey(i, `DimCheck${n}LockedBy`)] = previousRecordData[rowKey(i, 'DimCheckLockedBy')] ?? null;
                recordData[rowKey(i, `DimCheck${n}LockedById`)] = previousRecordData[rowKey(i, 'DimCheckLockedById')] ?? null;
            } else {
                setStamp(recordData, i, CHECK_STAMP(n), LEGACY_LOCKER, nowIso);
            }
        }
        if (kept >= DIM_CHECK_COUNT && !copyFields(previousRecordData, recordData, i, ROW_STAMP)) {
            recordData[rowKey(i, 'DimCheckLocked')] = true;
            setStamp(recordData, i, ROW_STAMP.slice(1), LEGACY_LOCKER, nowIso);
        }

        const target = finalize && isRowActive(recordData, i) ? Math.max(kept, completed) : kept;
        for (let n = kept + 1; n <= target; n++) {
            setStamp(recordData, i, CHECK_STAMP(n), user, nowIso);
            lockedChecks.push({ rowIndex: i, check: n });
        }
        if (target > 0) recordData[rowKey(i, 'DimCheckLockedCount')] = target;
        if (target >= DIM_CHECK_COUNT && kept < DIM_CHECK_COUNT) {
            recordData[rowKey(i, 'DimCheckLocked')] = true;
            setStamp(recordData, i, ROW_STAMP.slice(1), user, nowIso);
            lockedRows.push(i);
        }
    }
    return { lockedChecks, lockedRows, reopenedRows };
}

// Locks every complete check of the sheet's active rows, keeping existing stamps. Used when a sheet
// is submitted, so mailing locks exactly what Save would.
export function lockCompletedDimChecks(recordData, formType, user, nowIso) {
    // A copy: applyDimCheckLocks drops the stamps from recordData before reading the previous ones
    const previousRecordData = { ...(recordData || {}) };
    return applyDimCheckLocks({ recordData, previousRecordData, formType, finalize: true, user, nowIso, legacyLock: false });
}

// Active rows whose complete checks a finalizing save will not lock because the row has no
// Date/Line/Station/Operator yet (compared with the saved lock count). Returns row numbers (1-based).
export function findUnlockableCheckRows(recordData, savedRecordData, formType, rowCount, { legacyLock = false } = {}) {
    const rows = [];
    for (let i = 0; i < Math.min(rowCount, DAILY_5M_MAX_ROWS); i++) {
        if (isRowActive(recordData, i)) continue;
        const saved = getRowDimCheckLockedCount(savedRecordData, i, formType, { legacyLock });
        if (countCompletedDimChecks(recordData, i, formType) > saved) rows.push(i + 1);
    }
    return rows;
}
