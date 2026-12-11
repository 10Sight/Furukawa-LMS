import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getStageIndexForField, countCompletedDimChecks, isRowDimCheckFinalized, getRowDimensionCheckState,
    getRowDimCheckLockedCount, findDimCheckSequenceError, findChangedLockedRows, describeLockedChange,
    applyDimCheckLocks, lockCompletedDimChecks, isLegacyDimLockStatus, findUnlockableCheckRows, isDimCheckStarted,
} from './daily5mDimensionCheck.js';
import { removeRowsFromRecordData } from './daily5mRowStatus.js';

const NOW = '2026-12-05T10:00:00.000Z';
const LATER = '2026-12-05T12:00:00.000Z';
const USER = { id: 7, fullName: 'Op One' };
const QA = { id: 9, fullName: 'QA Two' };
const crimpCheck = (n, row = 0) => ({
    [`rec_${row}_Cont_CH_Std${n}`]: '1.2', [`rec_${row}_Cont_CH_Obs${n}`]: '1.21',
    [`rec_${row}_Cont_Len_Std${n}`]: 'N/A', [`rec_${row}_Cont_Len_Obs${n}`]: 'N/A',
});
const save = (recordData, previousRecordData, opts = {}) => applyDimCheckLocks({
    recordData, previousRecordData, formType: 'standard', finalize: true, user: USER, nowIso: NOW, ...opts,
});
// What the sheet shows after loading `saved` with `draft` on screen
const view = (draft, saved, formType = 'standard') => getRowDimensionCheckState(draft, 0, formType, {
    savedLockedCount: getRowDimCheckLockedCount(saved, 0, formType), lockedData: saved,
});
const pick = (state, key) => state.stages.map(s => s[key]);

test('field lookup per form type', () => {
    assert.equal(getStageIndexForField('standard', 'Cont_Dim_2'), 1);
    assert.equal(getStageIndexForField('src', 'Cont_Dim_3'), 2);
    assert.equal(getStageIndexForField('crimping', 'Cont_Len_Obs1'), 0);
    assert.equal(getStageIndexForField('crimping', 'Cont_Dim_1'), -1);
    assert.equal(getStageIndexForField('standard', 'Remarks'), -1);
});

test('checks open one after another while nothing is saved', () => {
    assert.deepEqual(pick(view({}, {}), 'open'), [true, false, false]);
    assert.deepEqual(pick(view({}, {}), 'blurred'), [false, true, true]);
    assert.deepEqual(pick(view({ rec_0_Cont_Dim_1: '   ' }, {}), 'open'), [true, false, false]);
    // Option A: filling the 1st opens the 2nd at once, before any save
    assert.deepEqual(pick(view({ rec_0_Cont_Dim_1: '1.2' }, {}), 'open'), [true, true, false]);
    const all = view({ rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c' }, {});
    assert.deepEqual(pick(all, 'open'), [true, true, true]);
    assert.equal(all.isFinalized, false);
});

test('save 1: the 1st check locks and stays sharp', () => {
    const data = { rec_0_Line: 'L', rec_0_Cont_Dim_1: '1.2' };
    const result = save(data, null);
    assert.deepEqual(result.lockedChecks, [{ rowIndex: 0, check: 1 }]);
    assert.deepEqual(result.lockedRows, []);
    assert.equal(data.rec_0_DimCheckLockedCount, 1);
    assert.equal(data.rec_0_DimCheck1LockedAt, NOW);
    assert.equal(data.rec_0_DimCheck1LockedBy, 'Op One');
    assert.equal(data.rec_0_DimCheckLocked, undefined);

    const state = view(data, data);
    assert.deepEqual(pick(state, 'savedLocked'), [true, false, false]);
    assert.deepEqual(pick(state, 'blurred'), [false, false, true]);
    assert.deepEqual(pick(state, 'open'), [false, true, false]);
    assert.equal(state.isFinalized, false);
    assert.match(state.stages[0].hint, /1st Check locked after save .*Op One/);
});

test('save 2 and save 3: checks lock in turn, the third locks the row', () => {
    const v1 = { rec_0_Line: 'L', rec_0_Cont_Dim_1: '1.2' };
    save(v1, null);
    const v2 = { ...v1, rec_0_Cont_Dim_2: '1.3' };
    const r2 = save(v2, { ...v1 }, { nowIso: LATER, user: QA });
    assert.deepEqual(r2.lockedChecks, [{ rowIndex: 0, check: 2 }]);
    assert.equal(v2.rec_0_DimCheckLockedCount, 2);
    assert.equal(v2.rec_0_DimCheck1LockedAt, NOW, '1st check keeps its own stamp');
    assert.equal(v2.rec_0_DimCheck2LockedBy, 'QA Two');
    assert.deepEqual(pick(view(v2, v2), 'blurred'), [false, false, false]);
    assert.deepEqual(pick(view(v2, v2), 'open'), [false, false, true]);

    const v3 = { ...v2, rec_0_Cont_Dim_3: '1.4' };
    const r3 = save(v3, { ...v2 });
    assert.deepEqual(r3.lockedRows, [0]);
    assert.equal(v3.rec_0_DimCheckLockedCount, 3);
    assert.equal(v3.rec_0_DimCheckLocked, true);
    const state = view(v3, v3);
    assert.equal(state.isFinalized, true);
    assert.deepEqual(pick(state, 'savedLocked'), [true, true, true]);
    assert.deepEqual(pick(state, 'blurred'), [false, false, false]);
    assert.equal(isRowDimCheckFinalized(v3, 0, 'standard'), true);
});

test('several checks filled before one save lock together', () => {
    const data = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b' };
    assert.deepEqual(save(data, null).lockedChecks.map(c => c.check), [1, 2]);
    assert.equal(data.rec_0_DimCheckLockedCount, 2);
});

test('the preview save (finalize off) locks nothing new', () => {
    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_DimCheckLockedCount: 1, rec_0_DimCheck1LockedAt: 'T0' };
    const draft = { ...prev, rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c' };
    const result = save(draft, prev, { finalize: false });
    assert.deepEqual(result.lockedChecks, []);
    assert.equal(draft.rec_0_DimCheckLockedCount, 1);
    assert.equal(draft.rec_0_DimCheck1LockedAt, 'T0');
});

test('submitting locks complete checks and keeps earlier stamps', () => {
    const data = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b',
        rec_0_DimCheckLockedCount: 1, rec_0_DimCheck1LockedAt: 'T0', rec_0_DimCheck1LockedBy: 'Op One', rec_0_DimCheck1LockedById: 7,
        rec_1_Line: 'M', rec_1_Cont_Dim_1: 'a', rec_1_Cont_Dim_2: 'b', rec_1_Cont_Dim_3: 'c' };
    const result = lockCompletedDimChecks(data, 'standard', QA, LATER);
    assert.equal(data.rec_0_DimCheck1LockedAt, 'T0', 'existing stamp not rewritten by the submitter');
    assert.equal(data.rec_0_DimCheck1LockedBy, 'Op One');
    assert.equal(data.rec_0_DimCheck2LockedBy, 'QA Two');
    assert.equal(data.rec_0_DimCheckLockedCount, 2);
    assert.deepEqual(result.lockedRows, [1]);
    assert.equal(data.rec_1_DimCheckLocked, true);
});

test('a partly filled crimping check does not lock and keeps the next one closed', () => {
    const data = { rec_0_Line: 'L', ...crimpCheck(1), rec_0_Cont_CH_Std2: '1.2', rec_0_Cont_CH_Obs2: '1.21' };
    applyDimCheckLocks({ recordData: data, previousRecordData: null, formType: 'crimping', finalize: true, user: USER, nowIso: NOW });
    assert.equal(data.rec_0_DimCheckLockedCount, 1);
    const state = view(data, data, 'crimping');
    assert.deepEqual(pick(state, 'savedLocked'), [true, false, false]);
    assert.deepEqual(pick(state, 'open'), [false, true, false]);
    assert.deepEqual(pick(state, 'blurred'), [false, false, true]);
});

test('out-of-order checks are refused, only on rows this save changes', () => {
    const gap = { rec_0_Line: 'L', rec_0_Cont_Dim_2: '1.3' };
    assert.match(findDimCheckSequenceError(gap, null, 'standard').message, /Row 1: Complete the 1st .*2nd/);
    assert.equal(findDimCheckSequenceError({ ...gap, rec_0_Remarks: 'x' }, gap, 'standard'), null);
    const ok = { rec_0_Cont_Dim_1: '1', rec_0_Cont_Dim_2: '2' };
    assert.ok(findDimCheckSequenceError({ ...ok, rec_0_Cont_Dim_1: '' }, ok, 'standard'));
    assert.equal(findDimCheckSequenceError({ ...crimpCheck(1), rec_0_Cont_CH_Std2: '1.2' }, null, 'crimping'), null);
});

test('changes to locked checks are detected, the rest of the row stays free', () => {
    const one = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_DimCheckLockedCount: 1 };
    assert.deepEqual(findChangedLockedRows({ ...one, rec_0_Cont_Dim_2: 'b', rec_0_Remarks: 'x', rec_0_Line: 'M' }, one, 'standard'), []);
    const c1 = findChangedLockedRows({ ...one, rec_0_Cont_Dim_1: 'z' }, one, 'standard');
    assert.deepEqual(c1, [{ rowIndex: 0, rowNo: 1, scope: 'check', lockedCount: 1, stages: [0], fields: ['Cont_Dim_1'] }]);
    assert.match(describeLockedChange(c1[0]), /Row 1: the 1st Dimension Check is already saved and locked/);
    assert.deepEqual(findChangedLockedRows({ ...one, rec_0_Cont_Dim_1: 'a ' }, one, 'standard'), [], 'trimmed');

    const two = { ...one, rec_0_Cont_Dim_2: 'b', rec_0_DimCheckLockedCount: 2 };
    assert.deepEqual(findChangedLockedRows({ ...two, rec_0_Cont_Dim_3: 'c', rec_0_Remarks: 'x' }, two, 'standard'), []);
    const c2 = findChangedLockedRows({ ...two, rec_0_Cont_Dim_1: 'y', rec_0_Cont_Dim_2: 'z' }, two, 'standard')[0];
    assert.deepEqual(c2.stages, [0, 1]);
    assert.match(describeLockedChange(c2), /1st and 2nd Dimension Checks are/);
});

test('a fully locked row: every field counts except decisions', () => {
    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c',
        rec_0_DimCheckLockedCount: 3, rec_0_DimCheckLocked: true, rec_1_Line: 'M' };
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_1_Line: 'N' }, prev, 'standard'), []);
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_0_Remarks: '' }, prev, 'standard'), [], 'empty equals missing');
    const r = findChangedLockedRows({ ...prev, rec_0_Remarks: 'x' }, prev, 'standard')[0];
    assert.equal(r.scope, 'row');
    assert.match(describeLockedChange(r), /Row 1 is locked because all three/);
    const approved = { ...prev, rec_0_RowStatus: 'APPROVED', rec_0_ActionBy: 'QA', rec_0_ActionAt: NOW, rec_0_ActionById: 'E1', rec_0_Approved_By: 'QA' };
    assert.deepEqual(findChangedLockedRows(approved, prev, 'standard'), []);
    assert.deepEqual(findChangedLockedRows({ ...prev, rec_0_Approved_By: 'Someone' }, prev, 'standard')[0].fields, ['Approved_By']);
});

test('a client cannot forge, raise or remove a lock', () => {
    const forged = { rec_0_Line: 'L', rec_0_DimCheckLocked: true, rec_0_DimCheckLockedCount: 3, rec_0_DimCheck1LockedBy: 'me' };
    save(forged, {}, { finalize: false });
    assert.equal(forged.rec_0_DimCheckLocked, undefined);
    assert.equal(forged.rec_0_DimCheckLockedCount, undefined);
    assert.equal(forged.rec_0_DimCheck1LockedBy, undefined);

    const prev = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_DimCheckLockedCount: 2,
        rec_0_DimCheck1LockedAt: 'T1', rec_0_DimCheck2LockedAt: 'T2' };
    const lowered = { ...prev, rec_0_DimCheckLockedCount: 0 };
    delete lowered.rec_0_DimCheck2LockedAt;
    save(lowered, prev, { finalize: false });
    assert.equal(lowered.rec_0_DimCheckLockedCount, 2);
    assert.equal(lowered.rec_0_DimCheck2LockedAt, 'T2');
});

test('an admin emptying a locked check drops the lock back', () => {
    const two = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_DimCheckLockedCount: 2, rec_0_DimCheck1LockedAt: 'T1' };
    const next = { ...two, rec_0_Cont_Dim_2: '' };
    assert.deepEqual(save(next, two).reopenedRows, [{ rowIndex: 0, from: 2, to: 1 }]);
    assert.equal(next.rec_0_DimCheckLockedCount, 1);
    assert.equal(next.rec_0_DimCheck1LockedAt, 'T1');

    const three = { ...two, rec_0_Cont_Dim_3: 'c', rec_0_DimCheckLockedCount: 3, rec_0_DimCheckLocked: true };
    const cleared = { ...three, rec_0_Cont_Dim_3: '' };
    save(cleared, three, { finalize: false });
    assert.equal(cleared.rec_0_DimCheckLockedCount, 2);
    assert.equal(cleared.rec_0_DimCheckLocked, undefined);
});

test('v1 full-row locks and legacy submitted sheets keep working', () => {
    const v1 = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_0_Cont_Dim_2: 'b', rec_0_Cont_Dim_3: 'c',
        rec_0_DimCheckLocked: true, rec_0_DimCheckLockedAt: 'T0', rec_0_DimCheckLockedBy: 'Old' };
    assert.equal(getRowDimCheckLockedCount(v1, 0, 'standard'), 3);
    const next = { ...v1 };
    save(next, v1, { finalize: false });
    assert.equal(next.rec_0_DimCheckLockedCount, 3);
    assert.equal(next.rec_0_DimCheck2LockedAt, 'T0', 'per-check stamps taken from the v1 row stamp');
    assert.equal(next.rec_0_DimCheckLockedAt, 'T0');

    const legacy = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_1_Line: 'M' };
    assert.equal(isLegacyDimLockStatus('submitted'), true);
    assert.equal(isLegacyDimLockStatus('PENDING'), false);
    assert.equal(getRowDimCheckLockedCount(legacy, 0, 'standard'), 0);
    assert.equal(getRowDimCheckLockedCount(legacy, 0, 'standard', { legacyLock: true }), 1);
    assert.equal(findChangedLockedRows({ ...legacy, rec_0_Cont_Dim_1: 'x' }, legacy, 'standard', { legacyLock: true }).length, 1);
    const stamped = { ...legacy };
    save(stamped, legacy, { finalize: false, legacyLock: true });
    assert.equal(stamped.rec_0_DimCheckLockedCount, 1);
    assert.equal(stamped.rec_0_DimCheck1LockedBy, 'Submitted before the lock rule');
});

test('lock stamps move with their row when a row above is deleted', () => {
    const data = { rec_0_Line: 'A', rec_1_Line: 'B', rec_1_DimCheckLockedCount: 1, rec_1_DimCheck1LockedAt: 'T0' };
    const moved = removeRowsFromRecordData(data, [0]);
    assert.equal(getRowDimCheckLockedCount(moved, 0, 'standard'), 1);
    assert.equal(moved.rec_0_DimCheck1LockedAt, 'T0');
});

test('complete checks on a row without Date/Line/Station/Operator are reported', () => {
    const data = { rec_0_Line: 'L', rec_0_Cont_Dim_1: 'a', rec_1_Cont_Dim_1: 'a', rec_2_Cont_Dim_1: '' };
    assert.deepEqual(findUnlockableCheckRows(data, {}, 'standard', 3), [2]);
    const result = save({ ...data }, null);
    assert.deepEqual(result.lockedChecks, [{ rowIndex: 0, check: 1 }]);
});

test('Visual Check quantities stay editable until the 3rd check is saved, then lock with the row', () => {
    for (const [formType, produced, ng, checks] of [
        ['standard', 'Cont1_Day_1', 'Cont1_Day_2', [{ rec_0_Cont_Dim_1: '1' }, { rec_0_Cont_Dim_2: '2' }, { rec_0_Cont_Dim_3: '3' }]],
        ['crimping', 'Cont_ProdQty', 'Cont_NGQty', [crimpCheck(1), crimpCheck(2), crimpCheck(3)]],
    ]) {
        let saved = { rec_0_Line: 'L1', rec_0_OperatorName: 'Op', [`rec_0_${produced}`]: '10', [`rec_0_${ng}`]: '0' };
        for (let n = 1; n <= 3; n++) {
            const draft = { ...saved, ...checks[n - 1] };
            applyDimCheckLocks({ recordData: draft, previousRecordData: { ...saved }, formType, finalize: true, user: USER, nowIso: NOW });
            saved = draft;
            assert.equal(getRowDimCheckLockedCount(saved, 0, formType), n);
            const edited = { ...saved, [`rec_0_${produced}`]: String(10 * (n + 1)), [`rec_0_${ng}`]: '1' };
            const changes = findChangedLockedRows(edited, saved, formType);
            if (n < 3) {
                assert.deepEqual(changes, [], `${formType}: Qty editable with ${n} check(s) saved`);
            } else {
                assert.equal(changes.length, 1);
                assert.equal(changes[0].scope, 'row');
                assert.deepEqual(changes[0].fields.sort(), [ng, produced].sort());
            }
        }
    }
});

test('isDimCheckStarted: any value in a check, complete or not', () => {
    assert.equal(isDimCheckStarted({}, 0, 'standard', 0), false);
    assert.equal(isDimCheckStarted({ rec_0_Cont_Dim_1: ' ' }, 0, 'standard', 0), false);
    assert.equal(isDimCheckStarted({ rec_0_Cont_Dim_1: '1.2' }, 0, 'src', 0), true);
    assert.equal(isDimCheckStarted({ rec_0_Cont_Len_Std1: 'N/A' }, 0, 'crimping', 0), true);
    assert.equal(isDimCheckStarted({ rec_0_Cont_Len_Std1: 'N/A' }, 0, 'crimping', 1), false);
});
