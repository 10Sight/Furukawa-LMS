import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MANDATORY_FIELDS, classifyField, isContainmentField, validateMandatoryRows, formatMandatoryErrors,
    findRowsWithDataChanges, isVisualQtyRequired, findSaveBlockers, findNewlyApprovedRows, formatBlockers,
} from './daily5mMandatory.js';

// A row with every mandatory column filled (defaulted ones left untouched) and no containment data
const completeRow = (formType, row = 0) => Object.fromEntries(MANDATORY_FIELDS[formType]
    .filter(d => d.default === undefined)
    .map(d => [`rec_${row}_${d.field}`, 'x']));

for (const formType of ['standard', 'src', 'crimping']) {
    test(`${formType}: a complete row passes without any containment column`, () => {
        assert.deepEqual(validateMandatoryRows(completeRow(formType), formType, 20), []);
    });

    test(`${formType}: one empty column is reported by its label`, () => {
        const d = MANDATORY_FIELDS[formType].find(f => f.field === 'Date');
        const data = { ...completeRow(formType), rec_0_Date: '  ' };
        // still active through Line / Station / Operator
        assert.deepEqual(validateMandatoryRows(data, formType, 20), [{
            rowIndex: 0, rowNo: 1, missing: [d.label],
            fields: [{ field: 'Date', label: d.label, section: 'Abnormal Condition' }],
        }]);
    });
}

test('a defaulted column counts as filled until it is cleared', () => {
    const data = completeRow('standard');
    assert.equal(data.rec_0_Retro1_Visual, undefined);
    assert.deepEqual(validateMandatoryRows(data, 'standard', 20), []);
    const errors = validateMandatoryRows({ ...data, rec_0_Retro1_Visual: '' }, 'standard', 20);
    assert.deepEqual(errors[0].missing, ['Visual Retro']);
});

test('containment and system columns are never required', () => {
    const data = { ...completeRow('crimping'), rec_0_Remarks: '', rec_0_Cont_CH_Std1: '', rec_0_RowStatus: '' };
    assert.deepEqual(validateMandatoryRows(data, 'crimping', 20), []);
    assert.equal(isContainmentField('crimping', 'Remarks'), true);
    assert.equal(isContainmentField('standard', 'Cont1_Remarks'), true);
    assert.equal(isContainmentField('standard', 'Cont_Dim_2'), true);
    assert.equal(isContainmentField('standard', 'Remarks'), false);
});

test('inactive rows are skipped and onlyRows limits the rows checked', () => {
    const data = { ...completeRow('standard', 0), rec_1_Line: 'L1', rec_3_Process: 'only process' };
    assert.deepEqual(validateMandatoryRows(data, 'standard', 20).map(e => e.rowNo), [2]);
    assert.deepEqual(validateMandatoryRows(data, 'standard', 20, { onlyRows: new Set([0]) }), []);
    assert.deepEqual(validateMandatoryRows(data, 'standard', 1), []);
});

test('every field the sheet renders is classified', () => {
    const rendered = {
        standard: ['ActSkill', 'Approved_By', 'Cont1_Day_1', 'Cont1_Day_2', 'Cont1_Remarks', 'Cont1_Shift', 'Cont3_NGDetail',
            'Cont_Dim_1', 'Cont_Dim_2', 'Cont_Dim_3', 'Cont_NGQty', 'Cont_ProdQty', 'CurSkill', 'Date', 'Deputed', 'DeputedCode',
            'DeputedDeptId', 'DeputedDeptName', 'DeputedLineName', 'DeputedSubSectionName', 'FP1_VisualSOP', 'FP2_Desc', 'FP_1',
            'FP_Leader', 'FP_LotNo', 'FP_PartNo', 'FP_SrNo_1', 'FP_SrNo_5', 'FP1_Chk3', 'FP2_Chk4', 'From', 'Line', 'OJT', 'OpCode',
            'OpName', 'Owner_Sign', 'Plan', 'Process', 'Problem', 'ReqSkill', 'Result_1', 'Result_2', 'Retro1_NA', 'Retro1_Visual',
            'Retro1_VisualSOP', 'Retro2_Desc', 'Retro2_Dim', 'Retro2_NA', 'Retro3_NG', 'Retro3_TQ', 'Retro_Status', 'Shift', 'Type',
            'RowStatus', 'ActionAt', 'DimCheckLockedCount', 'DimCheck1LockedAt'],
        crimping: ['ActSkill', 'CSL', 'CircuitNo', 'Cont_CH_Obs1', 'Cont_Len_Std3', 'Cont_NGDetail', 'Cont_NGQty', 'Cont_ProdQty',
            'Cont_SupportPerson', 'Date', 'DeputedOnPlan', 'DeputedPerson', 'EmpCode', 'From', 'InspectorName', 'LotNo', 'OJT',
            'OperatorId', 'OperatorName', 'PartNo', 'Process', 'Process_Owner', 'Problem', 'QA_Incharge', 'Remarks', 'ReqSkill',
            'Result_Status', 'Retro_Status_Top', 'Shift', 'StationMC', 'Type', 'Param_C/H', 'Retro_Status_Strength',
            'Result_C/H_F', 'Retro_I/H_R', 'Setup_Strength_F', 'Setup_Visual_OK', 'Retro_Visual_TQ', 'Retro_Visual_NG'],
    };
    for (const [formType, names] of Object.entries(rendered)) {
        const unknown = names.filter(n => classifyField(formType, n) === 'unknown');
        assert.deepEqual(unknown, [], `${formType}: unclassified ${unknown.join(', ')}`);
    }
    assert.equal(classifyField('standard', 'FP_SrNo_3'), 'mandatory');
    assert.equal(classifyField('crimping', 'Remarks'), 'containment');
    assert.equal(classifyField('standard', 'OpCode'), 'system');
});

test('every mandatory column has a sheet section', () => {
    for (const fields of Object.values(MANDATORY_FIELDS)) {
        assert.deepEqual(fields.filter(d => !d.section).map(d => d.field), []);
    }
    const sectionOf = (formType, name) => MANDATORY_FIELDS[formType].find(d => d.field === name).section;
    assert.equal(sectionOf('standard', 'FP_SrNo_4'), 'First Part Approval');
    assert.equal(sectionOf('crimping', 'Setup_C/H_F'), 'Set up Verification (Parameters)');
    assert.equal(sectionOf('crimping', 'Retro_C/H_F'), 'Retroactive');
});

test('the message groups missing columns by section', () => {
    const data = { ...completeRow('standard'), rec_0_FP_SrNo_4: '', rec_0_FP_SrNo_5: ' ', rec_0_Owner_Sign: '' };
    const [line] = formatMandatoryErrors(validateMandatoryRows(data, 'standard', 20));
    assert.equal(line, 'Row 1 › First Part Approval: Circuit No. 4, Circuit No. 5; Result: Process Owner');
});

test('error messages are capped', () => {
    const errors = [1, 2, 3, 4, 5].map(n => ({ rowNo: n, missing: ['Date'] }));
    const lines = formatMandatoryErrors(errors, 3);
    assert.equal(lines.length, 4);
    assert.equal(lines[0], 'Row 1: Missing — Date');
    assert.match(lines[3], /2 more rows/);
});

test('rows with data changes ignore approve/reject fields and lock stamps', () => {
    const prev = { rec_0_Line: 'A', rec_1_Line: 'B', rec_2_Line: 'C' };
    const next = {
        ...prev,
        rec_0_RowStatus: 'APPROVED', rec_0_ActionAt: 'now', rec_0_Approved_By: 'QA', rec_0_DimCheckLockedCount: 1,
        rec_1_Line: 'B ',
        rec_2_PartNo: 'P-1',
    };
    assert.deepEqual([...findRowsWithDataChanges(next, prev)], [2]);
});

// --- Visual Check (100%) quantities linked to the 1st Dimension Check ---
const QTY = { standard: ['Cont1_Day_1', 'Cont1_Day_2'], src: ['Cont1_Day_1', 'Cont1_Day_2'], crimping: ['Cont_ProdQty', 'Cont_NGQty'] };
const firstCheck = { standard: { rec_0_Cont_Dim_1: '1.25' }, src: { rec_0_Cont_Dim_1: '1.25' }, crimping: { rec_0_Cont_CH_Std1: '1.2' } };
const qtyEntries = (errors) => (errors[0]?.fields || []).filter(f => f.section === 'Containment Action › Visual Check (100%)');

for (const formType of ['standard', 'src', 'crimping']) {
    test(`${formType}: Produced and NG Qty are required once the 1st Check has a value`, () => {
        assert.deepEqual(validateMandatoryRows(completeRow(formType), formType, 20), []);
        assert.equal(isVisualQtyRequired(completeRow(formType), 0, formType), false);
        const data = { ...completeRow(formType), ...firstCheck[formType] };
        assert.equal(isVisualQtyRequired(data, 0, formType), true);
        assert.deepEqual(qtyEntries(validateMandatoryRows(data, formType, 20)).map(f => [f.field, f.label]),
            [[QTY[formType][0], 'Produced Qty.'], [QTY[formType][1], 'NG Qty.']]);
        const filled = { ...data, [`rec_0_${QTY[formType][0]}`]: '120', [`rec_0_${QTY[formType][1]}`]: '0' };
        assert.deepEqual(validateMandatoryRows(filled, formType, 20), []);
    });
}

test('crimping: a 1st Check with only one of its four fields counts as started', () => {
    const data = { ...completeRow('crimping'), rec_0_Cont_Len_Obs1: 'N/A' };
    assert.equal(isVisualQtyRequired(data, 0, 'crimping'), true);
    assert.equal(qtyEntries(validateMandatoryRows(data, 'crimping', 20)).length, 2);
});

test('Visual Check quantities must be whole numbers and NG not more than Produced', () => {
    const base = { ...completeRow('standard'), rec_0_Cont_Dim_1: '1.25' };
    const run = (p, n) => qtyEntries(validateMandatoryRows({ ...base, rec_0_Cont1_Day_1: p, rec_0_Cont1_Day_2: n }, 'standard', 20));
    assert.deepEqual(run('10', '0'), []);
    assert.deepEqual(run(' 10 ', '10'), []);
    assert.deepEqual(run('abc', '1').map(f => f.field), ['Cont1_Day_1']);
    assert.deepEqual(run('10', '-1').map(f => f.field), ['Cont1_Day_2']);
    assert.deepEqual(run('10', '2.5').map(f => f.field), ['Cont1_Day_2']);
    const [over] = run('10', '12');
    assert.equal(over.label, 'NG Qty. (12) is more than Produced Qty. (10)');
    assert.deepEqual(over.extraFields, ['Cont1_Day_1']);
    const [line] = formatMandatoryErrors(validateMandatoryRows({ ...base, rec_0_Cont1_Day_1: '10', rec_0_Cont1_Day_2: '12' }, 'standard', 20));
    assert.equal(line, 'Row 1 › Containment Action › Visual Check (100%): NG Qty. (12) is more than Produced Qty. (10)');
});

test('clearing the 1st Check makes the quantities optional again; inactive rows are skipped', () => {
    const data = { ...completeRow('standard'), rec_0_Cont_Dim_1: '' };
    assert.deepEqual(validateMandatoryRows(data, 'standard', 20), []);
    assert.deepEqual(validateMandatoryRows({ rec_2_Cont_Dim_1: '1.25' }, 'standard', 20), []);
});

test('an approve/reject-only save does not re-check a row whose quantities are empty', () => {
    const prev = { ...completeRow('standard'), rec_0_Cont_Dim_1: '1.25' };
    const next = { ...prev, rec_0_RowStatus: 'APPROVED', rec_0_ActionAt: 'now', rec_0_Approved_By: 'QA' };
    assert.deepEqual(validateMandatoryRows(next, 'standard', 20, { onlyRows: findRowsWithDataChanges(next, prev) }), []);
});

// --- Row approve / reject: the save check both sides run ---
const decide = (data, row, status) => ({ ...data, [`rec_${row}_RowStatus`]: status, [`rec_${row}_ActionAt`]: 'now', [`rec_${row}_Approved_By`]: 'QA' });
const incomplete = (row) => { const d = completeRow('standard', row); delete d[`rec_${row}_FP_SrNo_4`]; return d; };

test('approving a complete saved row is not blocked', () => {
    const saved = completeRow('standard');
    assert.deepEqual([...findSaveBlockers(decide(saved, 0, 'APPROVED'), saved, 'standard')], []);
});

test('approving an incomplete saved row is blocked on that row only; rejecting it is not', () => {
    const saved = { ...incomplete(0), ...incomplete(1) };
    const approve = findSaveBlockers(decide(saved, 0, 'APPROVED'), saved, 'standard');
    assert.deepEqual(approve.map(e => e.rowNo), [1]);
    assert.deepEqual([...approve.approvedRows], [0]);
    assert.equal(formatBlockers(approve, { action: 'approved', targetRow: 0 }), "Row 1 can't be approved yet: First Part Approval: Circuit No. 4");
    assert.deepEqual([...findSaveBlockers(decide(saved, 0, 'REJECTED'), saved, 'standard')], []);
});

test('unsaved incomplete edits in another row block the action and are named', () => {
    const saved = completeRow('standard', 0);
    const onScreen = { ...saved, ...incomplete(2) };
    const errors = findSaveBlockers(decide(onScreen, 0, 'APPROVED'), saved, 'standard');
    assert.deepEqual(errors.map(e => e.rowNo), [3]);
    assert.match(formatBlockers(errors, { action: 'approved', targetRow: 0 }), /^Save or complete the sheet first — Row 3 › First Part Approval: Circuit No. 4/);
});

test('an already approved incomplete row is not re-checked; containment empty never blocks approval', () => {
    const legacy = { ...incomplete(0), rec_0_RowStatus: 'APPROVED' };
    assert.deepEqual([...findNewlyApprovedRows(legacy, legacy)], []);
    assert.deepEqual([...findSaveBlockers({ ...legacy, rec_0_ActionAt: 'later' }, legacy, 'standard')], []);
    const saved = completeRow('standard');
    assert.deepEqual([...findSaveBlockers(decide(saved, 0, 'APPROVED'), saved, 'standard')], []);
    const started = { ...saved, rec_0_Cont_Dim_1: '1.25' };
    const errors = findSaveBlockers(decide(started, 0, 'APPROVED'), started, 'standard');
    assert.deepEqual(errors[0].missing, ['Produced Qty.', 'NG Qty.']);
});
