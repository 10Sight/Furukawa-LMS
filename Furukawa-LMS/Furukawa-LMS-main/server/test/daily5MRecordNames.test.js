// Run: node --test --experimental-test-module-mocks test/daily5MRecordNames.test.js
import { test, mock } from "node:test";
import assert from "node:assert/strict";

// Stub the DB-backed modules the model imports, so importing it never opens a connection.
const queries = [];
let firstVersion = null; // what "SELECT TOP 1 submittedBy, submitterName, ..." returns
mock.module("../db/mssqlHelper.js", {
    namedExports: {
        executeQuery: async (sql, params = []) => {
            queries.push({ sql, params });
            if (sql.includes("SELECT TOP 1 submittedBy, submitterName")) return [firstVersion ? [firstVersion] : []];
            if (sql.includes("INSERT INTO daily_5m_records")) return [[{ id: 101 }]];
            if (sql.includes("FROM daily_5m_records r") && sql.includes("WHERE r.id = ?")) return [[{ id: params[0], recordData: "{}" }]];
            return [[]];
        },
    },
});
mock.module("../db/migrationHelper.js", { defaultExport: {} });
mock.module("../logger/winston.logger.js", { defaultExport: { info() {}, warn() {}, error() {} } });
mock.module("../services/revisionRecord.service.js", { defaultExport: { getLatestForSheet: async () => null } });

const { default: Daily5MRecord, formerUserName } = await import("../models/daily5MRecord.model.js");

const insertParams = () => {
    const insert = queries.find(q => q.sql.includes("INSERT INTO daily_5m_records"));
    // The last three values are submitterName, savedBy, savedByName
    return insert.params.slice(-3);
};
const save = async (payload) => {
    queries.length = 0;
    await Daily5MRecord.upsert({
        departmentId: "1", sectionId: "2", date: "2026-12-11", shift: "A", line: "L1", formType: "standard",
        recordData: { rec_0_Line: "L1" }, adminRemarks: null, ...payload,
    });
    return insertParams();
};

test("a new sheet stores its creator's name", async () => {
    firstVersion = null;
    assert.deepEqual(await save({ submittedBy: 7, submitterName: "Ravi Kumar", savedBy: 7, savedByName: "Ravi Kumar" }),
        ["Ravi Kumar", "7", "Ravi Kumar"]);
});

test("a later version keeps the original submitter's name and records who saved it", async () => {
    firstVersion = { submittedBy: "7", submitterName: "Ravi Kumar" };
    assert.deepEqual(await save({ sessionId: 55, submittedBy: 9, submitterName: "QA Admin", savedBy: 9, savedByName: "QA Admin" }),
        ["Ravi Kumar", "9", "QA Admin"]);
});

test("an old session without a stored name is not given the current saver's name", async () => {
    firstVersion = { submittedBy: "7", submitterName: null };
    assert.deepEqual(await save({ sessionId: 55, submittedBy: 9, submitterName: "QA Admin", savedBy: 9, savedByName: "QA Admin" }),
        [null, "9", "QA Admin"]);
    // ...but the original submitter saving it again stores their own name
    assert.deepEqual(await save({ sessionId: 55, submittedBy: 7, submitterName: "Ravi Kumar", savedBy: 7, savedByName: "Ravi Kumar" }),
        ["Ravi Kumar", "7", "Ravi Kumar"]);
});

test("reads use the stored name first and never say Unknown", () => {
    const named = new Daily5MRecord({ id: 1, submittedBy: "7", submittedByName: "Ravi Kumar", recordData: "{}" });
    assert.equal(named.submittedByName, "Ravi Kumar");
    const gone = new Daily5MRecord({ id: 2, submittedBy: "42", submittedByName: null, recordData: "{}" });
    assert.equal(gone.submittedByName, "Former user #42");
    assert.equal(formerUserName(null), "—");
    const approved = new Daily5MRecord({ id: 3, submittedBy: "7", approvedBy: 12, approvedByName: null, recordData: "{}" });
    assert.equal(approved.approvedByName, "Former user #12");
});

test("every read selects the stored name before the live user join", async () => {
    queries.length = 0;
    await Daily5MRecord.findById(5);
    const read = queries.find(q => q.sql.includes("WHERE r.id = ?"));
    assert.match(read.sql, /COALESCE\(NULLIF\(r\.submitterName, ''\), u\.fullName\) as submittedByName/);
    assert.match(read.sql, /COALESCE\(NULLIF\(r\.approverName, ''\), au\.fullName\) as approvedByName/);
});

test("the status change stores the approver's name", async () => {
    queries.length = 0;
    await Daily5MRecord.updateStatus(5, "APPROVED", 12, "Meena QA");
    const update = queries.find(q => q.sql.includes("approverName = ?"));
    assert.deepEqual(update.params, ["APPROVED", 12, "Meena QA", 5]);
});
