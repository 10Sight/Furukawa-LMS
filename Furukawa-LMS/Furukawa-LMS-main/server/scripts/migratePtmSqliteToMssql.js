import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { poolPromise } from "../db/connectDB.js";
import { executeQuery } from "../db/mssqlHelper.js";
import PTMModel from "../models/ptm/ptm.model.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PTM_DB_DIR = path.resolve(__dirname, "..", "db", "ptm");

const SQLITE_SOURCES = [
  path.join(PTM_DB_DIR, "data", "ptm_runtime.db"),
  path.join(PTM_DB_DIR, "ptm_runtime.local-backup.db"),
  path.join(PTM_DB_DIR, "data", "ptm_dashboard.db"),
];

const parseSqliteDate = (value) => {
  if (!value) return null;
  const d = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
};

const tableExistsInSqlite = (sqliteDb, tableName) => {
  const row = sqliteDb
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
    .get(tableName);
  return Boolean(row);
};

async function migrateFromSqliteFile(filePath, totals) {
  if (!fs.existsSync(filePath)) {
    console.log(`- Skipping missing file: ${filePath}`);
    return;
  }

  console.log(`\nReading SQLite source: ${filePath}`);
  const sqliteDb = new DatabaseSync(filePath, { readOnly: true });

  try {
    // 1. ptm_users (from SQLite `users`)
    if (tableExistsInSqlite(sqliteDb, "users")) {
      const rows = sqliteDb.prepare("SELECT * FROM users").all();
      for (const u of rows) {
        const [existing] = await executeQuery(
          "SELECT id FROM dbo.ptm_users WHERE LOWER(username) = LOWER(?)",
          [u.username]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_users (username, password, employee_id, department, name, role, created_at)
             VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, GETDATE()))`,
            [
              u.username,
              u.password ?? "",
              u.employee_id ?? "",
              u.department ?? "",
              u.name ?? u.username,
              u.role || "employee",
              parseSqliteDate(u.created_at),
            ]
          );
          totals.ptm_users += 1;
        }
      }
    }

    // 2. ptm_items
    if (tableExistsInSqlite(sqliteDb, "ptm_items")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_items").all();
      for (const item of rows) {
        const [existing] = await executeQuery("SELECT id FROM dbo.ptm_items WHERE id = ?", [item.id]);
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_items (
               id, topic, description, plant, scope, department, date, time,
               owner_name, owner_code, avatar_bg, initials, is_blank_ptm, is_self,
               created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, GETDATE()), COALESCE(?, GETDATE()))`,
            [
              item.id,
              item.topic,
              item.description ?? "",
              item.plant || "Bawal",
              item.scope || "Company",
              item.department ?? "",
              item.date ?? "",
              item.time ?? "",
              item.owner_name ?? "",
              item.owner_code ?? "",
              item.avatar_bg ?? "bg-blue-100 text-blue-700",
              item.initials ?? "NA",
              item.is_blank_ptm ? 1 : 0,
              item.is_self ? 1 : 0,
              parseSqliteDate(item.created_at),
              parseSqliteDate(item.updated_at),
            ]
          );
          totals.ptm_items += 1;
        }
      }
    }

    // 3. ptm_sheets
    if (tableExistsInSqlite(sqliteDb, "ptm_sheets")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_sheets").all();
      for (const sh of rows) {
        const [existing] = await executeQuery(
          "SELECT sheet_key FROM dbo.ptm_sheets WHERE sheet_key = ?",
          [sh.sheet_key]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_sheets (sheet_key, header_info, rows_data, updated_at)
             VALUES (?, ?, ?, COALESCE(?, GETDATE()))`,
            [sh.sheet_key, sh.header_info ?? null, sh.rows_data ?? null, parseSqliteDate(sh.updated_at)]
          );
          totals.ptm_sheets += 1;
        }
      }
    }

    // 4. ptm_sheet_revisions
    if (tableExistsInSqlite(sqliteDb, "ptm_sheet_revisions")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_sheet_revisions ORDER BY id ASC").all();
      for (const rev of rows) {
        const createdAt = parseSqliteDate(rev.created_at);
        const [existing] = await executeQuery(
          `SELECT TOP 1 id FROM dbo.ptm_sheet_revisions
           WHERE sheet_key = ? AND row_count = ? AND saved_by = ? AND reason = ?`,
          [rev.sheet_key, Number(rev.row_count || 0), String(rev.saved_by || ""), String(rev.reason || "save")]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_sheet_revisions (sheet_key, header_info, rows_data, row_count, saved_by, reason, created_at)
             VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, GETDATE()))`,
            [
              rev.sheet_key,
              rev.header_info ?? null,
              rev.rows_data ?? null,
              Number(rev.row_count || 0),
              String(rev.saved_by || ""),
              String(rev.reason || "save"),
              createdAt,
            ]
          );
          totals.ptm_sheet_revisions += 1;
        }
      }
    }

    // 5. ptm_phases
    if (tableExistsInSqlite(sqliteDb, "ptm_phases")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_phases ORDER BY sort_order ASC").all();
      for (const p of rows) {
        const [existing] = await executeQuery(
          "SELECT [key] FROM dbo.ptm_phases WHERE [key] = ?",
          [p.key]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_phases ([key], page_name, phase_no, label, sort_order, created_by, created_date, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, GETDATE()), COALESCE(?, GETDATE()))`,
            [
              p.key,
              p.page_name,
              p.phase_no,
              p.label,
              Number(p.sort_order || 0),
              p.created_by ?? "",
              p.created_date ?? "",
              parseSqliteDate(p.created_at),
              parseSqliteDate(p.updated_at),
            ]
          );
          totals.ptm_phases += 1;
        }
      }
    }

    // 6. ptm_templates
    if (tableExistsInSqlite(sqliteDb, "ptm_templates")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_templates").all();
      for (const t of rows) {
        const [existing] = await executeQuery("SELECT id FROM dbo.ptm_templates WHERE id = ?", [t.id]);
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_templates (id, phase_key, phase_label, template_name, template_date, rows_data, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, GETDATE()), COALESCE(?, GETDATE()))`,
            [
              t.id,
              t.phase_key,
              t.phase_label,
              t.template_name,
              t.template_date,
              t.rows_data ?? "[]",
              t.created_by ?? "",
              parseSqliteDate(t.created_at),
              parseSqliteDate(t.updated_at),
            ]
          );
          totals.ptm_templates += 1;
        }
      }
    }

    // 7. ptm_template_history
    if (tableExistsInSqlite(sqliteDb, "ptm_template_history")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_template_history ORDER BY id ASC").all();
      for (const h of rows) {
        const [existing] = await executeQuery(
          `SELECT TOP 1 id FROM dbo.ptm_template_history
           WHERE action_type = ? AND entity_type = ? AND entity_name = ? AND details = ? AND performed_by = ?`,
          [h.action_type, h.entity_type, h.entity_name ?? "", h.details ?? "", h.performed_by || "Admin"]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_template_history (action_type, entity_type, entity_name, details, performed_by, created_at)
             VALUES (?, ?, ?, ?, ?, COALESCE(?, GETDATE()))`,
            [
              h.action_type,
              h.entity_type,
              h.entity_name ?? "",
              h.details ?? "",
              h.performed_by || "Admin",
              parseSqliteDate(h.created_at),
            ]
          );
          totals.ptm_template_history += 1;
        }
      }
    }

    // 8. ptm_default_mail_recipients
    if (tableExistsInSqlite(sqliteDb, "ptm_default_mail_recipients")) {
      const rows = sqliteDb.prepare("SELECT * FROM ptm_default_mail_recipients").all();
      for (const m of rows) {
        const [existing] = await executeQuery(
          "SELECT user_id FROM dbo.ptm_default_mail_recipients WHERE user_id = ?",
          [m.user_id]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.ptm_default_mail_recipients (user_id, email_addresses, updated_at)
             VALUES (?, ?, COALESCE(?, GETDATE()))`,
            [m.user_id, m.email_addresses, parseSqliteDate(m.updated_at)]
          );
          totals.ptm_default_mail_recipients += 1;
        }
      }
    }

    // 9. apqp_suggestions
    if (tableExistsInSqlite(sqliteDb, "apqp_suggestions")) {
      const rows = sqliteDb.prepare("SELECT * FROM apqp_suggestions ORDER BY id ASC").all();
      for (const a of rows) {
        const [existing] = await executeQuery(
          "SELECT id FROM dbo.apqp_suggestions WHERE value = ?",
          [a.value]
        );
        if (!existing || existing.length === 0) {
          await executeQuery(
            `INSERT INTO dbo.apqp_suggestions (value, created_at)
             VALUES (?, COALESCE(?, GETDATE()))`,
            [a.value, parseSqliteDate(a.created_at)]
          );
          totals.apqp_suggestions += 1;
        }
      }
    }
  } finally {
    sqliteDb.close();
  }
}

async function run() {
  const pool = await poolPromise;
  if (!pool) {
    console.error("ERROR: Could not connect to MSSQL. Ensure SQL Server is running and .env DB_* settings are valid.");
    process.exit(1);
  }

  const ready = await PTMModel.init();
  if (!ready) {
    console.error("ERROR: Failed to initialize PTM MSSQL tables.");
    process.exit(1);
  }

  const totals = {
    ptm_users: 0,
    ptm_items: 0,
    ptm_sheets: 0,
    ptm_sheet_revisions: 0,
    ptm_phases: 0,
    ptm_templates: 0,
    ptm_template_history: 0,
    ptm_default_mail_recipients: 0,
    apqp_suggestions: 0,
  };

  for (const src of SQLITE_SOURCES) {
    await migrateFromSqliteFile(src, totals);
  }

  console.log("\n=== Migration Inserted Counts ===");
  console.table(totals);

  console.log("\n=== Current MSSQL PTM Row Counts ===");
  const tables = Object.keys(totals);
  for (const t of tables) {
    const [rows] = await executeQuery(`SELECT COUNT(*) AS count FROM dbo.${t}`);
    console.log(`  dbo.${t}: ${rows?.[0]?.count ?? 0}`);
  }

  await pool.close();
  console.log("\nPTM SQLite -> MSSQL migration completed successfully.");
  process.exit(0);
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
