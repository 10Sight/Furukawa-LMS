import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getStageIndexForField, countCompletedDimChecks, isRowDimCheckFinalized, getRowDimensionCheckState,
    findDimCheckSequenceError, findChangedLockedRows, applyDimCheckLocks, lockCompletedRows, isLegacyDimLockStatus,
} from './daily5mDimensionCheck.js';
import { removeRowsFromRecordData } from './daily5mRowStatus.js';

const NOW = '2026-12-04T10:00:00.000Z';
const USER = { id: 7, fullName: 'Op One' };
const crimpCheck = (n, row = 0) => ({
    [`rec_${row}_Cont_CH_Std${n}`]: '1.2', [`rec_${row}_Cont_CH_Obs${n}`]: '1.21',
    [`rec_${row}_Cont_Len_Std${n}`]: 'N/A', [`rec_${row}_Cont_Len_Obs${n}`]: 'N/A',
});

test('field lookup per form type', () => {
    assert.equal(getStageIndexForField('standard', 'Cont_Dim_2'), 1);
    assert.equal(getStageIndexForField('src', 'Cont_Dim_3'), 2);
    assert.equal(getStageIndexForField('crimping', 'Cont_Len_Obs1'), 0);
    assert.equal(getStageIndexForField('crimping', 'Cont_Dim_1'), -1);
    assert.equal(getStageIndexForField('standard', 'Remarks'), -1);
    assert.equal(getStageIndexForField(undefined, 'Cont_Dim_1'), 0);
});

test('checks open one after another (standard)', () => {
    const open = (data) => getRowDimensionCheckState(data, 0, 'standard').stages.map(s => s.open);
    assert.deepEqual(open({}), [true, false, false]);
    assert.deepEqual(open({ rec_0_Cont_Dim_1: '   ' }), [true, false, false]);
    assert.deepEqual(open({ rec_0_Cont_Dim_1: '1.2' }), [true, true, false]);
    assert.deepEqual(open({ rec_0_Cont_Dim_1: '1.2', rec_0_Cont_Dim_2: '1.3' }), [true, true, true]);
    const full = getRowDimensionCheckState({ rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c' }, 0, 'standard');
    assert.equal(full.completed, 3);
    assert.equal(full.isFinalized, false);
    assert.deepEqual(full.stages.map(s => s.blurred), [false, false, false]);
});

test('closed checks are blurred, but not on a locked row', () => {
    assert.deepEqual(getRowDimensionCheckState({}, 0, 'standard').stages.map(s => s.blurred), [false, true, true]);
    assert.deepEqual(getRowDimensionCheckState({}, 0, 'standard', { finalized: true }).stages.map(s => s.blurred), [false, false, false]);
});

test('a crimping check needs all four fields', () => {
    const three = { ...crimpCheck(1) };
    delete three.rec_0_Cont_Len_Obs1;
    assert.equal(countCompletedDimChecks(three, 0, 'crimping'), 0);
    assert.equal(countCompletedDimChecks(crimpCheck(1), 0, 'crimping'), 1);
    assert.equal(countCompletedDimChecks({ ...crimpCheck(1), ...crimpCheck(3) }, 0, 'crimping'), 1);
});

test('out-of-order checks are refused, only on rows this save changes', () => {
    const gap = { rec_0_Line: 'L', rec_0_Cont_Dim_2: '1.3' };
    assert.match(findDimCheckSequenceError(gap, null, 'standard').message, /Row 1: Complete the 1st .*2nd/);
    // Already saved like that: editing something else does not block
    assert.equal(findDimCheckSequenceError({ ...gap, rec_0_Remarks: 'x' }, gap, 'standard'), null);
    // Clearing the 1st check while the 2nd has a value is refused
    const ok = { rec_0_Cont_Dim_1: '1', rec_0_Cont_Dim_2: '2' };
    assert.ok(findDimCheckSequenceError({ ...ok, rec_0_Cont_Dim_1: '' }, ok, 'standard'));
    assert.equal(findDimCheckSequenceError(ok, {}, 'standard'), null);
    // A partly filled current check is fine (crimping draft)
    assert.equal(findDimCheckSequenceError({ ...crimpCheck(1), rec_0_Cont_CH_Std2: '1.2' }, null, 'crimping'), null);
});

test('finalize locks only active rows with all three checks', () => {
    const data = {
        rec_0_Line: 'L1', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c',
        rec_1_Line: 'L2', rec_1_Cont_Dim_1: 'a', rec_1_Cont_Dim_2: 'b',
        rec_2_Cont_Dim_1: 'a', rec_2_Cont_Dim_2: 'b', rec_2_Cont_Dim_3: 'c', // not active
    };
    const draft = { ...data };
    assert.deepEqual(applyDimCheckLocks({ recordData: draft, previousRecordData: null, formType: 'standard', finalize: false, user: USER, nowIso: NOW }).lockedRows, []);
    assert.equal(draft.rec_0_DimCheckLocked, undefined);

    const saved = { ...data };
    const result = applyDimCheckLocks({ recordData: saved, previousRecordData: null, formType: 'standard', finalize: true, user: USER, nowIso: NOW });
    assert.deepEqual(result.lockedRows, [0]);
    assert.equal(saved.rec_0_DimCheckLocked, true);
    assert.equal(saved.rec_0_DimCheckLockedAt, NOW);
    assert.equal(saved.rec_0_DimCheckLockedBy, 'Op One');
    assert.equal(saved.rec_0_DimCheckLockedById, 7);
    assert.equal(saved.rec_1_DimCheckLocked, undefined);
});

test('a client cannot forge or remove a lock stamp', () => {
    const forged = { rec_0_Line: 'L', rec_0_DimCheckLocked: true, rec_0_DimCheckLockedBy: 'me' };
    applyDimCheckLocks({ recordData: forged, previousRecordData: {}, formType: 'standard', finalize: true, user: USER, nowIso: NOW });
    assert.equal(forged.rec_0_DimCheckLocked, undefined);
    assert.equal(forged.rec_0_DimCheckLockedBy, undefined);

    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c',
        rec_0_DimCheckLocked: true, rec_0_DimCheckLockedAt: 'T0', rec_0_DimCheckLockedBy: 'Op One', rec_0_DimCheckLockedById: 7 };
    const stripped = { ...prev };
    delete stripped.rec_0_DimCheckLocked;
    delete stripped.rec_0_DimCheckLockedAt;
    applyDimCheckLocks({ recordData: stripped, previousRecordData: prev, formType: 'standard', finalize: false, user: USER, nowIso: NOW });
    assert.equal(stripped.rec_0_DimCheckLocked, true);
    assert.equal(stripped.rec_0_DimCheckLockedAt, 'T0');
});

test('changes to a locked row are detected; decisions and other rows are not', () => {
    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c', rec_0_DimCheckLocked: true,
        rec_1_Line: 'M' };
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_1_Line: 'N', rec_1_Cont_Dim_1: '1' }, prev, 'standard'), []);
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_0_Remarks: '' }, prev, 'standard'), [], 'empty equals missing');
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_0_Cont_Dim_3: 'c ' }, prev, 'standard'), [], 'trimmed');
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_0_Cont_Dim_3: 'd' }, prev, 'standard'), [{ rowIndex: 0, rowNo: 1, fields: ['Cont_Dim_3'] }]);
    const approved = { ...prev, rec_0_RowStatus: 'APPROVED', rec_0_ActionBy: 'QA', rec_0_ActionAt: NOW, rec_0_ActionById: 'E1', rec_0_Approved_By: 'QA' };
    assert.deepEqual(findChangedLockedRows(approved, prev, 'standard'), []);
    // Approved_By alone (no decision change) is a change
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_0_Approved_By: 'Someone' }, prev, 'standard')[0].fields, ['Approved_By']);
    // Cleared row counts as changed
    assert.ok(findChangedLockedRows({ rec_1_Line: 'M' }, prev, 'standard').length === 1);
});

test('legacy submitted sheets: complete rows count as locked and get a stamp', () => {
    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c', rec_1_Line: 'M', rec_1_Cont_Dim_1: 'a' };
    assert.equal(isLegacyDimLockStatus('submitted'), true);
    assert.equal(isLegacyDimLockStatus('PENDING'), false);
    assert.equal(isRowDimCheckFinalized(prev, 0, 'standard'), false);
    assert.equal(isRowDimCheckFinalized(prev, 0, 'standard', { legacyLock: true }), true);
    assert.equal(isRowDimCheckFinalized(prev, 1, 'standard', { legacyLock: true }), false);
    assert.equal(findChangedLockedRows({ ...prev, rec_0_Remarks: 'x' }, prev, 'standard', { legacyLock: true }).length, 1);
    const next = { ...prev };
    applyDimCheckLocks({ recordData: next, previousRecordData: prev, formType: 'standard', finalize: false, user: USER, nowIso: NOW, legacyLock: true });
    assert.equal(next.rec_0_DimCheckLocked, true);
    assert.equal(next.rec_1_DimCheckLocked, undefined);
});

test('an admin edit that empties a check reopens the row', () => {
    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c', rec_0_DimCheckLocked: true };
    const next = { ...prev, rec_0_Cont_Dim_3: '' };
    const result = applyDimCheckLocks({ recordData: next, previousRecordData: prev, formType: 'standard', finalize: true, user: USER, nowIso: NOW });
    assert.deepEqual(result.reopenedRows, [0]);
    assert.equal(next.rec_0_DimCheckLocked, undefined);
});

test('lockCompletedRows skips rows already locked', () => {
    const data = { rec_0_Line: 'L', ...crimpCheck(1), ...crimpCheck(2), ...crimpCheck(3), rec_0_DimCheckLocked: true, rec_0_DimCheckLockedAt: 'T0',
        rec_1_Line: 'M', ...crimpCheck(1, 1), ...crimpCheck(2, 1), ...crimpCheck(3, 1) };
    assert.deepEqual(lockCompletedRows(data, 'crimping', USER, NOW), [1]);
    assert.equal(data.rec_0_DimCheckLockedAt, 'T0');
});

test('lock stamps move with their row when a row above is deleted', () => {
    const data = { rec_0_Line: 'A', rec_1_Line: 'B', rec_1_DimCheckLocked: true, rec_1_DimCheckLockedAt: 'T0' };
    const moved = removeRowsFromRecordData(data, [0]);
    assert.equal(moved.rec_0_DimCheckLocked, true);
    assert.equal(isRowDimCheckFinalized(moved, 0, 'standard'), true);
});
