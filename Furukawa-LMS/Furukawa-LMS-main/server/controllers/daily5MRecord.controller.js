import Daily5MRecord from "../models/daily5MRecord.model.js";
import Department from "../models/department.model.js";
import Section from "../models/section.model.js";
import { ApiError } from "../utils/ApiError.js";
import NotificationService from "../services/notification.service.js";
import { executeQuery } from "../db/mssqlHelper.js";
import logAudit from "../utils/auditLogger.js";
import { canActOnRow, matchesDaily5MRouting, resolveQueueSources, isDaily5MQueueAdmin, hasDaily5MApprovePermission, summarizeApprovalGroups } from "../../shared/daily5mRouting.js";
import {
    enforceRejectReasons, rowKey, rowStateOf, ROW_STATE, ROW_STATUS_FILTERS,
    DAILY_5M_MAX_ROWS, isRowActive, removeRowsFromRecordData, getRowFields
} from "../../shared/daily5mRowStatus.js";
import {
    applyDimCheckLocks, findChangedLockedRows, findDimCheckSequenceError, getRowDimCheckLockedCount,
    isLegacyDimLockStatus, lockCompletedDimChecks, describeLockedChange, DIM_CHECK_COUNT
} from "../../shared/daily5mDimensionCheck.js";
import { validateMandatoryRows, formatMandatoryErrors, findSaveBlockers } from "../../shared/daily5mMandatory.js";
import { scope5MRequestFor, canView5MRecord, canViewAll5MRecords } from "../utils/daily5mScope.util.js";
import { hasAnyPermission } from "../middlewares/roleAuth.middleware.js";
import { formatLocalDate } from "../utils/istDate.util.js";

// Get Approval status summary
const APPROVAL_QUEUE_TABS = ['pending', 'approved', 'rejected'];

// Rows whose saved decision (approved, or rejected/declined) this save changes - including clearing it
// back to pending. Changing a decision needs admin or daily5m:change_row_status; approval routing and
// the self-approval block still apply on top (see canActOnRow).
const findChangedRowDecisions = (previousRecordData, recordData) => {
    const changes = [];
    if (!previousRecordData || !recordData) return changes;
    for (let i = 0; i < 20; i++) {
        const prevStatus = previousRecordData[rowKey(i, 'RowStatus')];
        const prevState = rowStateOf(prevStatus);
        if (prevState === ROW_STATE.PENDING) continue;
        const newStatus = recordData[rowKey(i, 'RowStatus')];
        if (rowStateOf(newStatus) === prevState) continue;
        changes.push({
            rowIndex: i,
            fromStatus: prevStatus,
            toStatus: newStatus || null,
            previousActionBy: previousRecordData[rowKey(i, 'ActionBy')] || null,
            previousActionAt: previousRecordData[rowKey(i, 'ActionAt')] || null,
            previousReason: previousRecordData[rowKey(i, 'RejectReason')] || null
        });
    }
    return changes;
};

export const canChange5MRowDecision = (user) =>
    !!(user?.isAdmin || user?.role === 'ADMIN' || user?.role === 'SUPERADMIN') ||
    hasAnyPermission(user, ['daily5m:change_row_status']);

const is5MAdmin = (user) => !!(user?.isAdmin || user?.role === 'ADMIN' || user?.role === 'SUPERADMIN');

// Deleting rows inside a sheet needs admin or daily5m:delete_row; an approved or rejected row
// can only be deleted by an admin (see create5MRecord).
export const canDelete5MRow = (user) => is5MAdmin(user) || hasAnyPermission(user, ['daily5m:delete_row']);

// `deletedRowIndices` from a save request: row indices of the version the client loaded.
// Returns { indices } (sorted, unique) or { error }.
const parseDeletedRowIndices = (value) => {
    if (value === undefined || value === null) return { indices: [] };
    if (!Array.isArray(value)) return { error: "deletedRowIndices must be a list of row numbers." };
    const indices = [...new Set(value.map(Number))].sort((a, b) => a - b);
    if (indices.some(i => !Number.isInteger(i) || i < 0 || i >= DAILY_5M_MAX_ROWS)) {
        return { error: `deletedRowIndices must be whole numbers from 0 to ${DAILY_5M_MAX_ROWS - 1}.` };
    }
    return { indices };
};

const toDateStr = (value) => value instanceof Date ? (formatLocalDate(value) || "") : String(value || "").split('T')[0];

// Row dates must be today unless the user holds daily5m:select_past_date, and the date of an
// approved row is frozen unless they hold daily5m:edit_approved_date (which also requires a remark).
// Only dates that are new or changed are checked, so previously saved rows never block a re-save.
// Returns the date to store on the session: it follows row 0, and on an existing session it only
// moves when row 0's date was changed by this save, or row 0 was deleted (the client-sent date is ignored).
// `previous` must already have this save's deleted rows removed, so rows are compared like for like.
const check5MDates = ({ user, recordData, date, previous, adminRemarks, rowZeroDeleted = false }) => {
    const isAdmin = user?.isAdmin || user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
    const canSelectPastDate = isAdmin || hasAnyPermission(user, ['daily5m:select_past_date']);
    const canEditApprovedDate = isAdmin || hasAnyPermission(user, ['daily5m:edit_approved_date']);
    // Plant-local "today" (IST), independent of the server's own timezone
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const rangeError = (dateStr, label) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return new ApiError(`${label}: Invalid date (${dateStr}).`, 400);
        if (dateStr > todayStr) return new ApiError(`${label}: Future dates are not allowed (${dateStr}).`, 400);
        if (dateStr < todayStr && !canSelectPastDate) {
            return new ApiError(`${label}: You do not have permission to select past dates (${dateStr}).`, 403);
        }
        return null;
    };

    const approvedDateChanges = [];
    const backdatedRows = [];
    for (let i = 0; i < 20; i++) {
        const newDate = toDateStr(recordData?.[`rec_${i}_Date`]);
        const prevDate = toDateStr(previous?.recordData?.[`rec_${i}_Date`]);
        if (newDate === prevDate) continue;

        const wasApproved = previous?.recordData?.[`rec_${i}_RowStatus`] === 'APPROVED' || (!!prevDate && previous?.status === 'APPROVED');
        if (wasApproved) {
            if (!canEditApprovedDate) {
                return { error: new ApiError(`Row ${i + 1}: You do not have permission to edit the date of an approved row.`, 403) };
            }
            approvedDateChanges.push({ rowIndex: i, from: prevDate, to: newDate || null });
        }
        if (newDate) {
            const error = rangeError(newDate, `Row ${i + 1}`);
            if (error) return { error };
            if (newDate < todayStr) backdatedRows.push({ rowIndex: i, date: newDate });
        }
    }

    if (approvedDateChanges.length > 0 && String(adminRemarks || "").trim().length < 10) {
        return { error: new ApiError("A remark of at least 10 characters is required when changing the date of an approved row.", 400) };
    }

    const row0Date = toDateStr(recordData?.rec_0_Date);
    let sessionDate;
    if (previous) {
        const row0Changed = row0Date && (rowZeroDeleted || row0Date !== toDateStr(previous.recordData?.rec_0_Date));
        sessionDate = row0Changed ? row0Date : (toDateStr(previous.date) || toDateStr(date));
    } else if (row0Date) {
        sessionDate = row0Date;
    } else {
        sessionDate = toDateStr(date);
        const error = rangeError(sessionDate, "Session date");
        if (error) return { error };
    }

    const isBackdatedSession = !previous && sessionDate < todayStr;
    return { sessionDate, approvedDateChanges, backdatedRows, isBackdatedSession };
};

// Write access to a 5M sheet of this department/section. Allowed for the user's own (assigned)
// departments/sections - global admins cover all - and, unless `allowRouted` is false, for a source
// department/section whose approvals are routed to the user. The dashboard's read-only access to
// every department (daily5m:read) never grants writes.
// Returns { allowed, reason, sourceDepartment, sourceSection } (the source objects are only loaded
// when the routing check had to run).
const check5MWriteAccess = async (user, departmentId, sectionId, { allowRouted = true } = {}) => {
    if (canView5MRecord(user, { departmentId, sectionId })) return { allowed: true };

    const denied = {
        allowed: false,
        reason: "You are not assigned to this sheet's department/section, so you can only view it. Ask an admin to assign you if you need to edit it."
    };
    if (!allowRouted) return denied;

    const [sourceDepartment, sourceSection] = await Promise.all([
        departmentId ? Department.findById(departmentId) : Promise.resolve(null),
        sectionId ? Section.findById(sectionId) : Promise.resolve(null)
    ]);
    if (matchesDaily5MRouting(user, sourceDepartment, sourceSection)) {
        return { allowed: true, sourceDepartment, sourceSection };
    }
    return { ...denied, sourceDepartment, sourceSection };
};

// Loads a record by id and enforces write access to it; responds 404/403 itself and returns null then.
const load5MRecordForWrite = async (req, next, action) => {
    const record = await Daily5MRecord.findById(req.params.id);
    if (!record) {
        next(new ApiError("Record not found", 404));
        return null;
    }
    const access = await check5MWriteAccess(req.user, record.departmentId, record.sectionId);
    if (!access.allowed) {
        console.warn(`${action}: user ${req.user?.id} denied write access to 5M record ${record.id} (dept ${record.departmentId}, section ${record.sectionId})`);
        next(new ApiError(access.reason, 403));
        return null;
    }
    return { record, access };
};

// Create a new record
export const create5MRecord = async (req, res, next) => {
    try {
        const { departmentId, sectionId, date, shift, line, recordData, formType, sessionId, adminRemarks, deletedRowIndices, baseRecordId, finalizeDimChecks } = req.body;
        const userId = req.user.id; // From auth middleware

        if (!departmentId || !date) {
            return next(new ApiError("Department and Date are required", 400));
        }
        const deletion = parseDeletedRowIndices(deletedRowIndices);
        if (deletion.error) {
            return next(new ApiError(deletion.error, 400));
        }

        // Fetch the previous state of this session (if any) so we can detect row-level
        // approve/reject transitions caused by this save.
        let previousRecordData = null;
        let previousSubmittedBy = null;
        let previous = null;
        let latestVersionId = null;
        if (sessionId) {
            const [existingRows] = await executeQuery(
                `SELECT TOP 1 id, recordData, submittedBy, date, status, departmentId, sectionId FROM daily_5m_records WHERE sessionId = ? ORDER BY createdAt DESC, id DESC`,
                [sessionId]
            );
            if (existingRows && existingRows.length > 0) latestVersionId = existingRows[0].id;
            if (existingRows && existingRows.length > 0 && existingRows[0].recordData) {
                previousRecordData = typeof existingRows[0].recordData === 'string'
                    ? JSON.parse(existingRows[0].recordData)
                    : existingRows[0].recordData;
                previousSubmittedBy = existingRows[0].submittedBy;
            }
            if (existingRows && existingRows.length > 0) {
                previous = {
                    recordData: previousRecordData || {},
                    date: existingRows[0].date,
                    status: existingRows[0].status,
                    departmentId: existingRows[0].departmentId,
                    sectionId: existingRows[0].sectionId
                };
            }
        }

        // Write access: an existing session is checked against its stored department/section (not the
        // client-sent one); routed approvers may save it. A new session - or a save that moves a session
        // to another department/section - must target one the user is assigned to.
        if (previous) {
            const access = await check5MWriteAccess(req.user, previous.departmentId, previous.sectionId);
            if (!access.allowed) {
                console.warn(`create5MRecord: user ${userId} denied write access to 5M session ${sessionId} (dept ${previous.departmentId}, section ${previous.sectionId})`);
                return next(new ApiError(access.reason, 403));
            }
        }
        const sameTarget = previous
            && String(previous.departmentId ?? "") === String(departmentId ?? "")
            && String(previous.sectionId ?? "") === String(sectionId ?? "");
        if (!sameTarget) {
            const access = await check5MWriteAccess(req.user, departmentId, sectionId, { allowRouted: false });
            if (!access.allowed) {
                console.warn(`create5MRecord: user ${userId} denied creating/moving a 5M sheet into dept ${departmentId}, section ${sectionId}`);
                return next(new ApiError(access.reason, 403));
            }
        }

        // Row deletion. The sheet sends the indices (in the version it loaded) of the saved rows it
        // deleted, and the rows after them move up. The saved version gets the same rows removed
        // before any row-by-row comparison below, so a moved row is not mistaken for a changed one.
        // A saved row that comes back blank counts as deleted too, so the rules can't be dodged by
        // clearing a row instead.
        const deletedIndices = previous ? deletion.indices : [];
        const alignedPreviousRecordData = previousRecordData && deletedIndices.length > 0
            ? removeRowsFromRecordData(previousRecordData, deletedIndices)
            : previousRecordData;
        const alignedPrevious = previous && { ...previous, recordData: alignedPreviousRecordData || {} };

        const removedRows = deletedIndices.map(i => ({
            rowNo: i + 1,
            status: previousRecordData?.[rowKey(i, 'RowStatus')] || null,
            data: getRowFields(previousRecordData, i)
        }));
        const clearedRows = [];
        if (alignedPreviousRecordData && recordData) {
            for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
                if (isRowActive(alignedPreviousRecordData, i) && !isRowActive(recordData, i)) {
                    clearedRows.push({
                        rowNo: i + 1,
                        status: alignedPreviousRecordData[rowKey(i, 'RowStatus')] || null,
                        data: getRowFields(alignedPreviousRecordData, i)
                    });
                }
            }
        }

        if (removedRows.length > 0 || clearedRows.length > 0) {
            if (!canDelete5MRow(req.user)) {
                if (removedRows.length > 0) {
                    return next(new ApiError("You do not have permission to delete rows from a Daily 5M sheet.", 403));
                }
                return next(new ApiError(`Row ${clearedRows[0].rowNo} would be removed by this save, and you do not have permission to delete rows. If someone else changed this sheet after you opened it, reload it and try again.`, 403));
            }
            const decided = [...removedRows, ...clearedRows].find(r => rowStateOf(r.status) !== ROW_STATE.PENDING);
            if (decided && !is5MAdmin(req.user)) {
                const was = rowStateOf(decided.status) === ROW_STATE.APPROVED ? 'approved' : 'rejected';
                return next(new ApiError(`Row ${decided.rowNo} is already ${was}. Only an admin can delete it.`, 403));
            }
            // A row with any saved (locked) Dimension Check can only be deleted by an admin, or deleting
            // it would get around the lock
            const legacyLock = isLegacyDimLockStatus(previous?.status);
            const lockedRemoved = deletedIndices.find(i => getRowDimCheckLockedCount(previousRecordData, i, formType, { legacyLock }) > 0);
            if (lockedRemoved !== undefined && !is5MAdmin(req.user)) {
                const count = getRowDimCheckLockedCount(previousRecordData, lockedRemoved, formType, { legacyLock });
                return next(new ApiError(count >= DIM_CHECK_COUNT
                    ? `Row ${lockedRemoved + 1} is locked because all three Dimension Checks were completed and saved. Only an admin can delete it.`
                    : `Row ${lockedRemoved + 1} has a saved, locked Dimension Check. Only an admin can delete it.`, 403));
            }
            // Indices only mean something against the version the sheet loaded: if another save came
            // in since, they could point at different rows.
            if (removedRows.length > 0 && !baseRecordId) {
                return next(new ApiError("baseRecordId is required when deleting rows.", 400));
            }
            if (baseRecordId && latestVersionId !== null && String(baseRecordId) !== String(latestVersionId)) {
                return next(new ApiError("This sheet was changed by someone else after you opened it, so no rows were deleted. Go back to the list, open the sheet again and redo the deletion.", 409));
            }
        }

        const dateCheck = check5MDates({ user: req.user, recordData, date, previous: alignedPrevious, adminRemarks, rowZeroDeleted: deletedIndices.includes(0) });
        if (dateCheck.error) {
            return next(dateCheck.error);
        }

        // Every rejected row must say why; a saved reason is frozen and approved rows carry none.
        // Runs on first saves too, so a sheet can't be created with an unexplained rejection.
        const decisionChanges = findChangedRowDecisions(alignedPreviousRecordData, recordData);
        if (decisionChanges.length > 0 && !canChange5MRowDecision(req.user)) {
            const first = decisionChanges[0];
            const was = rowStateOf(first.fromStatus) === ROW_STATE.APPROVED ? 'approved' : 'rejected';
            return next(new ApiError(`Row ${first.rowIndex + 1}: You do not have permission to change an already ${was} row.`, 403));
        }

        const reasonCheck = enforceRejectReasons(recordData, alignedPreviousRecordData);
        if (reasonCheck.error) {
            return next(new ApiError(`Row ${reasonCheck.error.rowNo}: ${reasonCheck.error.message}`, 400));
        }
        if (reasonCheck.tampered.length > 0) {
            console.warn(`create5MRecord: ignored rewrite of saved reject reason (session ${sessionId}, rows ${reasonCheck.tampered.map(t => t.rowNo).join(', ')}) by user ${userId}`);
        }

        // Server-side Segregation of Duties check: validate every row transitioning to
        // APPROVED/REJECTED against the source department's configured approval routing.
        // Self-approval is blocked for everyone, including admins; the routing check alone
        // is bypassable by admins (see canActOnRow).
        if (alignedPreviousRecordData && recordData) {
            const [sourceDepartment, sourceSection] = await Promise.all([
                Department.findById(departmentId),
                sectionId ? Section.findById(sectionId) : Promise.resolve(null)
            ]);
            for (let i = 0; i < 20; i++) {
                const prevStatus = alignedPreviousRecordData[`rec_${i}_RowStatus`];
                const newStatus = recordData[`rec_${i}_RowStatus`];
                if (newStatus && newStatus !== prevStatus && (newStatus === 'APPROVED' || newStatus === 'REJECTED')) {
                    const { allowed, reason } = canActOnRow(req.user, previousSubmittedBy, sourceDepartment, sourceSection);
                    if (!allowed) {
                        return next(new ApiError(reason, 403));
                    }
                }
            }
        }

        // Dimension Checks (Every 2 hours): filled in order, and a row is locked once its 3rd check
        // is complete and the sheet is saved/submitted. Only an admin, with a remark, changes a locked row.
        const legacyDimLock = isLegacyDimLockStatus(previous?.status);
        const sequenceError = findDimCheckSequenceError(recordData, alignedPreviousRecordData, formType);
        if (sequenceError) {
            return next(new ApiError(sequenceError.message, 400));
        }
        // Every column except Containment Action is mandatory. Checked on the rows whose data this save
        // changes and on rows being approved (an incomplete row can't be approved; it can be rejected),
        // so a plain approve/reject save never fails on someone else's empty column.
        const mandatoryErrors = findSaveBlockers(recordData, alignedPreviousRecordData, formType);
        if (mandatoryErrors.length > 0) {
            const approving = mandatoryErrors.find(e => mandatoryErrors.approvedRows.has(e.rowIndex));
            const prefix = approving ? `Row ${approving.rowNo} can't be approved until it is complete. ` : '';
            return next(new ApiError(`${prefix}${formatMandatoryErrors(mandatoryErrors).join(' ')}`, 400));
        }
        const changedLockedRows = findChangedLockedRows(recordData, alignedPreviousRecordData, formType, { legacyLock: legacyDimLock });
        if (changedLockedRows.length > 0) {
            if (!is5MAdmin(req.user)) {
                return next(new ApiError(`${describeLockedChange(changedLockedRows[0])} Only an admin can change it. If someone else changed this sheet after you opened it, reload it and try again.`, 403));
            }
            if (String(adminRemarks || "").trim().length < 10) {
                return next(new ApiError(`${describeLockedChange(changedLockedRows[0])} A remark of at least 10 characters is required to change it.`, 400));
            }
        }
        const dimLocks = applyDimCheckLocks({
            recordData,
            previousRecordData: alignedPreviousRecordData,
            formType,
            // Save locks the complete checks of active rows (the UI always finalizes; false is kept for old clients)
            finalize: finalizeDimChecks !== false,
            user: req.user,
            nowIso: new Date().toISOString(),
            legacyLock: legacyDimLock
        });

        const newRecord = await Daily5MRecord.upsert({
            departmentId,
            sectionId,
            date: dateCheck.sessionDate,
            shift,
            line,
            recordData,
            formType,
            sessionId,
            adminRemarks,
            submittedBy: userId,
            // Names stored with the version, so the sheet keeps them after the user is removed
            submitterName: req.user?.fullName || null,
            savedBy: userId,
            savedByName: req.user?.fullName || null
        });

        if (removedRows.length > 0 || clearedRows.length > 0) {
            // Full row content, so a deleted row can be traced (or typed back in) later.
            logAudit(userId, "DELETE_DAILY_5M_ROW", {
                sessionId: newRecord.sessionId,
                previousVersionId: latestVersionId,
                deletedRows: removedRows,
                clearedRows
            }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
                .catch(err => console.error("logAudit(DELETE_DAILY_5M_ROW) failed:", err.message));
        }
        logDimCheckLocks(req, newRecord.id, newRecord.sessionId, dimLocks);
        if (changedLockedRows.length > 0) {
            logAudit(userId, "EDIT_LOCKED_DAILY_5M_ROW", {
                sessionId: newRecord.sessionId,
                rows: changedLockedRows.map(r => ({
                    rowNo: r.rowNo,
                    scope: r.scope,
                    checks: r.stages.map(s => s + 1),
                    changes: r.fields.map(f => ({
                        field: f,
                        from: alignedPreviousRecordData?.[rowKey(r.rowIndex, f)] ?? null,
                        to: recordData?.[rowKey(r.rowIndex, f)] ?? null
                    }))
                })),
                reopenedRows: dimLocks.reopenedRows.map(r => ({ rowNo: r.rowIndex + 1, lockedChecksBefore: r.from, lockedChecksAfter: r.to })),
                remark: String(adminRemarks).trim()
            }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
                .catch(err => console.error("logAudit(EDIT_LOCKED_DAILY_5M_ROW) failed:", err.message));
        }
        if (dateCheck.approvedDateChanges.length > 0) {
            logAudit(userId, "UPDATE_DAILY_5M_APPROVED_DATE", {
                sessionId: newRecord.sessionId,
                changes: dateCheck.approvedDateChanges,
                remark: String(adminRemarks).trim()
            }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
                .catch(err => console.error("logAudit(UPDATE_DAILY_5M_APPROVED_DATE) failed:", err.message));
        }
        if (dateCheck.backdatedRows.length > 0 || dateCheck.isBackdatedSession) {
            logAudit(userId, "BACKDATE_DAILY_5M", {
                sessionId: newRecord.sessionId,
                sessionDate: dateCheck.sessionDate,
                rows: dateCheck.backdatedRows
            }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
                .catch(err => console.error("logAudit(BACKDATE_DAILY_5M) failed:", err.message));
        }

        if (alignedPreviousRecordData && recordData) {
            for (let i = 0; i < 20; i++) {
                const prevStatus = alignedPreviousRecordData[`rec_${i}_RowStatus`];
                const newStatus = recordData[`rec_${i}_RowStatus`];
                if (newStatus && newStatus !== prevStatus && (newStatus === 'APPROVED' || newStatus === 'REJECTED')) {
                    logAudit(userId, "ROW_CHECK_DAILY_5M", {
                        rowIndex: i,
                        outcome: newStatus,
                        actionBy: recordData[`rec_${i}_ActionBy`] || null,
                        reason: recordData[rowKey(i, 'RejectReason')] || null
                    }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
                        .catch(err => console.error("logAudit(ROW_CHECK_DAILY_5M) failed:", err.message));
                }
            }
        }
        for (const change of decisionChanges) {
            logAudit(userId, "CHANGE_DAILY_5M_ROW_STATUS", {
                sessionId: newRecord.sessionId,
                ...change,
                actionBy: recordData[rowKey(change.rowIndex, 'ActionBy')] || null,
                reason: recordData[rowKey(change.rowIndex, 'RejectReason')] || null
            }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
                .catch(err => console.error("logAudit(CHANGE_DAILY_5M_ROW_STATUS) failed:", err.message));
        }

        const auditAction = sessionId ? "UPDATE_DAILY_5M_RECORD" : "CREATE_DAILY_5M_RECORD";
        logAudit(userId, auditAction, { departmentId, sectionId, formType, date: dateCheck.sessionDate, shift }, { resourceType: "DAILY_5M_RECORD", resourceId: newRecord.id, req })
            .catch(err => console.error(`logAudit(${auditAction}) failed:`, err.message));

        /* Automatic report sending removed as per user request to move to a Save -> Preview -> Submit flow */
        /*
        NotificationService.sendFormReport("Daily 5M Recording Sheet", departmentId, {
            departmentId,
            sectionId,
            date,
            shift,
            line,
            formType,
            recordData,
            recordId: newRecord.id
        });
        */

        res.status(201).json({
            success: true,
            message: "5M Record saved successfully",
            data: newRecord
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Get records with filters
export const get5MRecords = async (req, res, next) => {
    try {
        const { departmentId } = req.params;
        const { sectionId, startDate, endDate, limit, offset, formType, groupBySession, search, scope, rowStatus } = req.query;
        const { id: userId, role } = req.user;

        if (rowStatus && !ROW_STATUS_FILTERS.includes(rowStatus)) {
            return next(new ApiError(`Invalid rowStatus "${rowStatus}". Use one of: ${ROW_STATUS_FILTERS.join(', ')}`, 400));
        }

        const limitInt = parseInt(limit) || 50;
        // scope=all: the dashboard's read-only Records List across every department
        const listAllDepartments = scope === 'all';
        const scoped = scope5MRequestFor(req.user, departmentId, sectionId, scope);
        if (scoped.forbidden) {
            return next(new ApiError(scoped.forbidden, 403));
        }

        const filters = {
            departmentId: scoped.departmentId === 'all' ? null : scoped.departmentId,
            sectionId: scoped.sectionId,
            startDate,
            endDate,
            search,
            formType,
            rowStatus: rowStatus || undefined,
            groupBySession: groupBySession === 'true',
            limit: limitInt,
            offset: parseInt(offset) || 0,
            allowedDepartmentIds: scoped.empty ? [] : scoped.allowedDepartmentIds,
            allowedSectionIds: scoped.allowedSectionIds
        };

        const { records, totalCount } = await Daily5MRecord.findAll(filters);

        logAudit(userId, "VIEW_DAILY_5M_RECORDS_LIST", { departmentId, sectionId, startDate, endDate, formType, rowStatus, allDepartments: listAllDepartments }, { resourceType: "DAILY_5M_RECORD", req })
            .catch(err => console.error("logAudit(VIEW_DAILY_5M_RECORDS_LIST) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Records fetched successfully",
            data: records,
            pagination: {
                total: totalCount,
                pages: Math.ceil(totalCount / limitInt),
                currentPage: Math.floor((parseInt(offset) || 0) / limitInt) + 1,
                pageSize: limitInt
            }
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Daily 5M forms (latest version of each) that list a user as operator or deputed person.
// Scoped like the records list: every department for global admins / daily5m:read holders,
// otherwise the caller's own 5M department/section assignments.
export const getUser5MRecords = async (req, res, next) => {
    try {
        const { userId } = req.params;
        const [userRows] = await executeQuery(
            isNaN(userId)
                ? "SELECT empId FROM users WHERE LOWER(userName) = LOWER(?)"
                : "SELECT empId FROM users WHERE id = ?",
            [userId]
        );
        if (userRows.length === 0) {
            return next(new ApiError("User not found", 404));
        }

        const scoped = scope5MRequestFor(req.user, "all", undefined, canViewAll5MRecords(req.user) ? "all" : undefined);
        if (scoped.forbidden) {
            return next(new ApiError(scoped.forbidden, 403));
        }

        const records = await Daily5MRecord.findSessionsByEmployeeCode(userRows[0].empId, {
            allowedDepartmentIds: scoped.empty ? [] : scoped.allowedDepartmentIds,
            allowedSectionIds: scoped.allowedSectionIds,
        });

        res.status(200).json({ success: true, message: "User 5M records fetched successfully", data: records });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Get single record by ID
export const get5MRecordById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const record = await Daily5MRecord.findById(id);

        if (!record) {
            return next(new ApiError("Record not found", 404));
        }

        // Users outside the record's own department/section may still open it when that source
        // department (or section) routes its approvals to them, or read-only when they hold
        // daily5m:read (the dashboard lists every department). Their department/section lists
        // don't include the source, so send what the sheet needs to label it and check routing.
        let routedAccess = null;
        let viewOnly = false;
        if (!canView5MRecord(req.user, record)) {
            const [sourceDepartment, sourceSection] = await Promise.all([
                Department.findById(record.departmentId),
                record.sectionId ? Section.findById(record.sectionId) : Promise.resolve(null)
            ]);
            if (!matchesDaily5MRouting(req.user, sourceDepartment, sourceSection)) {
                if (!canViewAll5MRecords(req.user)) {
                    return next(new ApiError("You do not have access to this record", 403));
                }
                viewOnly = true;
            }
            const routingSource = (source) => source && {
                id: source.id,
                name: source.name,
                category: source.category || null,
                daily5mApproverDeptId: source.daily5mApproverDeptId || null,
                daily5mApproverSectionId: source.daily5mApproverSectionId || null,
                daily5mApproverLineId: source.daily5mApproverLineId || null
            };
            routedAccess = { department: routingSource(sourceDepartment), section: routingSource(sourceSection) };
        }

        logAudit(req.user?.id, "VIEW_DAILY_5M_RECORD_DETAILS", { recordId: id, viewOnly }, { resourceType: "DAILY_5M_RECORD", resourceId: id, req })
            .catch(err => console.error("logAudit(VIEW_DAILY_5M_RECORD_DETAILS) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Record fetched successfully",
            data: record,
            routedAccess,
            viewOnly
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Get single record by Date and Department (Specific to User)
export const get5MRecordByDate = async (req, res, next) => {
    try {
        const { departmentId, sectionId, date, userId: queryUserId } = req.query;
        const currentUserId = req.user.id;
        const isAdmin = req.user.role === 'ADMIN' || req.user.role === 'SUPERADMIN';

        if (!departmentId || !date) {
            return next(new ApiError("Department ID and Date are required", 400));
        }

        // Fetch the latest record for this department/section/date across all users to allow viewing history.
        // If an admin wants a specific user's record, they can still specify it.
        const targetUserId = (isAdmin && queryUserId) ? queryUserId : null;

        const record = await Daily5MRecord.findByDateDeptAndUser(departmentId, date, targetUserId, sectionId);

        if (!record) {
            // Return 200 with null data so frontend knows it's a new empty form
            return res.status(200).json({
                success: true,
                message: "No record found for this date",
                data: null
            });
        }

        res.status(200).json({
            success: true,
            message: "Record fetched successfully",
            data: record
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Delete record
export const delete5MRecord = async (req, res, next) => {
    try {
        const { id } = req.params;

        // daily5m:dashboard_manage only covers the departments/sections the user is assigned to;
        // admins and daily5m:delete holders may delete any record.
        const isAdmin = req.user?.isAdmin || req.user?.role === 'ADMIN' || req.user?.role === 'SUPERADMIN';
        const record = await Daily5MRecord.findById(id);
        if (!record) {
            return next(new ApiError("Record not found or could not be deleted", 404));
        }
        if (!isAdmin && !hasAnyPermission(req.user, ['daily5m:delete']) && !canView5MRecord(req.user, record)) {
            return next(new ApiError("You can only delete 5M records of the departments you are assigned to", 403));
        }

        // Removes every saved version of the session, so the audit entry keeps the latest content.
        const result = await Daily5MRecord.delete(record.id, record.sessionId ?? null);

        if (!result.deleted) {
            return next(new ApiError("Record not found or could not be deleted", 404));
        }

        logAudit(req.user?.id, "DELETE_DAILY_5M_RECORD", {
            recordId: record.id,
            sessionId: result.sessionId,
            deletedCount: result.deletedCount,
            departmentId: record.departmentId,
            sectionId: record.sectionId,
            formType: record.formType,
            date: record.date,
            status: record.status,
            recordData: record.recordData
        }, { resourceType: "DAILY_5M_RECORD", resourceId: record.id, req })
            .catch(err => console.error("logAudit(DELETE_DAILY_5M_RECORD) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Record deleted successfully",
            data: { deletedCount: result.deletedCount }
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Audit entry for Dimension Checks a save or submit just locked (`dimLocks` from applyDimCheckLocks).
const logDimCheckLocks = (req, recordId, sessionId, dimLocks) => {
    if (dimLocks.lockedChecks.length === 0) return;
    logAudit(req.user?.id, "LOCK_DAILY_5M_ROW_DIM_CHECK", {
        sessionId,
        checks: dimLocks.lockedChecks.map(c => ({ rowNo: c.rowIndex + 1, check: c.check })),
        fullyLockedRows: dimLocks.lockedRows.map(i => i + 1)
    }, { resourceType: "DAILY_5M_RECORD", resourceId: recordId, req })
        .catch(err => console.error("logAudit(LOCK_DAILY_5M_ROW_DIM_CHECK) failed:", err.message));
};

// Mailing (and the legacy submit endpoint) locks every complete Dimension Check, the same as Save.
// Only the session's latest version can be mailed, so the lock lands on what the sheet shows. Returns { recordData } or { error }.
const lockDimChecksOnSubmit = async (record, req) => {
    const [latest] = await executeQuery(
        `SELECT TOP 1 id FROM daily_5m_records WHERE sessionId = ? ORDER BY createdAt DESC, id DESC`,
        [record.sessionId]
    );
    if (latest && latest.length > 0 && String(latest[0].id) !== String(record.id)) {
        return { error: new ApiError("This sheet was saved again after you opened it. Reload it and submit the latest version.", 409) };
    }
    const recordData = { ...(record.recordData || {}) };
    const dimLocks = lockCompletedDimChecks(recordData, record.formType, req.user, new Date().toISOString());
    if (dimLocks.lockedChecks.length > 0) {
        await Daily5MRecord.updateRecordData(record.id, recordData);
        logDimCheckLocks(req, record.id, record.sessionId, dimLocks);
    }
    return { recordData };
};

// Submit record (Update status to SUBMITTED)
export const submit5MRecord = async (req, res, next) => {
    try {
        const { id } = req.params;
        const loaded = await load5MRecordForWrite(req, next, "submit5MRecord");
        if (!loaded) return;

        const locked = await lockDimChecksOnSubmit(loaded.record, req);
        if (locked.error) return next(locked.error);

        // Update record status to 'SUBMITTED' in database
        await Daily5MRecord.updateStatus(id, 'SUBMITTED', req.user.id, req.user.fullName);

        logAudit(req.user.id, "SUBMIT_DAILY_5M_RECORD", { recordId: id }, { resourceType: "DAILY_5M_RECORD", resourceId: id, req })
            .catch(err => console.error("logAudit(SUBMIT_DAILY_5M_RECORD) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Record submitted successfully",
            data: { recordData: locked.recordData }
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Send 5M Record Email notification
export const send5MEmail = async (req, res, next) => {
    try {
        const { id } = req.params;
        const loaded = await load5MRecordForWrite(req, next, "send5MEmail");
        if (!loaded) return;
        const { record } = loaded;

        // Only a complete sheet is mailed: every column except Containment Action
        const mandatoryErrors = validateMandatoryRows(record.recordData || {}, record.formType, DAILY_5M_MAX_ROWS);
        if (mandatoryErrors.length > 0) {
            return next(new ApiError(`Complete the sheet before mailing it. ${formatMandatoryErrors(mandatoryErrors).join(' ')}`, 400));
        }

        const locked = await lockDimChecksOnSubmit(record, req);
        if (locked.error) return next(locked.error);
        record.recordData = locked.recordData;

        // Trigger Notification Service
        await NotificationService.sendFormReport("Daily 5M Recording Sheet", record.departmentId, {
            departmentId: record.departmentId,
            sectionId: record.sectionId,
            date: record.date ? new Date(record.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            shift: record.shift,
            line: record.line,
            formType: record.formType,
            recordData: record.recordData,
            recordId: record.id
        });

        logAudit(req.user?.id, "SEND_DAILY_5M_EMAIL", { recordId: id }, { resourceType: "DAILY_5M_RECORD", resourceId: id, req })
            .catch(err => console.error("logAudit(SEND_DAILY_5M_EMAIL) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Email notification sent successfully",
            data: { recordData: locked.recordData }
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Whole-record approve/decline: write access plus the same segregation-of-duties and approval
// routing rule that row-level approvals use (canActOnRow). Responds itself and returns false on denial.
const authorize5MRecordDecision = async (req, next, action) => {
    const loaded = await load5MRecordForWrite(req, next, action);
    if (!loaded) return false;
    const { record, access } = loaded;
    const [sourceDepartment, sourceSection] = access.sourceDepartment !== undefined
        ? [access.sourceDepartment, access.sourceSection]
        : await Promise.all([
            Department.findById(record.departmentId),
            record.sectionId ? Section.findById(record.sectionId) : Promise.resolve(null)
        ]);
    const { allowed, reason } = canActOnRow(req.user, record.submittedBy, sourceDepartment, sourceSection);
    if (!allowed) {
        next(new ApiError(reason, 403));
        return false;
    }
    return true;
};

// Approve a record
export const approve5MRecord = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        if (!await authorize5MRecordDecision(req, next, "approve5MRecord")) return;

        const success = await Daily5MRecord.updateStatus(id, 'APPROVED', userId, req.user.fullName);

        if (!success) {
            return next(new ApiError("Record not found", 404));
        }

        logAudit(userId, "APPROVE_DAILY_5M_RECORD", { recordId: id }, { resourceType: "DAILY_5M_RECORD", resourceId: id, req })
            .catch(err => console.error("logAudit(APPROVE_DAILY_5M_RECORD) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Record approved successfully"
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Decline a record
export const decline5MRecord = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        if (!await authorize5MRecordDecision(req, next, "decline5MRecord")) return;

        const success = await Daily5MRecord.updateStatus(id, 'REJECTED', userId, req.user.fullName);

        if (!success) {
            return next(new ApiError("Record not found", 404));
        }

        logAudit(userId, "DECLINE_DAILY_5M_RECORD", { recordId: id }, { resourceType: "DAILY_5M_RECORD", resourceId: id, req })
            .catch(err => console.error("logAudit(DECLINE_DAILY_5M_RECORD) failed:", err.message));

        res.status(200).json({
            success: true,
            message: "Record declined successfully"
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

// Approval queue for the Pending / Approved / Rejected tabs of the recording page, open to every
// signed-in user; the scope decides what they get (resolveQueueSources):
//   - actionable list (default for users who can approve something; ?actionableOnly=false turns it
//     off): only sheets they may approve - own departments plus those routed to them under Daily 5M
//     Approver Routing - never their own submissions. Tab badges count this list.
//   - full list (everyone else, or approvers who ask for it): also the sheets they can only view -
//     their own departments, departments routed to them, every department with daily5m:read or
//     daily5m:dashboard_manage - including their own submissions, so they can follow the status.
// Each record carries canApprove / isViewOnly / isRouted / isOwnSubmission. Approve and reject are
// enforced again on write (canActOnRow), so the list is never what grants an action.
export const getApprovalQueue5MRecords = async (req, res, next) => {
    try {
        const tab = req.query.tab || 'pending';
        if (!APPROVAL_QUEUE_TABS.includes(tab)) {
            return next(new ApiError(`tab must be one of: ${APPROVAL_QUEUE_TABS.join(', ')}`, 400));
        }
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
        const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
        const departmentId = req.query.departmentId && req.query.departmentId !== 'all' ? String(req.query.departmentId) : null;
        const sectionId = req.query.sectionId && req.query.sectionId !== 'all' ? String(req.query.sectionId) : null;
        const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
        const startDate = isDate(req.query.startDate) ? req.query.startDate : null;
        const endDate = isDate(req.query.endDate) ? req.query.endDate : null;
        const search = String(req.query.search || '').trim().slice(0, 100);

        // Every department and section (deleted/inactive ones too: their routing still applies to old sheets)
        const [[departments], [sections]] = await Promise.all([
            executeQuery("SELECT id, name, daily5mApproverDeptId, daily5mApproverSectionId, daily5mApproverLineId FROM departments"),
            executeQuery("SELECT id, name, departmentId, daily5mApproverDeptId, daily5mApproverSectionId, daily5mApproverLineId FROM [sections]")
        ]);
        // Custom-role users (role 'CUSTOM', even with an "admin" layout that sets isAdmin) are judged
        // on their own assignments; only full admins bypass routing and own every department. Seeing
        // every department needs a full admin or daily5m:read / daily5m:dashboard_manage - not the
        // admin layout, which canViewAll5MRecords would count.
        const queueAdmin = isDaily5MQueueAdmin(req.user);
        const scopeUser = queueAdmin ? req.user : { ...req.user, isAdmin: false };
        const scope = resolveQueueSources(req.user, departments, sections,
            (deptId, secId) => canView5MRecord(scopeUser, { departmentId: deptId, sectionId: secId }),
            {
                canApprove: hasDaily5MApprovePermission(req.user),
                canReadAll: queueAdmin || hasAnyPermission(req.user, ['daily5m:read', 'daily5m:dashboard_manage']),
                bypassRouting: queueAdmin
            });
        const canApproveAny = scope.approvable.mode !== 'NONE';
        const actionableOnly = canApproveAny && req.query.actionableOnly !== 'false';
        const listScope = actionableOnly ? scope.approvable : scope.visible;
        const listedDepartments = actionableOnly ? scope.approvableDepartments : scope.departments;

        const pageOf = (total) => ({ total, pages: Math.ceil(total / limit), currentPage: Math.floor(offset / limit) + 1, pageSize: limit });
        const respond = (records, totalCount, counts, countsBySource = []) => {
            const { departments: summarized, groupTotals } = summarizeApprovalGroups(listedDepartments, countsBySource);
            res.status(200).json({
                success: true,
                data: records,
                counts,
                // Name kept for older clients; with the full list it holds view-only departments too
                approvableDepartments: summarized,
                groupTotals,
                scopeMode: scope.approvable.mode,
                visibleScopeMode: listScope.mode,
                canApproveAny,
                actionableOnly,
                pagination: pageOf(totalCount)
            });
        };

        // A department filter outside the listed scope simply matches nothing
        const knownDept = !departmentId || listScope.mode === 'ALL' || listedDepartments.some(d => d.id === departmentId);
        if (listScope.mode === 'NONE' || !knownDept) {
            return respond([], 0, { pending: 0, approved: 0, rejected: 0 });
        }

        const result = await Daily5MRecord.findApprovalQueue({
            approvalScope: listScope,
            excludeSubmittedBy: actionableOnly ? req.user.id : null,
            tab, departmentId, sectionId, startDate, endDate, search, limit, offset
        });
        const userId = String(req.user.id);
        const records = result.records.map(record => {
            const source = scope.classifySource(record.departmentId, record.sectionId);
            const isOwnSubmission = record.submittedBy != null && String(record.submittedBy) === userId;
            const canApprove = source.canApprove && !isOwnSubmission;
            return { ...record, isRouted: source.group === 'routed', canApprove, isViewOnly: !canApprove, isOwnSubmission };
        });
        respond(records, result.totalCount, result.counts, result.countsBySource);
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

export const getApprovalStatus = async (req, res, next) => {
    try {
        const query = `
            SELECT status, COUNT(*) as count 
            FROM daily_5m_records 
            GROUP BY status
        `;
        const [rows] = await executeQuery(query);
        
        res.status(200).json({
            success: true,
            data: rows
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};// Get daily stats for bar chart
export const getDaily5MStats = async (req, res, next) => {
    try {
        const { departmentId } = req.params;
        const { sectionId, startDate, endDate, formType, scope } = req.query;

        const scoped = scope5MRequestFor(req.user, departmentId, sectionId, scope);
        if (scoped.forbidden) {
            return next(new ApiError(scoped.forbidden, 403));
        }

        const stats = await Daily5MRecord.getStats({
            departmentId: scoped.departmentId,
            sectionId: scoped.sectionId,
            startDate,
            endDate,
            formType,
            allowedDepartmentIds: scoped.empty ? [] : scoped.allowedDepartmentIds,
            allowedSectionIds: scoped.allowedSectionIds
        });

        res.status(200).json({
            success: true,
            message: "Stats fetched successfully",
            data: stats
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

export const getDaily5MRowStats = async (req, res, next) => {
    try {
        const { departmentId } = req.params;
        const { sectionId, startDate, endDate, scope } = req.query;

        const scoped = scope5MRequestFor(req.user, departmentId, sectionId, scope);
        if (scoped.forbidden) {
            return next(new ApiError(scoped.forbidden, 403));
        }

        const rowStats = await Daily5MRecord.getRowStats({
            departmentId: scoped.departmentId,
            sectionId: scoped.sectionId,
            startDate,
            endDate,
            allowedDepartmentIds: scoped.empty ? [] : scoped.allowedDepartmentIds,
            allowedSectionIds: scoped.allowedSectionIds
        });

        res.status(200).json({
            success: true,
            message: "Row stats fetched successfully",
            data: rowStats
        });
    } catch (error) {
        return next(new ApiError(error.message, 500));
    }
};

