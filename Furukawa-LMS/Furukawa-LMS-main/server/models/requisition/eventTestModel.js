/**
 * Event Test Requisition Model & Data Access
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 * Form: Requisition slip for QA Lab
 */

import { query } from '../../db/requisition/db.js';

export const EventTestModel = {
    /**
     * Retrieve list of Event Test Requisitions with filtering and plant details.
     */
    async getAll({ plant_id, plant_name, department, search, status } = {}) {
        let whereClauses = [];
        let params = {};

        if (plant_id) {
            whereClauses.push('e.plant_id = @plant_id');
            params.plant_id = parseInt(plant_id, 10);
        } else if (plant_name && plant_name !== 'All Units') {
            whereClauses.push('p.name = @plant_name');
            params.plant_name = plant_name;
        }

        if (department && department !== 'All Departments') {
            whereClauses.push('e.department = @department');
            params.department = department;
        }

        if (status) {
            whereClauses.push('e.status = @status');
            params.status = status;
        }

        if (search) {
            whereClauses.push('(e.requisition_name LIKE @search OR e.description LIKE @search OR e.part_name LIKE @search OR e.created_by LIKE @search)');
            params.search = `%${search}%`;
        }

        const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
        const sqlText = `
            SELECT 
                e.*,
                p.name AS plant_name,
                p.code AS plant_code
            FROM event_test_requisitions e
            INNER JOIN plants p ON e.plant_id = p.id
            ${whereSql}
            ORDER BY e.created_at DESC;
        `;

        const result = await query(sqlText, params);
        const records = result.recordset || [];

        return records.map((r) => {
            let rows = [];
            if (r.rows_data) {
                try {
                    rows = JSON.parse(r.rows_data);
                } catch (e) {
                    rows = [];
                } 4
            }
            return {
                ...r,
                new_development: Boolean(r.new_development),
                carv: Boolean(r.carv),
                running_part: Boolean(r.running_part),
                new_applicator: Boolean(r.new_applicator),
                rows,
            };

        });
    },

    /**
     * Retrieve a single Event Test Requisition by ID with its test rows.
     */
    async getById(id) {
        const sqlText = `
            SELECT 
                e.*,
                p.name AS plant_name,
                p.code AS plant_code
            FROM event_test_requisitions e
            INNER JOIN plants p ON e.plant_id = p.id
            WHERE e.id = @id;
        `;

        const result = await query(sqlText, { id });
        if (!result.recordset || result.recordset.length === 0) {
            return null;
        }

        const record = result.recordset[0];

        // Fetch child rows
        const rowsResult = await query(
            `SELECT * FROM event_test_rows WHERE requisition_id = @id ORDER BY s_no ASC;`,
            { id }
        );

        let rows = rowsResult.recordset || [];
        if (rows.length === 0 && record.rows_data) {
            try {
                rows = JSON.parse(record.rows_data);
            } catch (e) {
                rows = [];
            }
        }

        return {
            ...record,
            new_development: Boolean(record.new_development),
            carv: Boolean(record.carv),
            running_part: Boolean(record.running_part),
            new_applicator: Boolean(record.new_applicator),
            rows,
        };
    },

    /**
     * Create a new Event Test Requisition and its test rows.
     */
    async create(data) {
        const id = data.id || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const rows = Array.isArray(data.rows) ? data.rows : [];
        const rowsJson = JSON.stringify(rows);

        // Resolve plant_id
        let plantId = data.plant_id;
        if (!plantId && data.plant_name) {
            const plantRes = await query(`SELECT id FROM plants WHERE UPPER(name) = UPPER(@name);`, { name: data.plant_name });
            if (plantRes.recordset && plantRes.recordset[0]) {
                plantId = plantRes.recordset[0].id;
            }
        }
        if (!plantId) {
            const defPlant = await query(`SELECT TOP 1 id FROM plants WHERE is_default = 1;`);
            plantId = defPlant.recordset && defPlant.recordset[0] ? defPlant.recordset[0].id : 1;
        }

        const sqlText = `
            INSERT INTO event_test_requisitions (
                id, plant_id, requisition_name, description, department, section, status,
                created_by, created_by_id, avatar_text, avatar_bg,
                new_development, carv, running_part, new_applicator,
                slip_date, slip_time, project_name, submission_frequency, part_name, part_no,
                product_type, no_of_cavity, lot_no, nos_of_sample, lot_date,
                manufacturing_location, material_name, material_grade_class,
                fme_unique_part, fas_unique_part, customer_directed_part, supplier_inspection_report,
                mtc_received, part_applicability_matrix_received, testing_standard_received,
                testing_method, jig_fixture_requirement, ppap_doc_applicable, ppap_doc_received,
                requested_name, received_by, purpose_for_testing, dept, request_by, checked_by,
                verified_by, approved_by, rev_doc_no, rev_no, rev_date, rows_data,
                created_at, updated_at
            )
            VALUES (
                @id, @plant_id, @requisition_name, @description, @department, @section, @status,
                @created_by, @created_by_id, @avatar_text, @avatar_bg,
                @new_development, @carv, @running_part, @new_applicator,
                @slip_date, @slip_time, @project_name, @submission_frequency, @part_name, @part_no,
                @product_type, @no_of_cavity, @lot_no, @nos_of_sample, @lot_date,
                @manufacturing_location, @material_name, @material_grade_class,
                @fme_unique_part, @fas_unique_part, @customer_directed_part, @supplier_inspection_report,
                @mtc_received, @part_applicability_matrix_received, @testing_standard_received,
                @testing_method, @jig_fixture_requirement, @ppap_doc_applicable, @ppap_doc_received,
                @requested_name, @received_by, @purpose_for_testing, @dept, @request_by, @checked_by,
                @verified_by, @approved_by, @rev_doc_no, @rev_no, @rev_date, @rows_data,
                GETDATE(), GETDATE()
            );

            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('CREATE', 'EVENT_TEST_REQUISITION', @id, @created_by, @requisition_name, GETDATE());
        `;

        await query(sqlText, {
            id,
            plant_id: plantId,
            requisition_name: data.requisition_name || data.topic || 'Event Test Requisition',
            description: data.description || '',
            department: data.department || data.deptt || 'Quality Assurance (QA)',
            section: data.section || 'QA Testing Lab',
            status: data.status || 'Active',
            created_by: data.created_by || data.createdByName || 'System',
            created_by_id: data.created_by_id || data.createdById || '',
            avatar_text: data.avatar_text || data.avatarText || 'ET',
            avatar_bg: data.avatar_bg || data.avatarBg || 'bg-violet-100 text-violet-700 border-violet-200',
            new_development: data.new_development || data.newDevelopment ? 1 : 0,
            carv: data.carv ? 1 : 0,
            running_part: data.running_part || data.runningPart ? 1 : 0,
            new_applicator: data.new_applicator || data.newApplicator ? 1 : 0,
            slip_date: data.slip_date || data.date || '',
            slip_time: data.slip_time || data.time || '',
            project_name: data.project_name || data.projectName || '',
            submission_frequency: data.submission_frequency || data.submissionFrequency || '',
            part_name: data.part_name || data.partName || '',
            part_no: data.part_no || data.partNo || '',
            product_type: data.product_type || data.productType || '',
            no_of_cavity: data.no_of_cavity || data.noOfCavity || '',
            lot_no: data.lot_no || data.lotNo || '',
            nos_of_sample: data.nos_of_sample || data.nosOfSample || '',
            lot_date: data.lot_date || data.lotDate || '',
            manufacturing_location: data.manufacturing_location || data.manufacturingLocation || '',
            material_name: data.material_name || data.materialName || '',
            material_grade_class: data.material_grade_class || data.materialGradeClass || '',
            fme_unique_part: data.fme_unique_part || data.fmeUniquePart || '',
            fas_unique_part: data.fas_unique_part || data.fasUniquePart || '',
            customer_directed_part: data.customer_directed_part || data.customerDirectedPart || '',
            supplier_inspection_report: data.supplier_inspection_report || data.supplierInspectionReport || '',
            mtc_received: data.mtc_received || data.mtcReceived || '',
            part_applicability_matrix_received: data.part_applicability_matrix_received || data.partApplicabilityMatrixReceived || '',
            testing_standard_received: data.testing_standard_received || data.testingStandardReceived || '',
            testing_method: data.testing_method || data.testingMethod || '',
            jig_fixture_requirement: data.jig_fixture_requirement || data.jigFixtureRequirement || '',
            ppap_doc_applicable: data.ppap_doc_applicable || data.ppapDocApplicable || '',
            ppap_doc_received: data.ppap_doc_received || data.ppapDocReceived || '',
            requested_name: data.requested_name || data.requestedName || '',
            received_by: data.received_by || data.receivedBy || 'Rakesh Sharma',
            purpose_for_testing: data.purpose_for_testing || data.purposeForTesting || '',
            dept: data.dept || data.deptt || data.department || 'Quality Assurance (QA)',
            request_by: data.request_by || data.requestBy || '',
            checked_by: data.checked_by || data.checkedBy || '',
            verified_by: data.verified_by || data.verifiedBy || '',
            approved_by: data.approved_by || data.approvedBy || '',
            rev_doc_no: data.rev_doc_no || 'FRM/QA/087',
            rev_no: data.rev_no || '00',
            rev_date: data.rev_date || '19.1.11',
            rows_data: rowsJson,
        });

        // Insert child rows
        if (rows.length > 0) {
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                await query(`
                    INSERT INTO event_test_rows (requisition_id, s_no, required_test, standard_name, actual, status, remarks, created_at)
                    VALUES (@req_id, @s_no, @required_test, @standard_name, @actual, @status, @remarks, GETDATE());
                `, {
                    req_id: id,
                    s_no: parseInt(r.sNo || (i + 1), 10),
                    required_test: r.requiredTest || '',
                    standard_name: r.standardName || '',
                    actual: r.actual || '',
                    status: r.status || '',
                    remarks: r.remarks || '',
                });
            }
        }

        return await this.getById(id);
    },

    /**
     * Update an existing Event Test Requisition and its test rows.
     */
    async update(id, data) {
        const existing = await this.getById(id);
        if (!existing) return null;

        const rows = Array.isArray(data.rows) ? data.rows : existing.rows || [];
        const rowsJson = JSON.stringify(rows);

        const sqlText = `
            UPDATE event_test_requisitions
            SET 
                requisition_name = @requisition_name,
                description = @description,
                department = @department,
                section = @section,
                status = @status,
                new_development = @new_development,
                carv = @carv,
                running_part = @running_part,
                new_applicator = @new_applicator,
                slip_date = @slip_date,
                slip_time = @slip_time,
                project_name = @project_name,
                submission_frequency = @submission_frequency,
                part_name = @part_name,
                part_no = @part_no,
                product_type = @product_type,
                no_of_cavity = @no_of_cavity,
                lot_no = @lot_no,
                nos_of_sample = @nos_of_sample,
                lot_date = @lot_date,
                manufacturing_location = @manufacturing_location,
                material_name = @material_name,
                material_grade_class = @material_grade_class,
                fme_unique_part = @fme_unique_part,
                fas_unique_part = @fas_unique_part,
                customer_directed_part = @customer_directed_part,
                supplier_inspection_report = @supplier_inspection_report,
                mtc_received = @mtc_received,
                part_applicability_matrix_received = @part_applicability_matrix_received,
                testing_standard_received = @testing_standard_received,
                testing_method = @testing_method,
                jig_fixture_requirement = @jig_fixture_requirement,
                ppap_doc_applicable = @ppap_doc_applicable,
                ppap_doc_received = @ppap_doc_received,
                requested_name = @requested_name,
                received_by = @received_by,
                purpose_for_testing = @purpose_for_testing,
                dept = @dept,
                request_by = @request_by,
                checked_by = @checked_by,
                verified_by = @verified_by,
                approved_by = @approved_by,
                rows_data = @rows_data,
                updated_at = GETDATE()
            WHERE id = @id;

            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('UPDATE', 'EVENT_TEST_REQUISITION', @id, @updated_by, @requisition_name, GETDATE());
        `;

        await query(sqlText, {
            id,
            requisition_name: data.requisition_name !== undefined ? data.requisition_name : existing.requisition_name,
            description: data.description !== undefined ? data.description : existing.description,
            department: data.department !== undefined ? data.department : existing.department,
            section: data.section !== undefined ? data.section : existing.section,
            status: data.status !== undefined ? data.status : existing.status,
            new_development: data.new_development !== undefined ? (data.new_development ? 1 : 0) : existing.new_development,
            carv: data.carv !== undefined ? (data.carv ? 1 : 0) : existing.carv,
            running_part: data.running_part !== undefined ? (data.running_part ? 1 : 0) : existing.running_part,
            new_applicator: data.new_applicator !== undefined ? (data.new_applicator ? 1 : 0) : existing.new_applicator,
            slip_date: data.slip_date !== undefined ? data.slip_date : existing.slip_date,
            slip_time: data.slip_time !== undefined ? data.slip_time : existing.slip_time,
            project_name: data.project_name !== undefined ? data.project_name : existing.project_name,
            submission_frequency: data.submission_frequency !== undefined ? data.submission_frequency : existing.submission_frequency,
            part_name: data.part_name !== undefined ? data.part_name : existing.part_name,
            part_no: data.part_no !== undefined ? data.part_no : existing.part_no,
            product_type: data.product_type !== undefined ? data.product_type : existing.product_type,
            no_of_cavity: data.no_of_cavity !== undefined ? data.no_of_cavity : existing.no_of_cavity,
            lot_no: data.lot_no !== undefined ? data.lot_no : existing.lot_no,
            nos_of_sample: data.nos_of_sample !== undefined ? data.nos_of_sample : existing.nos_of_sample,
            lot_date: data.lot_date !== undefined ? data.lot_date : existing.lot_date,
            manufacturing_location: data.manufacturing_location !== undefined ? data.manufacturing_location : existing.manufacturing_location,
            material_name: data.material_name !== undefined ? data.material_name : existing.material_name,
            material_grade_class: data.material_grade_class !== undefined ? data.material_grade_class : existing.material_grade_class,
            fme_unique_part: data.fme_unique_part !== undefined ? data.fme_unique_part : existing.fme_unique_part,
            fas_unique_part: data.fas_unique_part !== undefined ? data.fas_unique_part : existing.fas_unique_part,
            customer_directed_part: data.customer_directed_part !== undefined ? data.customer_directed_part : existing.customer_directed_part,
            supplier_inspection_report: data.supplier_inspection_report !== undefined ? data.supplier_inspection_report : existing.supplier_inspection_report,
            mtc_received: data.mtc_received !== undefined ? data.mtc_received : existing.mtc_received,
            part_applicability_matrix_received: data.part_applicability_matrix_received !== undefined ? data.part_applicability_matrix_received : existing.part_applicability_matrix_received,
            testing_standard_received: data.testing_standard_received !== undefined ? data.testing_standard_received : existing.testing_standard_received,
            testing_method: data.testing_method !== undefined ? data.testing_method : existing.testing_method,
            jig_fixture_requirement: data.jig_fixture_requirement !== undefined ? data.jig_fixture_requirement : existing.jig_fixture_requirement,
            ppap_doc_applicable: data.ppap_doc_applicable !== undefined ? data.ppap_doc_applicable : existing.ppap_doc_applicable,
            ppap_doc_received: data.ppap_doc_received !== undefined ? data.ppap_doc_received : existing.ppap_doc_received,
            requested_name: data.requested_name !== undefined ? data.requested_name : existing.requested_name,
            received_by: data.received_by !== undefined ? data.received_by : existing.received_by,
            purpose_for_testing: data.purpose_for_testing !== undefined ? data.purpose_for_testing : existing.purpose_for_testing,
            dept: data.dept !== undefined ? data.dept : existing.dept,
            request_by: data.request_by !== undefined ? data.request_by : existing.request_by,
            checked_by: data.checked_by !== undefined ? data.checked_by : existing.checked_by,
            verified_by: data.verified_by !== undefined ? data.verified_by : existing.verified_by,
            approved_by: data.approved_by !== undefined ? data.approved_by : existing.approved_by,
            rows_data: rowsJson,
            updated_by: data.updated_by || data.created_by || 'System',
        });

        // Re-sync child rows if rows were provided
        if (Array.isArray(data.rows)) {
            await query(`DELETE FROM event_test_rows WHERE requisition_id = @id;`, { id });
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                await query(`
                    INSERT INTO event_test_rows (requisition_id, s_no, required_test, standard_name, actual, status, remarks, created_at)
                    VALUES (@req_id, @s_no, @required_test, @standard_name, @actual, @status, @remarks, GETDATE());
                `, {
                    req_id: id,
                    s_no: parseInt(r.sNo || (i + 1), 10),
                    required_test: r.requiredTest || '',
                    standard_name: r.standardName || '',
                    actual: r.actual || '',
                    status: r.status || '',
                    remarks: r.remarks || '',
                });
            }
        }

        return await this.getById(id);
    },

    /**
     * Delete an Event Test Requisition.
     */
    async delete(id, deletedBy = 'System') {
        const existing = await this.getById(id);
        if (!existing) return false;

        await query(`DELETE FROM event_test_requisitions WHERE id = @id;`, { id });
        await query(`
            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('DELETE', 'EVENT_TEST_REQUISITION', @id, @deleted_by, @details, GETDATE());
        `, {
            id,
            deleted_by: deletedBy,
            details: `Deleted Event Test Requisition: ${existing.requisition_name}`,
        });

        return true;
    }
};

export default EventTestModel;

