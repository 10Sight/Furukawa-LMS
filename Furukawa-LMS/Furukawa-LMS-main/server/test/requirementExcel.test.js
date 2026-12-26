// Run: node --test --experimental-test-module-mocks test/requirementExcel.test.js
import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

let table = [];
let nextId = 1;
let mails = [];
const sections = [
    { id: 1, name: "Alpha", uniCode: "001", category: "Assembly" },
    { id: 2, name: "Beta", uniCode: "B2", category: "Cutting" },
];

// Answers only the queries these two endpoints send.
const runQuery = (sql, inputs) => {
    const p = Object.keys(inputs).sort((a, b) => a.slice(1) - b.slice(1)).map((k) => inputs[k]);
    const inPairs = (r) => p.some((v, i) => i % 2 === 0 && v === r.year && p[i + 1] === r.sectionCode);

    if (/^\s*DELETE FROM requirements/.test(sql)) {
        table = table.filter((r) => !inPairs(r));
        return [];
    }
    if (/INSERT INTO requirements\b/.test(sql)) {
        const cols = sql.match(/\(([^)]*)\)/)[1].split(",").map((c) => c.trim());
        const added = [];
        for (let i = 0; i < p.length; i += cols.length) {
            added.push({ id: nextId++, ...Object.fromEntries(cols.map((c, j) => [c, p[i + j]])) });
        }
        table.push(...added);
        return added;
    }
    if (/SELECT \* FROM requirements WHERE \(year/.test(sql)) return table.filter(inPairs).map((r) => ({ ...r }));
    if (/picked ON/.test(sql)) {
        const month = sql.includes("r.monthName LIKE") ? p[0].replace(/%/g, "") : null;
        const scoped = sql.includes("LTRIM(RTRIM(r.sectionCode)) IN") ? p : null;
        const hit = new Set(
            table
                .filter((r) => (!month || r.monthName === month) && (!scoped || scoped.includes(r.sectionCode)))
                .map((r) => `${r.sectionCode}|${r.year}`)
        );
        return table.filter((r) => hit.has(`${r.sectionCode}|${r.year}`)).sort((a, b) => b.id - a.id);
    }
    if (/OUTER APPLY/.test(sql)) {
        return sections.map((s) => ({ sectionCode: s.uniCode, sectionName: s.name, lineDescription: "", category: s.category }));
    }
    if (/COUNT\(r\.id\)/.test(sql)) return [{ total: 0 }];
    if (/FROM users/.test(sql)) return [{ sectionId: 1, sections: "[1]" }];
    if (/FROM sections WITH/.test(sql)) {
        return sections.filter((s) => p.includes(s.id)).map((s) => ({ sectionId: s.id, sectionName: s.name, sectionCode: s.uniCode, sectionCategory: s.category }));
    }
    if (/uniCode FROM \[sections\]/.test(sql)) return sections;
    if (/FROM section_heads/.test(sql)) return [{ email: `head${p[0]}@example.com`, name: "Head", CCMail: "" }];
    return [];
};

const makeRequest = () => {
    const inputs = {};
    return {
        input: (k, v) => { inputs[k] = v; },
        query: async (sql) => {
            const recordset = runQuery(sql, inputs);
            return { recordset, rowsAffected: [recordset.length] };
        },
    };
};

mock.module("mssql", {
    defaultExport: {
        Transaction: class { async begin() { } async commit() { } async rollback() { } request() { return makeRequest(); } },
    },
});
mock.module("../db/connectDB.js", { namedExports: { poolPromise: Promise.resolve({ request: makeRequest }) } });
for (const m of ["audit", "requirementLogs", "requirementToken"]) {
    mock.module(`../models/${m}.model.js`, { defaultExport: { create: async () => ({}) } });
}
mock.module("../utils/mail.util.js", { defaultExport: async (to) => { mails.push(to); } });
mock.module("../middlewares/roleAuth.middleware.js", { namedExports: { hasPermission: () => false } });

const { addRequirements, exportRequirements } = await import("../controllers/requirement.controller.js");

const ADMIN = { id: 9, role: "SUPERADMIN" };

const call = (handler, req) =>
    new Promise((resolve, reject) => {
        const res = {
            code: 200,
            setHeader() { },
            status(c) { this.code = c; return this; },
            json(body) { resolve({ code: this.code, body }); return this; },
            send(body) { resolve({ code: this.code, body }); return this; },
        };
        Promise.resolve(handler({ user: ADMIN, query: {}, protocol: "http", get: () => "x", ...req }, res, reject)).catch(reject);
    });

const download = async (query = {}, user = ADMIN) => {
    const { body } = await call(exportRequirements, { query, user });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(body);
    return wb;
};
const upload = async (wb) => (await call(addRequirements, { file: { buffer: await wb.xlsx.writeBuffer() } })).body.data;

const seed = (code, year, base, extra = {}) =>
    MONTHS.forEach((monthName, i) => table.push({
        id: nextId++, sectionCode: code, sectionName: code, lineDescription: "=desc", category: "Assembly",
        monthName, monthNumber: i + 1, year, salesPlan: base + i, prodPlan: 3, prodPlanFN01: 1, prodPlanFN02: 2,
        approvalStatus: "approved", is_active: 1, ...extra,
    }));
const rowsOf = (code, year) => structuredClone(table.filter((r) => r.sectionCode === code && r.year === year));
const findRow = (ws, code, year) => {
    for (let n = 4; n <= ws.rowCount; n++) {
        if (ws.getCell(n, 2).value === code && ws.getCell(n, 6).value === year) return ws.getRow(n);
    }
    return null;
};

beforeEach(() => {
    table = [];
    mails = [];
    seed("001", 2025, 100);
    seed("001", 2026, 200);
    seed("B2", 2025, 300);
    seed("B2", 2026, 400);
});

test("uploading an unedited export changes nothing and sends no mail", async () => {
    const before = structuredClone(table);
    const result = await upload(await download());
    assert.deepEqual(table, before);
    assert.equal(result.insertedRows, 0);
    assert.equal(result.unchangedCount, 4);
    assert.deepEqual(mails, []);
});

test("a month-filtered export keeps the other months, and only the edited section changes", async () => {
    const wb = await download({ search: "April" });
    const others = [rowsOf("001", 2025), rowsOf("B2", 2025), rowsOf("B2", 2026)];
    findRow(wb.worksheets[0], "001", 2026).getCell(7).value = 999; // January sales

    await upload(wb);

    const saved = rowsOf("001", 2026);
    assert.deepEqual(saved.map((r) => r.salesPlan), [999, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211]);
    assert.ok(saved.every((r) => r.approvalStatus === "pending" && r.prodPlan === 3));
    assert.ok(saved.every((r) => r.lineDescription === "=desc"));
    assert.deepEqual([rowsOf("001", 2025), rowsOf("B2", 2025), rowsOf("B2", 2026)], others);
    assert.deepEqual(mails, ["head001@example.com"]);
});

test("a partly filled template leaves the unfilled sections alone", async () => {
    const wb = await download({ mode: "template", year: "2026" });
    const before = rowsOf("B2", 2026);
    findRow(wb.worksheets[0], "001", 2026).getCell(7).value = 5;

    const result = await upload(wb);

    assert.equal(result.blankRowCount, 1);
    assert.deepEqual(rowsOf("B2", 2026), before);
    assert.equal(rowsOf("001", 2026)[0].salesPlan, 5);
});

test("a mixed-year file does not touch the other year of each section", async () => {
    const wb = await download({ mode: "template", year: "2025" });
    const ws = wb.worksheets[0];
    findRow(ws, "001", 2025).getCell(7).value = 1;
    const beta = findRow(ws, "B2", 2025);
    beta.getCell(6).value = 2026;
    beta.getCell(7).value = 2;
    const untouched = [rowsOf("001", 2026), rowsOf("B2", 2025)];

    await upload(wb);

    assert.deepEqual([rowsOf("001", 2026), rowsOf("B2", 2025)], untouched);
    assert.equal(rowsOf("001", 2025)[0].salesPlan, 1);
    assert.equal(rowsOf("B2", 2026)[0].salesPlan, 2);
});

test("typed zeros are saved as zero", async () => {
    const wb = await download();
    const row = findRow(wb.worksheets[0], "B2", 2026);
    for (let c = 7; c <= 42; c++) row.getCell(c).value = 0;
    await upload(wb);
    assert.ok(rowsOf("B2", 2026).every((r) => r.salesPlan === 0 && r.prodPlan === 0));
    assert.equal(rowsOf("B2", 2026).length, 12);
});

test("an unedited rejected section is resubmitted for approval", async () => {
    table.filter((r) => r.sectionCode === "B2" && r.year === 2026).forEach((r) => { r.approvalStatus = "rejected"; });
    const result = await upload(await download());
    assert.equal(result.unchangedCount, 3);
    assert.ok(rowsOf("B2", 2026).every((r) => r.approvalStatus === "pending"));
});

test("a stored total with no FN01/FN02 split survives the round trip", async () => {
    table = [];
    seed("001", 2026, 10, { prodPlan: 50, prodPlanFN01: null, prodPlanFN02: null });
    const wb = await download();
    findRow(wb.worksheets[0], "001", 2026).getCell(7).value = 11;
    await upload(wb);
    assert.ok(rowsOf("001", 2026).every((r) => r.prodPlan === 50));
});

test("unknown section codes are listed on export and reported on upload", async () => {
    seed("OLD", 2026, 1);
    const wb = await download();
    assert.ok(wb.worksheets[1].getColumn(1).values.includes("OLD"));
    const result = await upload(wb);
    assert.deepEqual(result.skippedSectionCodes, ["OLD"]);
});

test("a section head only gets the assigned section", async () => {
    const ws = (await download({}, { id: 5, role: "CUSTOM" })).worksheets[0];
    assert.ok(findRow(ws, "001", 2026));
    assert.equal(findRow(ws, "B2", 2026), null);
});

test("an empty result is a 404, not a broken file", async () => {
    table = [];
    await assert.rejects(call(exportRequirements, {}), (e) => e.statuscode === 404);
});
