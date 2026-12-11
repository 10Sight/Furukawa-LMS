import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";

class ProcessAuditModel {
  static async init() {
    try {
      // 1. Live / baseline documents for Procedure Audit, Auditor List, Auditor Plan, Check Sheet
      if (!(await migrationHelper.tableExists("process_audit_documents"))) {
        await executeQuery(`
          CREATE TABLE process_audit_documents (
            id INT IDENTITY(1,1) PRIMARY KEY,
            doc_key NVARCHAR(150) NOT NULL UNIQUE,
            page_type NVARCHAR(50) NOT NULL,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            title NVARCHAR(255),
            code NVARCHAR(100),
            rev_no NVARCHAR(50),
            rev_date NVARCHAR(50),
            department NVARCHAR(150),
            manufacturing_process_model NVARCHAR(255),
            control_plan NVARCHAR(255),
            auditor_name NVARCHAR(255),
            sheet_values NVARCHAR(MAX),
            overlays NVARCHAR(MAX),
            extra_config NVARCHAR(MAX),
            created_by NVARCHAR(255),
            updated_by NVARCHAR(255),
            created_at DATETIME DEFAULT GETDATE(),
            updated_at DATETIME DEFAULT GETDATE()
          )
        `);
      }

      // 2. Revisions (Pending / Approved / Rejected)
      if (!(await migrationHelper.tableExists("process_audit_revisions"))) {
        await executeQuery(`
          CREATE TABLE process_audit_revisions (
            id INT IDENTITY(1,1) PRIMARY KEY,
            rev_uid NVARCHAR(120) NOT NULL UNIQUE,
            page_type NVARCHAR(50) NOT NULL,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            source_doc_key NVARCHAR(150),
            title NVARCHAR(255),
            code NVARCHAR(100),
            rev_no NVARCHAR(50),
            rev_date NVARCHAR(50),
            status NVARCHAR(30) NOT NULL DEFAULT 'Pending',
            snapshot_values NVARCHAR(MAX),
            snapshot_overlays NVARCHAR(MAX),
            snapshot_meta NVARCHAR(MAX),
            revision_record_row NVARCHAR(MAX),
            submitted_by NVARCHAR(255),
            submitted_by_id NVARCHAR(100),
            submitted_at DATETIME DEFAULT GETDATE(),
            reviewed_by NVARCHAR(255),
            reviewed_by_id NVARCHAR(100),
            reviewed_at DATETIME,
            rejection_reason NVARCHAR(MAX)
          )
        `);
      }

      // 3. Old Archives (Superseded live sheets forwarded on approval)
      if (!(await migrationHelper.tableExists("process_audit_old_archives"))) {
        await executeQuery(`
          CREATE TABLE process_audit_old_archives (
            id INT IDENTITY(1,1) PRIMARY KEY,
            archive_uid NVARCHAR(120) NOT NULL UNIQUE,
            page_type NVARCHAR(50) NOT NULL,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            source_doc_key NVARCHAR(150),
            title NVARCHAR(255),
            code NVARCHAR(100),
            rev_no NVARCHAR(50),
            rev_date NVARCHAR(50),
            snapshot_values NVARCHAR(MAX),
            snapshot_overlays NVARCHAR(MAX),
            snapshot_meta NVARCHAR(MAX),
            archived_from_rev_id INT,
            archived_by NVARCHAR(255),
            archived_at DATETIME DEFAULT GETDATE()
          )
        `);
      }

      // 4. Process Audit Check Sheets (Audit Summary created sheets)
      if (!(await migrationHelper.tableExists("process_audit_check_sheets"))) {
        await executeQuery(`
          CREATE TABLE process_audit_check_sheets (
            id INT IDENTITY(1,1) PRIMARY KEY,
            sheet_uid NVARCHAR(120) NOT NULL UNIQUE,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            template_id NVARCHAR(120),
            title NVARCHAR(255),
            code NVARCHAR(100),
            rev_no NVARCHAR(50),
            department NVARCHAR(150),
            manufacturing_process_model NVARCHAR(255),
            control_plan NVARCHAR(255),
            auditor_name NVARCHAR(255),
            sheet_data NVARCHAR(MAX),
            approval_status NVARCHAR(30) NOT NULL DEFAULT 'Draft',
            submitted_at DATETIME,
            created_by NVARCHAR(255),
            created_by_id NVARCHAR(100),
            created_at DATETIME DEFAULT GETDATE(),
            updated_at DATETIME DEFAULT GETDATE()
          )
        `);
      }

      // 5. Auditor Plan Entries (Yearly / Monthly / Today)
      if (!(await migrationHelper.tableExists("process_audit_auditor_plan_entries"))) {
        await executeQuery(`
          CREATE TABLE process_audit_auditor_plan_entries (
            id INT IDENTITY(1,1) PRIMARY KEY,
            entry_key NVARCHAR(150) NOT NULL UNIQUE,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            scope NVARCHAR(30) NOT NULL,
            year INT,
            month_idx INT,
            plan_date NVARCHAR(30),
            title NVARCHAR(255),
            code NVARCHAR(100),
            sheet_values NVARCHAR(MAX),
            rows_data NVARCHAR(MAX),
            updated_by NVARCHAR(255),
            updated_at DATETIME DEFAULT GETDATE()
          )
        `);
      }

      // 6. NC-List Sheets (Yearly / Monthly / Weekly containers)
      if (!(await migrationHelper.tableExists("process_audit_nc_sheets"))) {
        await executeQuery(`
          CREATE TABLE process_audit_nc_sheets (
            id INT IDENTITY(1,1) PRIMARY KEY,
            sheet_uid NVARCHAR(120) NOT NULL UNIQUE,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            year INT NOT NULL,
            month_idx INT NOT NULL,
            title NVARCHAR(255),
            sheet_date NVARCHAR(30),
            created_by NVARCHAR(255),
            created_by_id NVARCHAR(100),
            created_at DATETIME DEFAULT GETDATE(),
            updated_at DATETIME DEFAULT GETDATE()
          )
        `);
      }

      // 7. NC-List Rows (Individual NC items with row-level responsible person access)
      if (!(await migrationHelper.tableExists("process_audit_nc_rows"))) {
        await executeQuery(`
          CREATE TABLE process_audit_nc_rows (
            id INT IDENTITY(1,1) PRIMARY KEY,
            row_uid NVARCHAR(120) NOT NULL UNIQUE,
            sheet_uid NVARCHAR(120) NOT NULL,
            unit NVARCHAR(50) NOT NULL DEFAULT 'Bawal',
            audit_date NVARCHAR(30),
            departments NVARCHAR(MAX),
            sections NVARCHAR(MAX),
            line_areas NVARCHAR(MAX),
            control_plan NVARCHAR(MAX),
            pfmea NVARCHAR(MAX),
            process_name NVARCHAR(255),
            observations NVARCHAR(MAX),
            evidence1 NVARCHAR(MAX),
            preventive_actions NVARCHAR(MAX),
            evidence2 NVARCHAR(MAX),
            target_date_ca NVARCHAR(30),
            target_date_pa NVARCHAR(30),
            resp_units NVARCHAR(MAX),
            resp_depts_by_unit NVARCHAR(MAX),
            resp_staff_by_unit NVARCHAR(MAX),
            responsible_user_ids NVARCHAR(MAX),
            status_ca NVARCHAR(30) DEFAULT '',
            status_pa NVARCHAR(30) DEFAULT '',
            verification NVARCHAR(MAX),
            created_by NVARCHAR(255),
            created_by_id NVARCHAR(100),
            created_at DATETIME DEFAULT GETDATE(),
            updated_at DATETIME DEFAULT GETDATE()
          )
        `);
      }

      await migrationHelper.ensureIndexExists(
        "process_audit_revisions",
        "idx_pa_revisions_page_unit_status",
        "CREATE INDEX idx_pa_revisions_page_unit_status ON process_audit_revisions(page_type, unit, status)"
      );
      await migrationHelper.ensureIndexExists(
        "process_audit_nc_rows",
        "idx_pa_nc_rows_sheet",
        "CREATE INDEX idx_pa_nc_rows_sheet ON process_audit_nc_rows(sheet_uid)"
      );

      logger.info("Process Audit MSSQL tables verified/created.");
    } catch (error) {
      logger.error("Error initializing Process Audit tables:", error);
    }
  }
}

export default ProcessAuditModel;
