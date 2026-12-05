// Dependency-free constants for DOJO evaluation test document control, importable from
// models without pulling in controllers/middleware (see evaluationTestDocControl.util.js).

export const EVALUATION_TEST_SHEET_KEY = "evaluation-test-attempt";

// What every DOJO evaluation sheet printed before the Revision Table had a value. Used when
// the Revision Table has no value for a field (same rule as the frontend's useRevisionInfo).
export const LEGACY_EVAL_DOC_CONTROL = Object.freeze({
    docNo: "ST-S16-01 FORMAT 4 -E",
    revNo: "01",
    issueDate: "17.01.2024",
    revDate: "28.02.2025",
});

export const DOC_CONTROL_FIELDS = ["docNo", "revNo", "issueDate", "revDate"];

// Attempt snapshot column for each field. Named snapshot* (like snapshotContentStructure) so
// `SELECT a.*, t.*`-style joins never collide with the test's own docNo/revNo/... columns.
export const SNAPSHOT_COLUMN = Object.freeze({
    docNo: "snapshotDocNo",
    revNo: "snapshotRevNo",
    issueDate: "snapshotIssueDate",
    revDate: "snapshotRevDate",
});
