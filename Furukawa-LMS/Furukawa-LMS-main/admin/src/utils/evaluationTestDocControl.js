// DOJO evaluation test document control (Doc. No. / Rev. No. / Issue Date / Rev. Date).
// Mirrors server/utils/evaluationTestDocControl.util.js — keep the two in step.

export const EVALUATION_TEST_SHEET_KEY = "evaluation-test-attempt";

// What every DOJO evaluation sheet printed before the Revision Table had a value; the
// fallback when the Revision Table has no value for a field.
export const LEGACY_EVAL_DOC_CONTROL = Object.freeze({
    docNo: "ST-S16-01 FORMAT 4 -E",
    revNo: "01",
    issueDate: "17.01.2024",
    revDate: "28.02.2025",
});

export const EVAL_DOC_CONTROL_PERMISSION = "dojo_evaluation_test:doc_control";

// Same rule the server enforces (roleAuth hasPermission): SUPERADMIN and ADMIN always,
// otherwise only a custom role that includes the permission.
export const canManageEvaluationTestDocControl = (user) => {
    if (!user) return false;
    if (user.role === "SUPERADMIN" || user.role === "ADMIN") return true;
    return (user.customRole?.permissions || []).includes(EVAL_DOC_CONTROL_PERMISSION);
};

// A test's own four values, as stored on the test.
export const evaluationTestDocControl = (test) => ({
    docNo: test?.docNo ?? null,
    revNo: test?.revNo ?? null,
    issueDate: test?.issueDate ?? null,
    revDate: test?.revDate ?? null,
});
