// Daily 5M "Dimension Check (Every 2 hours)" rules, shared by the admin UI and the server.
//
// Each row has three checks that are filled in order: the 2nd opens once the 1st is complete and
// the 3rd once the 2nd is complete. When a row's 3rd check is complete and the sheet is saved with
// "Save Daily 5M" or submitted (Save / Submit & Send Email), the server locks the row
// (rec_N_DimCheckLocked). A locked row can only be changed by an admin, with a remark; row
// approve/reject still works on it.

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

// Lock stamp written by the server only; a client-sent value is ignored.
export const DIM_LOCK_FIELDS = Object.freeze(['DimCheckLocked', 'DimCheckLockedAt', 'DimCheckLockedBy', 'DimCheckLockedById']);
// Row decision fields: still changeable on a locked row (governed by the approval rules).
const DECISION_FIELDS = new Set(['RowStatus', 'ActionBy', 'ActionById', 'ActionAt', 'RejectReason']);
const LOCK_FIELD_SET = new Set(DIM_LOCK_FIELDS);

// Sheets submitted or approved before this rule existed carry no lock stamp: there, a saved row with
// all three checks complete counts as locked too. Every save recomputes the sheet status, so this
// only covers sheets nobody has saved since.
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

// How many checks are complete counting from the 1st, stopping at the first incomplete one (0..3).
export function countCompletedDimChecks(recordData, rowIndex, formType) {
    const stages = stagesFor(formType);
    let completed = 0;
    while (completed < stages.length && isStageComplete(recordData, rowIndex, stages[completed])) completed++;
    return completed;
}

// Whether the row is locked in this (saved) data: stamped, or a legacy submitted sheet with all three
// checks complete. Pass the saved version, not unsaved edits, so typing the 3rd check never locks it.
export function isRowDimCheckFinalized(recordData, rowIndex, formType, { legacyLock = false } = {}) {
    if (recordData?.[rowKey(rowIndex, 'DimCheckLocked')] === true) return true;
    return legacyLock && countCompletedDimChecks(recordData, rowIndex, formType) === DIM_CHECK_COUNT;
}

// What the sheet shows for one row. `finalized` comes from isRowDimCheckFinalized on the saved data.
// A check is open when every check before it is complete; a closed check is blurred unless the row
// is locked (then its values stay readable).
export function getRowDimensionCheckState(recordData, rowIndex, formType, { finalized = false } = {}) {
    const completed = countCompletedDimChecks(recordData, rowIndex, formType);
    return {
        completed,
        isFinalized: finalized,
        lockedAt: recordData?.[rowKey(rowIndex, 'DimCheckLockedAt')] || null,
        lockedBy: recordData?.[rowKey(rowIndex, 'DimCheckLockedBy')] || null,
        stages: DIM_CHECK_LABELS.map((label, stageIndex) => {
            const open = stageIndex <= completed;
            return {
                label,
                open,
                blurred: !open && !finalized,
                hint: open ? null : `Complete the ${DIM_CHECK_LABELS[stageIndex - 1]} Check to unlock`,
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

// Rows locked in `previousRecordData` whose content this save changes, ignoring the decision fields
// (and Approved_By when the decision itself changes, since approving sets it). Values compare as
// trimmed text and a missing value equals an empty one. Returns [{ rowIndex, rowNo, fields }].
export function findChangedLockedRows(recordData, previousRecordData, formType, { legacyLock = false } = {}) {
    const changed = [];
    if (!previousRecordData) return changed;
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        if (!isRowDimCheckFinalized(previousRecordData, i, formType, { legacyLock })) continue;
        const decisionChanged = ['RowStatus', 'ActionAt'].some(f =>
            normalize(recordData?.[rowKey(i, f)]) !== normalize(previousRecordData[rowKey(i, f)]));
        const fields = [];
        for (const f of new Set([...fieldsOfRow(previousRecordData, i), ...fieldsOfRow(recordData, i)])) {
            if (DECISION_FIELDS.has(f) || LOCK_FIELD_SET.has(f)) continue;
            if (f === 'Approved_By' && decisionChanged) continue;
            if (normalize(recordData?.[rowKey(i, f)]) !== normalize(previousRecordData[rowKey(i, f)])) fields.push(f);
        }
        if (fields.length > 0) changed.push({ rowIndex: i, rowNo: i + 1, fields });
    }
    return changed;
}

const stampLock = (recordData, rowIndex, user, nowIso) => {
    recordData[rowKey(rowIndex, 'DimCheckLocked')] = true;
    recordData[rowKey(rowIndex, 'DimCheckLockedAt')] = nowIso;
    recordData[rowKey(rowIndex, 'DimCheckLockedBy')] = user?.fullName || user?.name || null;
    recordData[rowKey(rowIndex, 'DimCheckLockedById')] = user?.id ?? null;
};

const clearLock = (recordData, rowIndex) => {
    for (const f of DIM_LOCK_FIELDS) delete recordData[rowKey(rowIndex, f)];
};

// Locks every active, unlocked row whose three checks are complete. Mutates `recordData`; returns the
// row indices it locked. Used when a sheet is submitted.
export function lockCompletedRows(recordData, formType, user, nowIso) {
    const locked = [];
    if (!recordData || typeof recordData !== 'object') return locked;
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        if (recordData[rowKey(i, 'DimCheckLocked')] === true) continue;
        if (!isRowActive(recordData, i)) continue;
        if (countCompletedDimChecks(recordData, i, formType) !== DIM_CHECK_COUNT) continue;
        stampLock(recordData, i, user, nowIso);
        locked.push(i);
    }
    return locked;
}

// Server side of a save, run after the permission checks. Mutates `recordData`:
//  - a row locked in the previous version keeps that version's lock stamp (a legacy-locked row gets
//    one now); if an admin edit leaves it with fewer than three complete checks it is reopened;
//  - any other row loses whatever lock stamp the client sent;
//  - with `finalize`, active rows with all three checks complete are locked.
// `previousRecordData` must already have this save's deleted rows removed.
// Returns { lockedRows, reopenedRows } (row indices).
export function applyDimCheckLocks({ recordData, previousRecordData, formType, finalize, user, nowIso, legacyLock = false }) {
    const lockedRows = [];
    const reopenedRows = [];
    if (!recordData || typeof recordData !== 'object') return { lockedRows, reopenedRows };
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        const wasLocked = !!previousRecordData && isRowDimCheckFinalized(previousRecordData, i, formType, { legacyLock });
        clearLock(recordData, i);
        if (!wasLocked) continue;
        if (countCompletedDimChecks(recordData, i, formType) < DIM_CHECK_COUNT) {
            reopenedRows.push(i);
            continue;
        }
        if (previousRecordData[rowKey(i, 'DimCheckLocked')] === true) {
            for (const f of DIM_LOCK_FIELDS) {
                const value = previousRecordData[rowKey(i, f)];
                if (value !== undefined) recordData[rowKey(i, f)] = value;
            }
        } else {
            stampLock(recordData, i, { fullName: 'Submitted before the lock rule', id: null }, nowIso);
        }
    }
    if (finalize) lockedRows.push(...lockCompletedRows(recordData, formType, user, nowIso));
    return { lockedRows, reopenedRows };
}
