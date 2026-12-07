// Run: node --test --experimental-test-module-mocks test/evaluationTestDocControl.test.js
import { test, mock } from "node:test";
import assert from "node:assert/strict";

const PERMISSION = "dojo_evaluation_test:doc_control";

// Stub the DB-backed modules the util imports, so importing it never opens a connection.
const lookups = [];
let nextRecord = null;
mock.module("../models/revisionRecord.model.js", {
    defaultExport: {
        findLatestForScope: async (sheetKey, departmentId, sectionId) => {
            lookups.push({ sheetKey, departmentId, sectionId });
            return nextRecord;
        },
    },
});
mock.module("../controllers/rolesPermissions.controller.js", {
    namedExports: {
        SYSTEM_PERMISSIONS: {
            DOJO_EVALUATION_TEST_DOC_CONTROL: PERMISSION,
            TEST_PAPER_DOC_CONTROL: "test_paper:doc_control",
        },
    },
});
mock.module("../middlewares/roleAuth.middleware.js", {
    namedExports: {
        hasPermission: (user, permission) => {
            if (!user?.role) return false;
            if (user.role === "SUPERADMIN" || user.role === "ADMIN") return true;
            return (user.customRole?.permissions || []).includes(permission);
        },
    },
});

const {
    normalizeDocField,
    pickEvaluationDocControl,
    resolveEvaluationTestDocControl,
    toAttemptSnapshot,
    resolveAttemptDocControl,
    LEGACY_EVAL_DOC_CONTROL,
    EVALUATION_TEST_SHEET_KEY,
} = await import("../utils/evaluationTestDocControl.util.js");

const reset = (record = null) => { lookups.length = 0; nextRecord = record; };

test("normalizeDocField: undefined passes through, blanks become null, strings are trimmed and capped", () => {
    assert.equal(normalizeDocField(undefined), undefined);
    assert.equal(normalizeDocField(null), null);
    assert.equal(normalizeDocField(""), null);
    assert.equal(normalizeDocField("   "), null);
    assert.equal(normalizeDocField("  A-1 "), "A-1");
    assert.equal(normalizeDocField("x".repeat(300)).length, 255);
});

test("pickEvaluationDocControl ignores users without the permission", () => {
    const body = { hasOwnDocControl: true, docNo: "D-1" };
    assert.deepEqual(pickEvaluationDocControl({ role: "STUDENT" }, body), {});
    assert.deepEqual(pickEvaluationDocControl({ role: "INSTRUCTOR" }, body), {});
    assert.deepEqual(
        pickEvaluationDocControl({ role: "CUSTOM", customRole: { permissions: ["dojo_evaluation_test:create"] } }, body),
        {}
    );
    assert.deepEqual(pickEvaluationDocControl(null, body), {});
});

test("pickEvaluationDocControl honours holders and keeps omitted fields out", () => {
    const holder = { role: "CUSTOM", customRole: { permissions: [PERMISSION] } };
    assert.deepEqual(
        pickEvaluationDocControl(holder, { hasOwnDocControl: true, docNo: " D-1 ", revNo: "", issueDate: "01.01.2025" }),
        { hasOwnDocControl: 1, docNo: "D-1", revNo: null, issueDate: "01.01.2025" }
    );
    // Turning per-test mode off sends only the flag: the stored values must not be cleared.
    assert.deepEqual(pickEvaluationDocControl({ role: "ADMIN" }, { hasOwnDocControl: false }), { hasOwnDocControl: 0 });
    assert.deepEqual(pickEvaluationDocControl({ role: "SUPERADMIN" }, { hasOwnDocControl: "true" }), { hasOwnDocControl: 1 });
});

test("resolveEvaluationTestDocControl returns the test's own values (blanks as null) without a lookup", async () => {
    reset({ docNo: "RT" });
    const out = await resolveEvaluationTestDocControl(
        { hasOwnDocControl: true, docNo: "OWN", revNo: "02", issueDate: null, revDate: "" },
        { departmentId: 5 }
    );
    assert.deepEqual(out, { docNo: "OWN", revNo: "02", issueDate: null, revDate: null });
    assert.equal(lookups.length, 0);
});

test("resolveEvaluationTestDocControl uses the Revision Table with a field-wise legacy fallback", async () => {
    reset({ docNo: "DEPT-DOC", revNo: "", issueDate: null, revDate: "01.02.2026" });
    const out = await resolveEvaluationTestDocControl({ hasOwnDocControl: false, departmentId: 9 }, { departmentId: 3, sectionId: 7 });
    assert.deepEqual(out, {
        docNo: "DEPT-DOC",
        revNo: LEGACY_EVAL_DOC_CONTROL.revNo,
        issueDate: LEGACY_EVAL_DOC_CONTROL.issueDate,
        revDate: "01.02.2026",
    });
    assert.deepEqual(lookups, [{ sheetKey: EVALUATION_TEST_SHEET_KEY, departmentId: 3, sectionId: 7 }]);
});

test("resolveEvaluationTestDocControl falls back to the test's department for an unregistered trainee", async () => {
    reset(null);
    const out = await resolveEvaluationTestDocControl({ hasOwnDocControl: false, departmentId: 9 }, { departmentId: null, sectionId: null });
    assert.deepEqual(out, { ...LEGACY_EVAL_DOC_CONTROL });
    assert.deepEqual(lookups, [{ sheetKey: EVALUATION_TEST_SHEET_KEY, departmentId: 9, sectionId: null }]);
});

test("toAttemptSnapshot stores blanks as the empty-string sentinel", () => {
    assert.deepEqual(toAttemptSnapshot({ docNo: "D", revNo: null, issueDate: undefined, revDate: "R" }), {
        snapshotDocNo: "D",
        snapshotRevNo: "",
        snapshotIssueDate: "",
        snapshotRevDate: "R",
    });
});

test("resolveAttemptDocControl reads the snapshot and never falls back for a deliberately blank field", async () => {
    reset({ docNo: "LIVE", revNo: "LIVE", issueDate: "LIVE", revDate: "LIVE" });
    const out = await resolveAttemptDocControl(
        { snapshotDocNo: "D", snapshotRevNo: "", snapshotIssueDate: "", snapshotRevDate: "R", studentDeptId: 1 },
        { hasOwnDocControl: false }
    );
    assert.deepEqual(out, { docNo: "D", revNo: null, issueDate: null, revDate: "R" });
    assert.equal(lookups.length, 0);
});

test("resolveAttemptDocControl resolves live for an attempt with no snapshot", async () => {
    reset({ docNo: "LIVE", revNo: "03", issueDate: "x", revDate: "y" });
    const out = await resolveAttemptDocControl(
        { snapshotDocNo: null, snapshotRevNo: null, snapshotIssueDate: null, snapshotRevDate: null, studentDeptId: 4, studentSectionId: 8 },
        { hasOwnDocControl: false, departmentId: 9 },
        { departmentId: 5, sectionId: 6 }
    );
    assert.deepEqual(out, { docNo: "LIVE", revNo: "03", issueDate: "x", revDate: "y" });
    assert.deepEqual(lookups, [{ sheetKey: EVALUATION_TEST_SHEET_KEY, departmentId: 5, sectionId: 6 }]);
});
