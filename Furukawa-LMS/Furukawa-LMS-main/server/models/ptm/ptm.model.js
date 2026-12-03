import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import { isDbConnected } from "../../db/pdca/pdcaDb.js";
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
   * Ensure all PTM tables exist in the MSSQL database when SQL Server is connected.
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
      return true;
    } catch (error) {
      logger.error("PTM MSSQL table initialization error:", error);
      return false;
    }
  }
}

export default PTMModel;
