import RevisionRecord from "../models/revisionRecord.model.js";
import { hasPermission } from "../middlewares/roleAuth.middleware.js";
import { SYSTEM_PERMISSIONS } from "../controllers/rolesPermissions.controller.js";
import { normalizeDocField } from "./testPaperDocControl.util.js";

// DOJO evaluation test document control (Doc. No. / Rev. No. / Issue Date / Rev. Date).
//
// A test is in one of two modes:
//  - hasOwnDocControl = true  -> prints its own four values (set by a user holding
//                                dojo_evaluation_test:doc_control in the test builder)
//  - hasOwnDocControl = false -> prints the department-wise values from the Revision
//                                Table (sheet key "evaluation-test-attempt"), resolved by the
//                                trainee's department/section, then department, then global.
//                                An unregistered trainee falls back to the test's department.
//
// Each attempt stores the values it was created with (evaluation_test_attempts.snapshotDocNo
// etc.), so later edits to the test or the Revision Table never rewrite graded sheets.
// Mirrors testPaperDocControl.util.js — keep the two in step.

import {
    EVALUATION_TEST_SHEET_KEY,
    LEGACY_EVAL_DOC_CONTROL,
    DOC_CONTROL_FIELDS,
    SNAPSHOT_COLUMN,
} from "./evaluationTestDocControl.constants.js";

export { EVALUATION_TEST_SHEET_KEY, LEGACY_EVAL_DOC_CONTROL, DOC_CONTROL_FIELDS, SNAPSHOT_COLUMN, normalizeDocField };

export const canManageEvaluationDocControl = (user) =>
    hasPermission(user, SYSTEM_PERMISSIONS.DOJO_EVALUATION_TEST_DOC_CONTROL);

const toBit = (v) => (v === true || v === 1 || v === "1" || v === "true" ? 1 : 0);

// Doc-control fields from a create/update request body, normalized. Users without the
// permission get {} — callers then write nothing, so a test's document control can only
// ever be changed by a permission holder (the request is not rejected, just ignored).
export const pickEvaluationDocControl = (user, body = {}) => {
    if (!canManageEvaluationDocControl(user)) return {};
    const out = {};
    if (body.hasOwnDocControl !== undefined) out.hasOwnDocControl = toBit(body.hasOwnDocControl);
    for (const f of DOC_CONTROL_FIELDS) {
        const v = normalizeDocField(body[f]);
        if (v !== undefined) out[f] = v;
    }
    return out;
};

// The four values a test prints for a trainee in the given department/section.
// `test` needs { hasOwnDocControl, docNo, revNo, issueDate, revDate, departmentId }.
export const resolveEvaluationTestDocControl = async (test, { departmentId = null, sectionId = null } = {}) => {
    if (test?.hasOwnDocControl) {
        return Object.fromEntries(DOC_CONTROL_FIELDS.map((f) => [f, test[f] || null]));
    }
    const deptId = departmentId || test?.departmentId || null;
    let record = null;
    try {
        record = await RevisionRecord.findLatestForScope(EVALUATION_TEST_SHEET_KEY, deptId, sectionId || null);
    } catch {
        record = null;
    }
    return Object.fromEntries(DOC_CONTROL_FIELDS.map((f) => [f, record?.[f] || LEGACY_EVAL_DOC_CONTROL[f]]));
};

// Snapshot columns to store on a new attempt. Blank values are stored as "" (not NULL) so
// "snapshot taken, field blank" stays distinguishable from "no snapshot" (all NULL).
export const toAttemptSnapshot = (doc) =>
    Object.fromEntries(DOC_CONTROL_FIELDS.map((f) => [SNAPSHOT_COLUMN[f], doc?.[f] ?? ""]));

export const hasAttemptSnapshot = (attempt) =>
    DOC_CONTROL_FIELDS.some((f) => attempt?.[SNAPSHOT_COLUMN[f]] != null);

// The values an attempt's sheet prints: its own snapshot when it has one, otherwise resolved
// live (defensive — the migration backfills older rows).
export const resolveAttemptDocControl = async (attempt, test, { departmentId, sectionId } = {}) => {
    if (hasAttemptSnapshot(attempt)) {
        return Object.fromEntries(DOC_CONTROL_FIELDS.map((f) => [f, attempt[SNAPSHOT_COLUMN[f]] || null]));
    }
    return resolveEvaluationTestDocControl(test, {
        departmentId: departmentId ?? attempt?.studentDeptId ?? null,
        sectionId: sectionId ?? attempt?.studentSectionId ?? null,
    });
};
