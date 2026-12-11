// Daily 5M mandatory columns, shared by the admin UI and the server.
//
// Every column of an active row must be filled before the sheet is saved or mailed, except the
// Containment Action columns (support person, quantities, NG detail, remarks and the 2-hourly
// Dimension Checks, which are filled in over the shift) and the fields the app fills itself.
//
// A row field is exactly one of:
//  - containment: never required (isContainmentField);
//  - system: filled by the app, or a select that always has a value; never required;
//  - mandatory: listed in MANDATORY_FIELDS. Some of these show a default text while nothing is
//    stored (e.g. "Visual"); `default` is that text, so an untouched cell counts as filled.

import { rowKey, isRowActive, DAILY_5M_MAX_ROWS } from './daily5mRowStatus.js';
import { isDimCheckStarted } from './daily5mDimensionCheck.js';

const CRIMPING_PARAMS = ['C/H', 'I/H', 'Strength', 'Length', 'Visual'];

const field = (name, label, extra = {}) => ({ field: name, label, ...extra });
// Sheet section of each field (as in the column headings), so a message says where to look
const inSection = (section, fields) => fields.map(d => Object.freeze({ ...d, section }));

const STANDARD_FIELDS = Object.freeze([
    ...inSection('Abnormal Condition', [
    field('Date', 'Date'),
    field('Line', 'Line'),
    field('Shift', 'Shift'),
    field('Type', 'Planned/Un-Planned'),
    field('Process', 'Process'),
    field('Problem', 'Problem'),
    field('OpName', 'Operator Name'),
    field('CurSkill', 'Current Skill Level'),
    field('ReqSkill', 'Req. Min Skill Level'),
    field('Deputed', 'Deputy Person Name'),
    field('DeputedCode', 'Employee Code'),
    field('ActSkill', 'Actual Skill Level'),
    field('From', 'Deputed From'),
    field('Plan', 'Deputed on Plan'),
    field('OJT', 'OJT Status'),
    ]),
    ...inSection('Retroactive', [
    field('Retro1_Visual', 'Visual Retro', { default: 'Visual' }),
    field('Retro1_VisualSOP', 'Visual Retro Method', { default: 'Visual as per SOP' }),
    field('Retro1_NA', 'Visual Retro Result'),
    field('Retro2_Dim', 'Dimension Retro', { default: 'Dimension' }),
    field('Retro2_Desc', 'Dimension Retro Method', { default: 'Dim as per Dim board\n(if change at F/A process)' }),
    field('Retro2_NA', 'Dimension Retro Result'),
    field('Retro3_TQ', 'Total Qty (Retro)'),
    field('Retro3_NG', 'NG Qty (Retro)'),
    ]),
    ...inSection('First Part Approval', [
    field('FP_Leader', 'Inspector Name'),
    field('FP_PartNo', 'Part No.'),
    field('FP_LotNo', 'Lot No.'),
    ...[1, 2, 3, 4, 5].map(n => field(`FP_SrNo_${n}`, `Circuit No. ${n}`)),
    field('FP1_VisualSOP', 'First Piece Visual Method', { default: 'Visual(As per SOP)' }),
    ...[1, 2, 3, 4, 5].map(n => field(`FP1_Chk${n}`, `Visual Check (Circuit ${n})`)),
    field('FP2_Desc', 'First Piece Dimension Method', { default: 'Dim as per Dim board(If F/A)' }),
    ...[1, 2, 3, 4, 5].map(n => field(`FP2_Chk${n}`, `Dimension Check (Circuit ${n})`)),
    field('Result_2', 'NG Detail', { default: '0' }),
    ]),
    ...inSection('Result', [
    field('Result_1', 'QA Shift In-charge'),
    field('Owner_Sign', 'Process Owner'),
    ]),
]);

const crimpingParamFields = () => CRIMPING_PARAMS.flatMap(p => crimpingParamFieldsOf(p)
    .map(d => Object.freeze({ ...d, section: d.field.startsWith('Setup_') ? 'Set up Verification (Parameters)' : 'Retroactive' })));
const crimpingParamFieldsOf = (p) => {
    if (p === 'Visual') {
        return [
            field('Retro_Visual_TQ', 'Retro Visual Total Qty'),
            field('Retro_Visual_NG', 'Retro Visual NG Qty'),
            field('Setup_Visual_OK', 'Setup Verification Visual'),
        ];
    }
    if (p === 'Length') {
        return [
            field('Retro_Length_F', 'Retro Standard Length (F)'),
            field('Result_Length_F', 'Retro Result Length (F)'),
            field('Setup_Length_F', 'Setup Verification Length (F)'),
            field('Setup_Length_R', 'Setup Verification Length (R)'),
        ];
    }
    return [
        field(`Retro_${p}_F`, `Retro Standard ${p} (F)`),
        field(`Retro_${p}_R`, `Retro Standard ${p} (R)`),
        field(`Result_${p}_F`, `Retro Result ${p} (F)`),
        field(`Result_${p}_R`, `Retro Result ${p} (R)`),
        field(`Setup_${p}_F`, `Setup Verification ${p} (F)`),
        field(`Setup_${p}_R`, `Setup Verification ${p} (R)`),
    ];
};

const CRIMPING_FIELDS = Object.freeze([
    ...inSection('Abnormal Condition', [
    field('Date', 'Date'),
    field('StationMC', 'Station M/C No'),
    field('Shift', 'Shift'),
    field('Type', 'Planned/Un-Planned'),
    field('Problem', 'Problem'),
    field('Process', 'Process Name'),
    field('OperatorName', 'Operator Name'),
    field('CSL', 'Current Skill Level'),
    field('ReqSkill', 'Req. Min Skill Level'),
    field('DeputedPerson', 'Deputy Person Name'),
    field('EmpCode', 'Employee Code'),
    field('ActSkill', 'Actual Skill Level'),
    field('From', 'Deputed From'),
    field('DeputedOnPlan', 'Deputed on Plan'),
    field('OJT', 'OJT Status'),
    ]),
    ...inSection('Setup Approval', [
    field('InspectorName', 'Inspector Name'),
    field('PartNo', 'Part No.'),
    field('LotNo', 'Lot No.'),
    field('CircuitNo', 'Circuit No.'),
    ]),
    ...crimpingParamFields(),
    ...inSection('Result', [
    field('QA_Incharge', 'QA Shift In-charge'),
    field('Process_Owner', 'Process Owner'),
    field('Result_Status', 'Result'),
    ]),
]);

export const MANDATORY_FIELDS = Object.freeze({
    standard: STANDARD_FIELDS,
    src: STANDARD_FIELDS,
    crimping: CRIMPING_FIELDS,
});

const fieldsFor = (formType) => MANDATORY_FIELDS[formType] || MANDATORY_FIELDS.standard;

// field name -> descriptor, per form type, for O(1) lookups
const BY_FIELD = Object.freeze(Object.fromEntries(Object.entries(MANDATORY_FIELDS)
    .map(([formType, fields]) => [formType, new Map(fields.map(d => [d.field, d]))])));

// Filled in by the app (lookups, approval, lock stamps), header labels, or selects that always show a value.
const SYSTEM_FIELDS = new Set([
    'RowStatus', 'ActionBy', 'ActionById', 'ActionAt', 'RejectReason', 'Approved_By',
    'OpCode', 'OperatorId', 'FP_1',
    'DeputedDeptId', 'DeputedDeptName', 'DeputedLineName', 'DeputedSubSectionName',
    'Retro_Status', 'Retro_Status_Top',
]);
const SYSTEM_PATTERNS = [/^DimCheck/, /^Param_/, /^Retro_Status_/];

// Containment Action › Visual Check (100%) sub-columns per form type.
export const VISUAL_QTY_FIELDS = Object.freeze({
    standard: Object.freeze({ produced: 'Cont1_Day_1', ng: 'Cont1_Day_2' }),
    src: Object.freeze({ produced: 'Cont1_Day_1', ng: 'Cont1_Day_2' }),
    crimping: Object.freeze({ produced: 'Cont_ProdQty', ng: 'Cont_NGQty' }),
});
const visualQtyFor = (formType) => VISUAL_QTY_FIELDS[formType] || VISUAL_QTY_FIELDS.standard;
const VISUAL_QTY_SECTION = 'Containment Action › Visual Check (100%)';

// Containment columns that become required on a row once a condition holds. The Visual Check
// quantities stay editable after saving until the 3rd Dimension Check is saved (the row lock).
const CONDITIONAL_RULES = Object.freeze([
    Object.freeze({
        id: 'visual-qty-after-1st-check',
        section: VISUAL_QTY_SECTION,
        // Any value in the 1st Dimension Check, complete or not
        applies: (recordData, rowIndex, formType) => isDimCheckStarted(recordData, rowIndex, formType, 0),
        required: (formType) => [
            { field: visualQtyFor(formType).produced, label: 'Produced Qty.' },
            { field: visualQtyFor(formType).ng, label: 'NG Qty.' },
        ],
    }),
]);

// Whether the Visual Check quantities are required on this row (1st Dimension Check started).
export const isVisualQtyRequired = (recordData, rowIndex, formType) =>
    CONDITIONAL_RULES[0].applies(recordData, rowIndex, formType);

const WHOLE_NUMBER = /^\d+$/;

// Produced / NG Qty values once both are filled: whole numbers >= 0, NG not more than Produced.
// Returns [{ field, label, section, extraFields? }].
function visualQtyProblems(recordData, rowIndex, formType) {
    const { produced, ng } = visualQtyFor(formType);
    const p = String(recordData?.[rowKey(rowIndex, produced)] ?? '').trim();
    const n = String(recordData?.[rowKey(rowIndex, ng)] ?? '').trim();
    const problems = [];
    if (p !== '' && !WHOLE_NUMBER.test(p)) problems.push({ field: produced, label: `Produced Qty. must be a whole number (is "${p}")`, section: VISUAL_QTY_SECTION });
    if (n !== '' && !WHOLE_NUMBER.test(n)) problems.push({ field: ng, label: `NG Qty. must be a whole number (is "${n}")`, section: VISUAL_QTY_SECTION });
    if (problems.length === 0 && p !== '' && n !== '' && Number(n) > Number(p)) {
        problems.push({ field: ng, label: `NG Qty. (${n}) is more than Produced Qty. (${p})`, section: VISUAL_QTY_SECTION, extraFields: [produced] });
    }
    return problems;
}

// Containment Action columns: never required (except through CONDITIONAL_RULES).
export const isContainmentField = (formType, name) =>
    name.startsWith('Cont') || (formType === 'crimping' && name === 'Remarks');

// 'containment' | 'system' | 'mandatory' | 'unknown' for a row field name (without the rec_N_ prefix).
export function classifyField(formType, name) {
    if (isContainmentField(formType, name)) return 'containment';
    if (BY_FIELD[formType]?.has(name) || (!BY_FIELD[formType] && BY_FIELD.standard.has(name))) return 'mandatory';
    if (SYSTEM_FIELDS.has(name) || SYSTEM_PATTERNS.some(re => re.test(name))) return 'system';
    return 'unknown';
}

export const getMandatoryFields = (formType) => fieldsFor(formType);

const isFilled = (value) => value !== undefined && value !== null && String(value).trim() !== '';

// Active rows missing a mandatory column. With `onlyRows` (a Set of row indexes) only those rows
// are checked. Also applies CONDITIONAL_RULES (e.g. Produced / NG Qty once the 1st Dimension Check
// is started, with their value checks). Returns [{ rowIndex, rowNo, missing: [label],
// fields: [{ field, label, section, extraFields? }] }] in row order; `extraFields` are other cells
// of the same problem (to highlight too). O(rows x fields).
export function validateMandatoryRows(recordData, formType, rowCount = DAILY_5M_MAX_ROWS, { onlyRows = null } = {}) {
    const errors = [];
    const fields = fieldsFor(formType);
    for (let i = 0; i < Math.min(rowCount, DAILY_5M_MAX_ROWS); i++) {
        if (onlyRows && !onlyRows.has(i)) continue;
        if (!isRowActive(recordData, i)) continue;
        const missingFields = fields.filter(d => {
            const stored = recordData?.[rowKey(i, d.field)];
            return !isFilled(stored !== undefined ? stored : d.default);
        }).map(d => ({ field: d.field, label: d.label, section: d.section }));
        for (const rule of CONDITIONAL_RULES) {
            if (!rule.applies(recordData, i, formType)) continue;
            for (const d of rule.required(formType)) {
                if (!isFilled(recordData?.[rowKey(i, d.field)])) missingFields.push({ ...d, section: rule.section });
            }
            if (rule.id === 'visual-qty-after-1st-check') missingFields.push(...visualQtyProblems(recordData, i, formType));
        }
        if (missingFields.length > 0) {
            errors.push({
                rowIndex: i,
                rowNo: i + 1,
                missing: missingFields.map(d => d.label),
                fields: missingFields,
            });
        }
    }
    return errors;
}

// "Row 1 › First Part Approval: Circuit No. 4, Circuit No. 5; Result: Process Owner"
const describeRow = (e) => {
    if (!e.fields) return `Row ${e.rowNo}: Missing — ${e.missing.join(', ')}`;
    const bySection = new Map();
    for (const f of e.fields) {
        const key = f.section || 'Other';
        if (!bySection.has(key)) bySection.set(key, []);
        bySection.get(key).push(f.label);
    }
    return `Row ${e.rowNo} › ${[...bySection].map(([section, labels]) => `${section}: ${labels.join(', ')}`).join('; ')}`;
};

// One message per row with missing columns, at most `max` of them plus a summary line.
export function formatMandatoryErrors(errors, max = 3) {
    const lines = errors.slice(0, max).map(describeRow);
    if (errors.length > max) lines.push(`…and ${errors.length - max} more row${errors.length - max > 1 ? 's' : ''} with missing columns.`);
    return lines;
}

const normalize = (value) => {
    if (value === undefined || value === null) return '';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value).trim();
};
const DECISION_FIELDS = new Set(['RowStatus', 'ActionBy', 'ActionById', 'ActionAt', 'RejectReason', 'Approved_By']);
const ROW_KEY = /^rec_(\d+)_(.+)$/;

// Rows whose data (other than the approve/reject decision and lock stamps) differs between the
// two versions: one pass over both key sets. Returns a Set of row indexes.
export function findRowsWithDataChanges(recordData, previousRecordData) {
    const rows = new Set();
    const keys = new Set([...Object.keys(recordData || {}), ...Object.keys(previousRecordData || {})]);
    for (const key of keys) {
        const m = ROW_KEY.exec(key);
        if (!m) continue;
        const rowIndex = Number(m[1]);
        if (rows.has(rowIndex)) continue;
        const name = m[2];
        if (DECISION_FIELDS.has(name) || /^DimCheck/.test(name)) continue;
        if (normalize(recordData?.[key]) !== normalize(previousRecordData?.[key])) rows.add(rowIndex);
    }
    return rows;
}

// Rows this version newly marks APPROVED (they were not approved in `previousRecordData`). O(rows).
export function findNewlyApprovedRows(recordData, previousRecordData) {
    const rows = new Set();
    for (let i = 0; i < DAILY_5M_MAX_ROWS; i++) {
        if (recordData?.[rowKey(i, 'RowStatus')] === 'APPROVED' && previousRecordData?.[rowKey(i, 'RowStatus')] !== 'APPROVED') {
            rows.add(i);
        }
    }
    return rows;
}

// What would stop saving `recordData` over `previousRecordData` (the saved version), the same check
// on the admin UI and the server: rows whose data changes must be complete, and so must a row being
// approved (a rejected row need not be). Returns the validateMandatoryRows result, plus
// `approvedRows` (the newly approved row indexes) for messages.
export function findSaveBlockers(recordData, previousRecordData, formType, rowCount = DAILY_5M_MAX_ROWS) {
    const rows = findRowsWithDataChanges(recordData, previousRecordData);
    const approvedRows = findNewlyApprovedRows(recordData, previousRecordData);
    for (const i of approvedRows) rows.add(i);
    const errors = validateMandatoryRows(recordData, formType, rowCount, { onlyRows: rows });
    errors.approvedRows = approvedRows;
    return errors;
}

// One message for findSaveBlockers errors of a row action ('approved' / 'rejected') on `targetRow`
// (0-based): about that row when it is the problem, otherwise about the other rows' unsaved edits.
export function formatBlockers(errors, { action = 'approved', targetRow = null } = {}) {
    if (!errors || errors.length === 0) return '';
    const verb = action === 'rejected' ? 'rejected' : 'approved';
    const own = errors.find(e => e.rowIndex === targetRow);
    if (own) {
        const detail = describeRow(own).replace(/^Row \d+ › /, '');
        const others = errors.length - 1;
        return `Row ${own.rowNo} can't be ${verb} yet: ${detail}${others > 0 ? ` (and ${others} other row${others > 1 ? 's' : ''} with unsaved missing columns)` : ''}`;
    }
    return `Save or complete the sheet first — ${formatMandatoryErrors(errors).join(' ')}`;
}
