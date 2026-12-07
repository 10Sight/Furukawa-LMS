import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import { poolPromise } from "../../db/connectDB.js";
import logger from "../../logger/winston.logger.js";

const PTM_MSSQL_TABLES = [
  {
    name: "ptm_users",
    ddl: `
      CREATE TABLE dbo.ptm_users (
        id INT IDENTITY(1,1) PRIMARY KEY,
        username NVARCHAR(100) UNIQUE NOT NULL,
        password NVARCHAR(255) NOT NULL,
        employee_id NVARCHAR(100) NOT NULL,
        department NVARCHAR(255) NOT NULL,
        name NVARCHAR(255) NOT NULL,
        role NVARCHAR(50) DEFAULT 'employee',
        created_at DATETIME DEFAULT GETDATE()
      )
    `,
  },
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
        is_deleted BIT DEFAULT 0,
        deleted_at DATETIME NULL,
        deleted_by NVARCHAR(255) NULL,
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

const DEFAULT_PTM_USERS = [
  {
    username: "ST080014",
    password: "ST080014@FME",
    employee_id: "EMP0080",
    department: "Assembly",
    name: "ST080014",
    role: "admin",
  },
  {
    username: "Shivampanday",
    password: "ST080796",
    employee_id: "EMP0089",
    department: "C&C Quality",
    name: "Shivam Panday",
    role: "employee",
  },
];

const DEFAULT_APQP_SUGGESTIONS = [
  "Testing",
  "Design FMEA",
  "Design Verification Plan and Report (DVP&R)",
  "Process Flow Diagram",
  "Process FMEA",
  "Control Plan (Pre-launch / Production)",
  "Measurement System Analysis (MSA)",
  "Initial Process Capability Study (Ppk / Cpk)",
  "Production Part Approval Process (PPAP)",
  "Packaging Specifications",
  "Tooling Readiness & Maintenance Plan",
  "Operator Work Instructions (SOP)",
  "Sample Submission (T0 / T1 / Off-Tool)",
  "Run at Rate (1DR / 2DR / Safe Launch)",
  "Customer Specific Requirements (CSR)",
  "Engineering Change Management (ECN)",
  "Dimensional Inspection Report",
  "Material Test Results (IMDS / RoHS / REACH)",
];

const DEFAULT_PTM_PHASES = [
  { key: "Phase 1", pageName: "Phase 1", phaseNo: "1", label: "1: Plan & Define", sortOrder: 1 },
  { key: "Phase 2", pageName: "Phase 2", phaseNo: "2", label: "2: Product & Process Design", sortOrder: 2 },
  { key: "Phase 3", pageName: "Phase 3", phaseNo: "3", label: "3: Process & Development", sortOrder: 3 },
  { key: "Phase 4", pageName: "Phase 4", phaseNo: "4", label: "4: Product & Process Validation", sortOrder: 4 },
  { key: "Phase 5", pageName: "Phase 5", phaseNo: "5", label: "5: Feedback & Corrective Action", sortOrder: 5 },
];

let initPromise = null;
let initialized = false;

export async function isMssqlConnected() {
  try {
    const pool = await poolPromise;
    return Boolean(pool);
  } catch {
    return false;
  }
}

export class PTMModel {
  /**
   * Ensure all PTM tables exist in the MSSQL database and seed default records safely.
   */
  static async init() {
    if (initialized) return true;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        const dbActive = await isMssqlConnected();
        if (!dbActive) {
          initPromise = null;
          return false;
        }

        for (const table of PTM_MSSQL_TABLES) {
          if (!(await migrationHelper.tableExists(table.name))) {
            await executeQuery(table.ddl);
            logger.info(`Created MSSQL table: dbo.${table.name}`);
          }
        }

        // Safe column migrations for pre-existing dbo.ptm_phases and dbo.ptm_items tables
        await migrationHelper.ensureColumnExists("ptm_phases", "created_by", "NVARCHAR(255) DEFAULT ''");
        await migrationHelper.ensureColumnExists("ptm_phases", "created_date", "NVARCHAR(50) DEFAULT ''");
        await migrationHelper.ensureColumnExists("ptm_items", "is_deleted", "BIT DEFAULT 0");
        await migrationHelper.ensureColumnExists("ptm_items", "deleted_at", "DATETIME NULL");
        await migrationHelper.ensureColumnExists("ptm_items", "deleted_by", "NVARCHAR(255) NULL");

        // Ensure performance indexes on PTM tables
        await migrationHelper.ensureIndexExists("ptm_items", "idx_ptm_items_created_at", "CREATE INDEX idx_ptm_items_created_at ON dbo.ptm_items(created_at DESC)");
        await migrationHelper.ensureIndexExists("ptm_sheet_revisions", "idx_ptm_revisions_sheet_key", "CREATE INDEX idx_ptm_revisions_sheet_key ON dbo.ptm_sheet_revisions(sheet_key, id DESC)");
        await migrationHelper.ensureIndexExists("ptm_templates", "idx_ptm_templates_phase_key", "CREATE INDEX idx_ptm_templates_phase_key ON dbo.ptm_templates(phase_key)");

        await PTMModel.seedDefaults();
        initialized = true;
        return true;
      } catch (error) {
        initPromise = null;
        logger.error("PTM MSSQL table initialization error:", error);
        return false;
      }
    })();

    return initPromise;
  }

  static async ensureInitialized() {
    if (initialized) return true;
    return PTMModel.init();
  }

  static async seedDefaults() {
    // 1. Seed default PTM users only if not already present
    for (const u of DEFAULT_PTM_USERS) {
      await executeQuery(
        `
        IF NOT EXISTS (SELECT 1 FROM dbo.ptm_users WHERE LOWER(username) = LOWER(?))
        BEGIN
          INSERT INTO dbo.ptm_users (username, password, employee_id, department, name, role)
          VALUES (?, ?, ?, ?, ?, ?)
        END
        `,
        [u.username, u.username, u.password, u.employee_id, u.department, u.name, u.role]
      );
    }

    // 2. Seed default APQP suggestions (skip duplicates)
    for (const value of DEFAULT_APQP_SUGGESTIONS) {
      await executeQuery(
        `
        IF NOT EXISTS (SELECT 1 FROM dbo.apqp_suggestions WHERE value = ?)
        BEGIN
          INSERT INTO dbo.apqp_suggestions (value) VALUES (?)
        END
        `,
        [value, value]
      );
    }

    // 3. Seed default PTM phases only when the table is empty so user edits persist
    const [phaseCountRows] = await executeQuery("SELECT COUNT(*) AS count FROM dbo.ptm_phases");
    const phaseCount = Number(phaseCountRows?.[0]?.count || 0);
    if (phaseCount === 0) {
      for (const p of DEFAULT_PTM_PHASES) {
        await executeQuery(
          `
          IF NOT EXISTS (SELECT 1 FROM dbo.ptm_phases WHERE [key] = ?)
          BEGIN
            INSERT INTO dbo.ptm_phases ([key], page_name, phase_no, label, sort_order)
            VALUES (?, ?, ?, ?, ?)
          END
          `,
          [p.key, p.key, p.pageName, p.phaseNo, p.label, p.sortOrder]
        );
      }
    }
  }

  static async upsertItem(item) {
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
  }

  static async upsertSheet(sheetKey, headerInfoStr, rowsDataStr) {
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
  }

  static async insertRevision(sheetKey, headerInfoStr, rowsDataStr, rowCount = 0, savedBy = "", reason = "save") {
    await executeQuery(
      `INSERT INTO dbo.ptm_sheet_revisions (sheet_key, header_info, rows_data, row_count, saved_by, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [sheetKey, headerInfoStr ?? null, rowsDataStr ?? null, rowCount, String(savedBy || ""), String(reason || "save")]
    );
  }

  static async snapshotSheetRevision(sheetKey, { savedBy = "", reason = "save" } = {}) {
    try {
      if (!sheetKey) return;
      const [rows] = await executeQuery(
        "SELECT header_info, rows_data FROM dbo.ptm_sheets WHERE sheet_key = ?",
        [sheetKey]
      );
      const existing = rows?.[0];
      if (!existing) return;

      let rowCount = 0;
      try {
        const parsed = existing.rows_data ? JSON.parse(existing.rows_data) : [];
        if (Array.isArray(parsed)) rowCount = parsed.length;
      } catch {
        // Ignore malformed JSON while counting rows
      }

      await PTMModel.insertRevision(
        sheetKey,
        existing.header_info ?? null,
        existing.rows_data ?? null,
        rowCount,
        String(savedBy || ""),
        String(reason || "save")
      );
    } catch (err) {
      logger.warn("Could not snapshot PTM sheet revision:", err?.message || err);
    }
  }
}

export default PTMModel;
