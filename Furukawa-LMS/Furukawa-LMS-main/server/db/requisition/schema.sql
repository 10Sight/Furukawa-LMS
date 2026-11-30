-- ==============================================================================
-- ENTERPRISE DATABASE MIGRATION SCRIPT
-- Project: Reinforce Healthcare Services / FME Test Requisition System
-- Target Database: Microsoft SQL Server (MSSQL 2016+ / 2019 / 2022 / Azure SQL)
-- ==============================================================================

-- 1. Schema Version Tracking Table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = '_SchemaMigrations')
BEGIN
    CREATE TABLE _SchemaMigrations (
        Version INT NOT NULL PRIMARY KEY,
        MigrationName NVARCHAR(150) NOT NULL,
        AppliedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        AppliedBy NVARCHAR(100) NOT NULL DEFAULT SUSER_SNAME()
    );
END;
GO

-- 2. Master Table: plants
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'plants')
BEGIN
    CREATE TABLE plants (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        code NVARCHAR(50) NOT NULL UNIQUE,
        name NVARCHAR(100) NOT NULL,
        is_default BIT NOT NULL DEFAULT 0,
        default_requisition_type NVARCHAR(100) NOT NULL DEFAULT 'General Test Requisition',
        is_active BIT NOT NULL DEFAULT 1,
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        updated_at DATETIME2 NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_plants_code ON plants(code);
    CREATE INDEX IX_plants_is_default ON plants(is_default);
END;
GO

-- 3. Table: general_test_requisitions (Q.A. LAB REQUISITION SLIP)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'general_test_requisitions')
BEGIN
    CREATE TABLE general_test_requisitions (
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
        
        -- Form Header Slip fields (Q.A. LAB REQUISITION SLIP)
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
        
        -- Signoffs
        dept NVARCHAR(100) NULL,
        request_by NVARCHAR(150) NULL,
        approved_by NVARCHAR(150) NULL,
        
        -- Document Control
        rev_doc_no NVARCHAR(50) NOT NULL DEFAULT 'FRM/QA/087',
        rev_no NVARCHAR(20) NOT NULL DEFAULT '00',
        rev_date NVARCHAR(50) NOT NULL DEFAULT '19.1.11',
        
        -- Serialized cache of test rows
        rows_data NVARCHAR(MAX) NULL,
        
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        
        CONSTRAINT FK_general_test_requisitions_plants FOREIGN KEY (plant_id) 
            REFERENCES plants(id) ON DELETE CASCADE
    );

    CREATE INDEX IX_general_test_plant_id ON general_test_requisitions(plant_id);
    CREATE INDEX IX_general_test_created_at ON general_test_requisitions(created_at DESC);
    CREATE INDEX IX_general_test_status ON general_test_requisitions(status);
END;
GO

-- 4. Table: general_test_rows (Individual test line items for General Test)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'general_test_rows')
BEGIN
    CREATE TABLE general_test_rows (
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
    );

    CREATE INDEX IX_general_test_rows_req_id ON general_test_rows(requisition_id);
    CREATE INDEX IX_general_test_rows_s_no ON general_test_rows(requisition_id, s_no);
END;
GO

-- 5. Table: event_test_requisitions (Requisition slip for QA Lab)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'event_test_requisitions')
BEGIN
    CREATE TABLE event_test_requisitions (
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
        
        -- Event Triggers (Checkboxes)
        new_development BIT NOT NULL DEFAULT 0,
        carv BIT NOT NULL DEFAULT 0,
        running_part BIT NOT NULL DEFAULT 0,
        new_applicator BIT NOT NULL DEFAULT 0,
        
        -- Form Header Slip fields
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
        
        -- Quality Checklist Matrix (YES / NO)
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
        
        -- Signoffs & Remarks
        requested_name NVARCHAR(150) NULL,
        received_by NVARCHAR(150) NULL,
        purpose_for_testing NVARCHAR(MAX) NULL,
        dept NVARCHAR(100) NULL,
        request_by NVARCHAR(150) NULL,
        checked_by NVARCHAR(150) NULL,
        verified_by NVARCHAR(150) NULL,
        approved_by NVARCHAR(150) NULL,
        
        -- Document Control
        rev_doc_no NVARCHAR(50) NOT NULL DEFAULT 'FRM/QA/087',
        rev_no NVARCHAR(20) NOT NULL DEFAULT '00',
        rev_date NVARCHAR(50) NOT NULL DEFAULT '19.1.11',
        
        -- Serialized cache of test rows
        rows_data NVARCHAR(MAX) NULL,
        
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
        
        CONSTRAINT FK_event_test_requisitions_plants FOREIGN KEY (plant_id) 
            REFERENCES plants(id) ON DELETE CASCADE
    );

    CREATE INDEX IX_event_test_plant_id ON event_test_requisitions(plant_id);
    CREATE INDEX IX_event_test_created_at ON event_test_requisitions(created_at DESC);
    CREATE INDEX IX_event_test_status ON event_test_requisitions(status);
END;
GO

-- 6. Table: event_test_rows (Individual test line items for Event Test)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'event_test_rows')
BEGIN
    CREATE TABLE event_test_rows (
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
    );

    CREATE INDEX IX_event_test_rows_req_id ON event_test_rows(requisition_id);
    CREATE INDEX IX_event_test_rows_s_no ON event_test_rows(requisition_id, s_no);
END;
GO

-- 7. Table: audit_logs
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'audit_logs')
BEGIN
    CREATE TABLE audit_logs (
        id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        action NVARCHAR(50) NOT NULL,
        entity_type NVARCHAR(50) NOT NULL,
        entity_id NVARCHAR(100) NULL,
        performed_by NVARCHAR(150) NULL,
        details NVARCHAR(MAX) NULL,
        timestamp DATETIME2 NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_audit_logs_timestamp ON audit_logs(timestamp DESC);
END;
GO

-- ==============================================================================
-- 8. DEFAULT SEED DATA (Idempotent Insertion)
-- ==============================================================================

-- Plants: Bawal is Default (is_default = 1), with 'General Test Requisition' as default view
IF NOT EXISTS (SELECT 1 FROM plants WHERE code = 'BAWAL')
BEGIN
    INSERT INTO plants (code, name, is_default, default_requisition_type, is_active)
    VALUES ('BAWAL', 'Bawal', 1, 'General Test Requisition', 1);
END;

IF NOT EXISTS (SELECT 1 FROM plants WHERE code = 'GUJRAT')
BEGIN
    INSERT INTO plants (code, name, is_default, default_requisition_type, is_active)
    VALUES ('GUJRAT', 'Gujrat', 0, 'General Test Requisition', 1);
END;

-- Seed Sample General Test Requisitions (Image 1: Testing & Testing 2)
DECLARE @bawal_id INT;
SELECT @bawal_id = id FROM plants WHERE code = 'BAWAL';

IF @bawal_id IS NOT NULL
BEGIN
    -- Record 1: "Testing"
    IF NOT EXISTS (SELECT 1 FROM general_test_requisitions WHERE id = 'seed-gen-001')
    BEGIN
        INSERT INTO general_test_requisitions (
            id, plant_id, requisition_name, description, department, section,
            slip_date, slip_time, status, created_by, created_by_id, avatar_text, avatar_bg,
            project_name, submission_frequency, part_name, part_no, product_type, lot_no, nos_of_sample,
            requested_name, received_by, purpose, dept, request_by, approved_by
        )
        VALUES (
            'seed-gen-001', @bawal_id, 'Testing', 'Testing PDCA', 'Quality Assurance (QA)', 'QA Testing Lab',
            '14 Oct 2026', '10:30 AM', 'Active', 'JOY DASTIDAR (ST08...)', 'ST080014', 'JD', 'bg-blue-100 text-blue-700 border-blue-200',
            'Main Engine Harness Project', 'Weekly', 'Engine Wiring Harness', '24101-72M00', 'Wire Harness', 'L-2026-09', '5',
            'Joy Dastidar', 'Rakesh Sharma', 'Routine sample quality checks', 'Quality Assurance (QA)', 'Joy Dastidar', 'Yadvendar Yadav'
        );

        INSERT INTO general_test_rows (requisition_id, s_no, characteristics, specified, actual, status, remarks)
        VALUES
            ('seed-gen-001', 1, 'Terminal Insertion Force', '< 15 N', '11.8 N', 'Pass', 'OK'),
            ('seed-gen-001', 2, 'Connector Retention Force', '> 80 N', '94.2 N', 'Pass', 'OK'),
            ('seed-gen-001', 3, 'Conductor Resistance', '< 5 mOhm', '3.8 mOhm', 'Pass', 'OK'),
            ('seed-gen-001', 4, 'Insulation Resistance', '> 100 MOhm', '125 MOhm', 'Pass', 'OK'),
            ('seed-gen-001', 5, 'Visual Appearance', 'Clean, no flash', 'Compliant', 'Pass', 'OK');
    END;

    -- Record 2: "Testing 2"
    IF NOT EXISTS (SELECT 1 FROM general_test_requisitions WHERE id = 'seed-gen-002')
    BEGIN
        INSERT INTO general_test_requisitions (
            id, plant_id, requisition_name, description, department, section,
            slip_date, slip_time, status, created_by, created_by_id, avatar_text, avatar_bg,
            project_name, submission_frequency, part_name, part_no, product_type, lot_no, nos_of_sample,
            requested_name, received_by, purpose, dept, request_by, approved_by
        )
        VALUES (
            'seed-gen-002', @bawal_id, 'Testing 2', 'Testing 2', 'Quality Assurance (QA)', 'QA Testing Lab',
            '14 Oct 2026', '11:15 AM', 'Active', 'JOY DASTIDAR (ST08...)', 'ST080014', 'JD', 'bg-violet-100 text-violet-700 border-violet-200',
            'Body Control Harness', 'Initial Batch', 'BCM Connector Assembly', '24102-88M10', 'Assembly', 'L-2026-10', '5',
            'Joy Dastidar', 'Rakesh Sharma', 'Validation testing', 'Quality Assurance (QA)', 'Joy Dastidar', 'Yadvendar Yadav'
        );

        INSERT INTO general_test_rows (requisition_id, s_no, characteristics, specified, actual, status, remarks)
        VALUES
            ('seed-gen-002', 1, 'Pull Strength Test', '> 60 N', '72.4 N', 'Pass', 'OK'),
            ('seed-gen-002', 2, 'Crimping Height Check', '1.25 +/- 0.05 mm', '1.24 mm', 'Pass', 'OK'),
            ('seed-gen-002', 3, 'Continuity Test', '100% Continuity', '100% OK', 'Pass', 'OK'),
            ('seed-gen-002', 4, 'Dielectric Withstand', '1000V AC / 1 min', 'Pass / No breakdown', 'Pass', 'OK'),
            ('seed-gen-002', 5, 'Dimensional Check', 'Per Drawing Rev 2', 'Within tolerance', 'Pass', 'OK');
    END;

    -- Seed Sample Event Test Requisition (Image 3: Requisition slip for QA Lab)
    IF NOT EXISTS (SELECT 1 FROM event_test_requisitions WHERE id = 'seed-evt-001')
    BEGIN
        INSERT INTO event_test_requisitions (
            id, plant_id, requisition_name, description, department, section,
            new_development, carv, running_part, new_applicator,
            slip_date, slip_time, status, created_by, created_by_id, avatar_text, avatar_bg,
            project_name, submission_frequency, part_name, part_no, product_type, no_of_cavity, lot_no, nos_of_sample,
            lot_date, manufacturing_location, material_name, material_grade_class,
            fme_unique_part, fas_unique_part, customer_directed_part, supplier_inspection_report,
            mtc_received, part_applicability_matrix_received, testing_standard_received,
            testing_method, jig_fixture_requirement, ppap_doc_applicable, ppap_doc_received,
            requested_name, received_by, purpose_for_testing, dept, request_by, checked_by, verified_by, approved_by
        )
        VALUES (
            'seed-evt-001', @bawal_id, 'DFVASFA', 'DFVASFA Event Qualification', 'Quality Assurance (QA)', 'QA Testing Lab',
            1, 0, 1, 0,
            '2026-10-27', '03:50 PM', 'Active', 'JOY DASTIDAR (ST08...)', 'ST080014', 'JD', 'bg-blue-100 text-blue-700 border-blue-200',
            'NextGen EV Platform', 'One Time / Event', 'Battery Sensor Lead', '82121-76K20', 'EV Component', '4', 'L-2026-44', '10',
            '2026-12-12', 'Bawal Plant 2', 'Copper Alloy / Cross-linked Polyolefin', 'Class A Automotive',
            'YES', 'YES', 'NO', 'YES',
            'YES', 'YES', 'YES',
            'YES', 'YES', 'YES', 'YES',
            'Joy Dastidar', 'Rakesh Sharma', 'Event evaluation and new applicator validation', 'Quality Assurance (QA)',
            'Joy Dastidar', 'Amit Kumar', 'Pankaj Kumar', 'Yadvendar Yadav'
        );

        INSERT INTO event_test_rows (requisition_id, s_no, required_test, standard_name, actual, status, remarks)
        VALUES
            ('seed-evt-001', 1, 'Thermal Shock Cycle', 'JASO D611-94 (-40 to +120C)', '300 cycles completed', 'Pass', 'Complies'),
            ('seed-evt-001', 2, 'Vibration Endurance', 'ISO 16750-3 Profile IV', 'Pass / No intermittent signal', 'Pass', 'OK'),
            ('seed-evt-001', 3, 'Water Submersion IPX7', 'IEC 60529', 'No ingress detected', 'Pass', 'OK'),
            ('seed-evt-001', 4, 'Salt Spray Corrosion', 'ASTM B117 (96 hours)', 'Pass / No base metal rust', 'Pass', 'OK'),
            ('seed-evt-001', 5, 'Contact Resistance Post-Test', '< 10 mOhm', '4.2 mOhm', 'Pass', 'OK');
    END;
END;
GO

