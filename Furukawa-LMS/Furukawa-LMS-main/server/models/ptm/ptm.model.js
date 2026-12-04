import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import { isDbConnected } from "../../db/pdca/pdcaDb.js";
import sqliteDb from "../../db/ptm/database.js";
import logger from "../../logger/winston.logger.js";

const PTM_MSSQL_TABLES = [
  {
    name: "ptm_items",
    ddl: `
      CREATE TABLE dbo.ptm_items (
        id NVARCHAR(100) PRIMARY KEY,
        topic NVARCHAR(500) NOT NULL,
        description NVARCHAR(MAX),
        plant NVARCHAR(100) NOT NULL,
        scope NVARCHAR(100) DEFAULT 'Company',
        department NVARCHAR(255),
        date NVARCHAR(50),
        time NVARCHAR(50),
        owner_name NVARCHAR(255),
        owner_code NVARCHAR(100),
        avatar_bg NVARCHAR(100),
        initials NVARCHAR(20),
        is_blank_ptm BIT DEFAULT 0,
        is_self BIT DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "ptm_sheets",
    ddl: `
      CREATE TABLE dbo.ptm_sheets (
        sheet_key NVARCHAR(150) PRIMARY KEY,
        header_info NVARCHAR(MAX),
        rows_data NVARCHAR(MAX),
        updated_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "ptm_sheet_revisions",
    ddl: `
      CREATE TABLE dbo.ptm_sheet_revisions (
        id INT IDENTITY(1,1) PRIMARY KEY,
        sheet_key NVARCHAR(150) NOT NULL,
        header_info NVARCHAR(MAX),
        rows_data NVARCHAR(MAX),
        row_count INT DEFAULT 0,
        saved_by NVARCHAR(255) DEFAULT '',
        reason NVARCHAR(100) DEFAULT 'save',
        created_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "ptm_templates",
    ddl: `
      CREATE TABLE dbo.ptm_templates (
        id NVARCHAR(100) PRIMARY KEY,
        phase_key NVARCHAR(100) NOT NULL,
        phase_label NVARCHAR(255) NOT NULL,
        template_name NVARCHAR(255) NOT NULL,
        template_date NVARCHAR(50) NOT NULL,
        rows_data NVARCHAR(MAX) NOT NULL,
        created_by NVARCHAR(255),
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "ptm_phases",
    ddl: `
      CREATE TABLE dbo.ptm_phases (
        [key] NVARCHAR(100) PRIMARY KEY,
        page_name NVARCHAR(255) NOT NULL,
        phase_no NVARCHAR(50) NOT NULL,
        label NVARCHAR(255) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        created_by NVARCHAR(255) DEFAULT '',
        created_date NVARCHAR(50) DEFAULT '',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "ptm_template_history",
    ddl: `
      CREATE TABLE dbo.ptm_template_history (
        id INT IDENTITY(1,1) PRIMARY KEY,
        action_type NVARCHAR(100) NOT NULL,
        entity_type NVARCHAR(100) NOT NULL,
        entity_name NVARCHAR(255) DEFAULT '',
        details NVARCHAR(MAX),
        performed_by NVARCHAR(255) NOT NULL DEFAULT 'Admin',
        created_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "ptm_default_mail_recipients",
    ddl: `
      CREATE TABLE dbo.ptm_default_mail_recipients (
        user_id NVARCHAR(100) PRIMARY KEY,
        email_addresses NVARCHAR(MAX) NOT NULL,
        updated_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
  {
    name: "apqp_suggestions",
    ddl: `
      CREATE TABLE dbo.apqp_suggestions (
        id INT IDENTITY(1,1) PRIMARY KEY,
        value NVARCHAR(500) UNIQUE NOT NULL,
        created_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
];

export class PTMModel {
  /**
   * Ensure all PTM tables exist in the MSSQL database and sync missing rows from SQLite.
   */
  static async init() {
    try {
      const dbActive = await isDbConnected();
      if (!dbActive) return false;

      for (const table of PTM_MSSQL_TABLES) {
        if (!(await migrationHelper.tableExists(table.name))) {
          await executeQuery(table.ddl);
          logger.info(`Created MSSQL table: ${table.name}`);
        }
      }

      await PTMModel.syncFromSqlite();
      return true;
    } catch (error) {
      logger.error("PTM MSSQL table initialization error:", error);
      return false;
    }
  }

  static async upsertItem(item) {
    try {
      if (!(await isDbConnected())) return;
      await executeQuery(
        `
        MERGE dbo.ptm_items AS target
        USING (SELECT ? AS id) AS src
        ON target.id = src.id
        WHEN MATCHED THEN
          UPDATE SET
            topic = ?, description = ?, plant = ?, scope = ?, department = ?,
            date = ?, time = ?, owner_name = ?, owner_code = ?, avatar_bg = ?,
            initials = ?, is_blank_ptm = ?, is_self = ?, updated_at = GETDATE()
        WHEN NOT MATCHED THEN
          INSERT (id, topic, description, plant, scope, department, date, time, owner_name, owner_code, avatar_bg, initials, is_blank_ptm, is_self)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `,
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
        ]
      );
    } catch (err) {
      logger.warn("PTMModel.upsertItem MSSQL sync warning:", err.message);
    }
  }

  static async deleteItem(id) {
    try {
      if (!(await isDbConnected())) return;
      await executeQuery("DELETE FROM dbo.ptm_items WHERE id = ?", [id]);
      await executeQuery("DELETE FROM dbo.ptm_sheets WHERE sheet_key = ?", [`item_${id}`]);
    } catch (err) {
      logger.warn("PTMModel.deleteItem MSSQL sync warning:", err.message);
    }
  }

  static async upsertSheet(sheetKey, headerInfoStr, rowsDataStr) {
    try {
      if (!(await isDbConnected())) return;
      await executeQuery(
        `
        MERGE dbo.ptm_sheets AS target
        USING (SELECT ? AS sheet_key) AS src
        ON target.sheet_key = src.sheet_key
        WHEN MATCHED THEN
          UPDATE SET header_info = ?, rows_data = ?, updated_at = GETDATE()
        WHEN NOT MATCHED THEN
          INSERT (sheet_key, header_info, rows_data)
          VALUES (?, ?, ?);
        `,
        [sheetKey, headerInfoStr ?? null, rowsDataStr ?? null, sheetKey, headerInfoStr ?? null, rowsDataStr ?? null]
      );
    } catch (err) {
      logger.warn("PTMModel.upsertSheet MSSQL sync warning:", err.message);
    }
  }

  static async insertRevision(sheetKey, headerInfoStr, rowsDataStr, rowCount = 0, savedBy = "", reason = "save") {
    try {
      if (!(await isDbConnected())) return;
      await executeQuery(
        `INSERT INTO dbo.ptm_sheet_revisions (sheet_key, header_info, rows_data, row_count, saved_by, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sheetKey, headerInfoStr ?? null, rowsDataStr ?? null, rowCount, String(savedBy || ""), String(reason || "save")]
      );
    } catch (err) {
      logger.warn("PTMModel.insertRevision MSSQL sync warning:", err.message);
    }
  }

  static async syncFromSqlite() {
    try {
      const items = sqliteDb.prepare("SELECT * FROM ptm_items").all();
      for (const item of items) {
        const [existing] = await executeQuery("SELECT id FROM dbo.ptm_items WHERE id = ?", [item.id]);
        if (!existing || existing.length === 0) {
          await PTMModel.upsertItem(item);
        }
      }

      const sheets = sqliteDb.prepare("SELECT * FROM ptm_sheets").all();
      for (const sh of sheets) {
        const [existing] = await executeQuery("SELECT sheet_key FROM dbo.ptm_sheets WHERE sheet_key = ?", [sh.sheet_key]);
        if (!existing || existing.length === 0) {
          await PTMModel.upsertSheet(sh.sheet_key, sh.header_info, sh.rows_data);
        }
      }
    } catch (err) {
      logger.warn("PTMModel.syncFromSqlite warning:", err.message);
    }
  }
}

export default PTMModel;
