import { executeQuery } from '../../db/mssqlHelper.js';
import migrationHelper from '../../db/migrationHelper.js';
import logger from '../../logger/winston.logger.js';

/**
 * Tables of the General and Event Test requisitions. A table that already exists is left as it is,
 * apart from the columns added below.
 */

// [table, statements that create it and its indexes]. Tables come after those they refer to.
const TABLES = [
    [
        'plants',
        `CREATE TABLE plants (
            id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            code NVARCHAR(50) NOT NULL UNIQUE,
            name NVARCHAR(100) NOT NULL,
            is_default BIT NOT NULL DEFAULT 0,
            default_requisition_type NVARCHAR(100) NOT NULL DEFAULT 'General Test Requisition',
            is_active BIT NOT NULL DEFAULT 1,
            created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            updated_at DATETIME2 NOT NULL DEFAULT GETDATE()
        )`,
        'CREATE INDEX IX_plants_code ON plants(code)',
        'CREATE INDEX IX_plants_is_default ON plants(is_default)',
        // Only here, so that a plant someone removed later does not come back
        "INSERT INTO plants (code, name, is_default) VALUES ('BAWAL', 'Bawal', 1), ('GUJRAT', 'Gujrat', 0)",
    ],
    [
        'general_test_requisitions',
        `CREATE TABLE general_test_requisitions (
            id NVARCHAR(100) NOT NULL PRIMARY KEY,
            plant_id INT NOT NULL,
            requisition_name NVARCHAR(255) NOT NULL,
            description NVARCHAR(MAX) NULL,
            department NVARCHAR(100) NOT NULL DEFAULT 'Quality Assurance (QA)',
            section NVARCHAR(100) NOT NULL DEFAULT 'QA Testing Lab',
            status NVARCHAR(50) NOT NULL DEFAULT 'Active',
            created_by NVARCHAR(150) NULL,
            created_by_id NVARCHAR(50) NULL,
            avatar_text NVARCHAR(10) NULL,
            avatar_bg NVARCHAR(100) NULL,
            slip_date NVARCHAR(50) NULL,
            slip_time NVARCHAR(50) NULL,
            project_name NVARCHAR(255) NULL,
            submission_frequency NVARCHAR(100) NULL,
            part_name NVARCHAR(255) NULL,
            part_no NVARCHAR(100) NULL,
            product_type NVARCHAR(100) NULL,
            lot_no NVARCHAR(100) NULL,
            nos_of_sample NVARCHAR(50) NULL,
            requested_name NVARCHAR(150) NULL,
            received_by NVARCHAR(150) NULL,
            purpose NVARCHAR(MAX) NULL,
            dept NVARCHAR(100) NULL,
            request_by NVARCHAR(150) NULL,
            approved_by NVARCHAR(150) NULL,
            rev_doc_no NVARCHAR(50) NOT NULL DEFAULT 'FRM/QA/087',
            rev_no NVARCHAR(20) NOT NULL DEFAULT '00',
            rev_date NVARCHAR(50) NOT NULL DEFAULT '19.1.11',
            rows_data NVARCHAR(MAX) NULL,
            created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            CONSTRAINT FK_general_test_requisitions_plants FOREIGN KEY (plant_id)
                REFERENCES plants(id) ON DELETE CASCADE
        )`,
        'CREATE INDEX IX_general_test_plant_id ON general_test_requisitions(plant_id)',
        'CREATE INDEX IX_general_test_created_at ON general_test_requisitions(created_at DESC)',
        'CREATE INDEX IX_general_test_status ON general_test_requisitions(status)',
    ],
    [
        'general_test_rows',
        `CREATE TABLE general_test_rows (
            id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            requisition_id NVARCHAR(100) NOT NULL,
            s_no INT NOT NULL,
            characteristics NVARCHAR(MAX) NULL,
            specified NVARCHAR(MAX) NULL,
            actual NVARCHAR(MAX) NULL,
            status NVARCHAR(50) NULL,
            remarks NVARCHAR(MAX) NULL,
            created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            CONSTRAINT FK_general_test_rows_requisition FOREIGN KEY (requisition_id)
                REFERENCES general_test_requisitions(id) ON DELETE CASCADE
        )`,
        'CREATE INDEX IX_general_test_rows_req_id ON general_test_rows(requisition_id)',
        'CREATE INDEX IX_general_test_rows_s_no ON general_test_rows(requisition_id, s_no)',
    ],
    [
        'event_test_requisitions',
        `CREATE TABLE event_test_requisitions (
            id NVARCHAR(100) NOT NULL PRIMARY KEY,
            plant_id INT NOT NULL,
            requisition_name NVARCHAR(255) NOT NULL,
            description NVARCHAR(MAX) NULL,
            department NVARCHAR(100) NOT NULL DEFAULT 'Quality Assurance (QA)',
            section NVARCHAR(100) NOT NULL DEFAULT 'QA Testing Lab',
            status NVARCHAR(50) NOT NULL DEFAULT 'Active',
            created_by NVARCHAR(150) NULL,
            created_by_id NVARCHAR(50) NULL,
            avatar_text NVARCHAR(10) NULL,
            avatar_bg NVARCHAR(100) NULL,
            new_development BIT NOT NULL DEFAULT 0,
            carv BIT NOT NULL DEFAULT 0,
            running_part BIT NOT NULL DEFAULT 0,
            new_applicator BIT NOT NULL DEFAULT 0,
            slip_date NVARCHAR(50) NULL,
            slip_time NVARCHAR(50) NULL,
            project_name NVARCHAR(255) NULL,
            submission_frequency NVARCHAR(100) NULL,
            part_name NVARCHAR(255) NULL,
            part_no NVARCHAR(100) NULL,
            product_type NVARCHAR(100) NULL,
            no_of_cavity NVARCHAR(50) NULL,
            lot_no NVARCHAR(100) NULL,
            nos_of_sample NVARCHAR(50) NULL,
            lot_date NVARCHAR(50) NULL,
            manufacturing_location NVARCHAR(255) NULL,
            material_name NVARCHAR(255) NULL,
            material_grade_class NVARCHAR(255) NULL,
            fme_unique_part NVARCHAR(10) NULL,
            fas_unique_part NVARCHAR(10) NULL,
            customer_directed_part NVARCHAR(10) NULL,
            supplier_inspection_report NVARCHAR(10) NULL,
            mtc_received NVARCHAR(10) NULL,
            part_applicability_matrix_received NVARCHAR(10) NULL,
            testing_standard_received NVARCHAR(10) NULL,
            testing_method NVARCHAR(10) NULL,
            jig_fixture_requirement NVARCHAR(10) NULL,
            ppap_doc_applicable NVARCHAR(10) NULL,
            ppap_doc_received NVARCHAR(10) NULL,
            requested_name NVARCHAR(150) NULL,
            received_by NVARCHAR(150) NULL,
            purpose_for_testing NVARCHAR(MAX) NULL,
            dept NVARCHAR(100) NULL,
            request_by NVARCHAR(150) NULL,
            checked_by NVARCHAR(150) NULL,
            verified_by NVARCHAR(150) NULL,
            approved_by NVARCHAR(150) NULL,
            rev_doc_no NVARCHAR(50) NOT NULL DEFAULT 'FRM/QA/087',
            rev_no NVARCHAR(20) NOT NULL DEFAULT '00',
            rev_date NVARCHAR(50) NOT NULL DEFAULT '19.1.11',
            rows_data NVARCHAR(MAX) NULL,
            created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            CONSTRAINT FK_event_test_requisitions_plants FOREIGN KEY (plant_id)
                REFERENCES plants(id) ON DELETE CASCADE
        )`,
        'CREATE INDEX IX_event_test_plant_id ON event_test_requisitions(plant_id)',
        'CREATE INDEX IX_event_test_created_at ON event_test_requisitions(created_at DESC)',
        'CREATE INDEX IX_event_test_status ON event_test_requisitions(status)',
    ],
    [
        'event_test_rows',
        `CREATE TABLE event_test_rows (
            id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            requisition_id NVARCHAR(100) NOT NULL,
            s_no INT NOT NULL,
            required_test NVARCHAR(MAX) NULL,
            standard_name NVARCHAR(MAX) NULL,
            actual NVARCHAR(MAX) NULL,
            status NVARCHAR(50) NULL,
            remarks NVARCHAR(MAX) NULL,
            created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
            CONSTRAINT FK_event_test_rows_requisition FOREIGN KEY (requisition_id)
                REFERENCES event_test_requisitions(id) ON DELETE CASCADE
        )`,
        'CREATE INDEX IX_event_test_rows_req_id ON event_test_rows(requisition_id)',
        'CREATE INDEX IX_event_test_rows_s_no ON event_test_rows(requisition_id, s_no)',
    ],
    [
        'audit_logs',
        `CREATE TABLE audit_logs (
            id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            action NVARCHAR(50) NOT NULL,
            entity_type NVARCHAR(50) NOT NULL,
            entity_id NVARCHAR(100) NULL,
            performed_by NVARCHAR(150) NULL,
            details NVARCHAR(MAX) NULL,
            timestamp DATETIME2 NOT NULL DEFAULT GETDATE()
        )`,
        'CREATE INDEX IX_audit_logs_timestamp ON audit_logs(timestamp DESC)',
    ],
];

// What the checksheets need for the Received By decision and for files in a YES / NO cell.
const ADDED_COLUMNS = [
    ['general_test_requisitions', 'received_by_decision', 'NVARCHAR(150) NULL'],
    ['event_test_requisitions', 'received_by_decision', 'NVARCHAR(150) NULL'],
    ['event_test_requisitions', 'testing_method_files', 'NVARCHAR(MAX) NULL'],
    ['event_test_requisitions', 'supplier_inspection_report_files', 'NVARCHAR(MAX) NULL'],
];

/** Creates what is missing. Safe to run on every start. */
export async function initRequisitionTables() {
    for (const [table, ...statements] of TABLES) {
        if (await migrationHelper.tableExists(table)) continue;
        for (const statement of statements) await executeQuery(statement);
        logger.info(`Created ${table} table`);
    }
    for (const [table, column, type] of ADDED_COLUMNS) {
        await migrationHelper.ensureColumnExists(table, column, type);
    }
}
