import fs from "fs";
import { executeQuery } from "../db/mssqlHelper.js";

// One-time restore of the submitter / approver names on Daily 5M sheets whose user was permanently
// deleted before names were stored with each sheet (they show "Former user #id"). Only empty names
// are filled, so it is safe to re-run. The server's startup backfill already covers users that
// still exist; this script is for the deleted ones.
//
// Where names come from, best first:
//   1. --names <file.csv>: "id,fullName" rows exported from a database backup taken before the
//      deletions, e.g. on the backup server:
//        SELECT id, fullName FROM users ORDER BY id;   (save the result as CSV with a header row)
//   2. the audit log of permanent student deletions (it stored the name);
//   3. Dimension Check lock stamps on any Daily 5M sheet (user id + name of whoever saved);
//   4. for the submitter only: the sheet's row 1 Process Owner, which a new sheet fills with
//      its creator's name.
// Point the server's DB env config at the target database before running it.
//
// Usage (from server/):
//   node scripts/backfill5MNames.js --dry-run
//   node scripts/backfill5MNames.js --names ./users-backup.csv

const argValue = (name) => {
    const i = process.argv.indexOf(name);
    return i >= 0 ? process.argv[i + 1] : undefined;
};
const dryRun = process.argv.includes("--dry-run");
const namesFile = argValue("--names");

const clean = (value) => (value === undefined || value === null ? "" : String(value).trim());
const parseJson = (value) => {
    if (!value) return {};
    if (typeof value === "object") return value;
    try { return JSON.parse(value); } catch { return {}; }
};

// Minimal CSV line parser (quoted fields, "" escapes)
const parseCsvLine = (line) => {
    const out = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quoted) {
            if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
            else if (ch === '"') quoted = false;
            else cur += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ",") { out.push(cur); cur = ""; }
        else cur += ch;
    }
    out.push(cur);
    return out.map(v => v.trim());
};

const readNamesFile = (file) => {
    const names = new Map();
    const lines = fs.readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim());
    const header = parseCsvLine(lines[0]).map(h => h.toLowerCase());
    const idCol = header.indexOf("id");
    const nameCol = header.findIndex(h => h === "fullname" || h === "full_name" || h === "name");
    if (idCol < 0 || nameCol < 0) throw new Error(`${file}: needs a header row with "id" and "fullName" columns`);
    for (const line of lines.slice(1)) {
        const cols = parseCsvLine(line);
        const id = clean(cols[idCol]);
        const name = clean(cols[nameCol]);
        if (id && name) names.set(id, name);
    }
    return names;
};

// id -> name from sources 2 and 3; earlier entries win
const collectKnownNames = async (names) => {
    const add = (id, name, source) => {
        const key = clean(id);
        const value = clean(name);
        if (!key || !value || names.has(key)) return;
        names.set(key, value);
        sources[source] = (sources[source] || 0) + 1;
    };
    const sources = {};

    const [audits] = await executeQuery(
        `SELECT details FROM audits WHERE action = 'DELETE_STUDENT_PERMANENT'`
    );
    for (const row of audits || []) {
        const d = parseJson(row.details);
        add(d.studentId, d.fullName, "audit log");
    }

    const [records] = await executeQuery(`SELECT recordData FROM daily_5m_records`);
    for (const row of records || []) {
        const data = parseJson(row.recordData);
        for (const [key, value] of Object.entries(data)) {
            const m = /^rec_\d+_(DimCheck\d?Locked)ById$/.exec(key);
            if (!m) continue;
            const prefix = key.slice(0, key.length - "ById".length);
            add(value, data[`${prefix}By`], "lock stamps");
        }
    }
    return sources;
};

(async () => {
    try {
        const names = new Map();
        if (namesFile) {
            for (const [id, name] of readNamesFile(namesFile)) names.set(id, name);
            console.log(`Read ${names.size} names from ${namesFile}.`);
        }
        const sources = await collectKnownNames(names);
        console.log(`Known names: ${names.size} (${Object.entries(sources).map(([k, v]) => `${v} from ${k}`).join(", ") || "none besides the file"}).`);

        // Submitters: per session, from its first version
        const [sessions] = await executeQuery(`
            WITH firsts AS (
                SELECT sessionId, submittedBy, formType, recordData,
                       ROW_NUMBER() OVER (PARTITION BY sessionId ORDER BY createdAt ASC, id ASC) AS rn
                FROM daily_5m_records
                WHERE sessionId IN (SELECT DISTINCT sessionId FROM daily_5m_records WHERE submitterName IS NULL OR submitterName = '')
            )
            SELECT sessionId, submittedBy, formType, recordData FROM firsts WHERE rn = 1
        `);
        let fromNames = 0, fromOwner = 0, unresolved = 0;
        for (const s of sessions || []) {
            let name = names.get(clean(s.submittedBy));
            if (name) fromNames++;
            else {
                const data = parseJson(s.recordData);
                name = clean(data[s.formType === "crimping" ? "rec_0_Process_Owner" : "rec_0_Owner_Sign"]);
                if (name) fromOwner++;
            }
            if (!name) { unresolved++; continue; }
            if (!dryRun) {
                await executeQuery(
                    `UPDATE daily_5m_records SET submitterName = ? WHERE sessionId = ? AND (submitterName IS NULL OR submitterName = '')`,
                    [name, s.sessionId]
                );
            }
        }
        console.log(`Sheets missing the submitter name: ${(sessions || []).length}. Filled ${fromNames} from known names, ${fromOwner} from the row 1 Process Owner; ${unresolved} stay "Former user #id".`);

        // Approvers
        const [approvers] = await executeQuery(`
            SELECT DISTINCT approvedBy FROM daily_5m_records
            WHERE approvedBy IS NOT NULL AND (approverName IS NULL OR approverName = '')
        `);
        let approversFilled = 0;
        for (const a of approvers || []) {
            const name = names.get(clean(a.approvedBy));
            if (!name) continue;
            approversFilled++;
            if (!dryRun) {
                await executeQuery(
                    `UPDATE daily_5m_records SET approverName = ? WHERE approvedBy = ? AND (approverName IS NULL OR approverName = '')`,
                    [name, a.approvedBy]
                );
            }
        }
        console.log(`Approvers missing a name: ${(approvers || []).length}; filled ${approversFilled}.`);
        console.log(dryRun ? "Dry run: nothing was written." : "Done.");
        process.exit(0);
    } catch (error) {
        console.error("Backfill failed:", error);
        process.exit(1);
    }
})();
