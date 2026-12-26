/**
 * Event Test Requisition Model & Data Access
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 * Form: Requisition slip for QA Lab
 */

import { query } from '../../db/requisition/db.js';
import {
    parseApprovalDetails,
    resolvePersistedApproval,
    resolveCompletionStatus,
} from './approvalHelpers.js';
import { addMachineToRow, decodeFileCell, encodeFileCell } from './sheetCellHelpers.js';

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
        } else if (plant_name && plant_name !== 'All Units' && plant_name.toLowerCase() !== 'all') {
            whereClauses.push('(LOWER(p.name) = LOWER(@plant_name) OR LOWER(p.code) = LOWER(@plant_name))');
            params.plant_name = plant_name.trim();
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

        return records.map((r, idx) => {
            let rows = [];
            if (r.rows_data) {
                try {
                    rows = JSON.parse(r.rows_data);
                } catch (e) {
                    rows = [];
                }
            }

            const isNewDev = Boolean(r.new_development);
            const isCarv = Boolean(r.carv);
            const isRunningPart = Boolean(r.running_part);
            const isNewApplicator = Boolean(r.new_applicator);
            const parsedApproval = parseApprovalDetails(r.approved_by, r.status);
            const completionStatus = resolveCompletionStatus({ payload: r });

            let eventTrigger = 'New Development';
            if (isNewApplicator) eventTrigger = 'New Applicator';
            else if (isCarv) eventTrigger = 'CARV';
            else if (isRunningPart) eventTrigger = 'Running Part';

            return {
                ...r,
                sNo: idx + 1,
                topic: r.requisition_name,
                requisitionName: r.requisition_name,
                unit: r.plant_name,
                plantName: r.plant_name,
                plantCode: r.plant_code,
                requisitionType: 'Event Test Requisition',
                eventTrigger,
                completionStatus,
                approvedBy: r.approved_by || '',
                approvalStatus: parsedApproval.approvalStatus || 'Pending',
                approvalName: parsedApproval.approvalName,
                approvalDate: parsedApproval.approvalDate,
                rejectionReason: parsedApproval.rejectionReason,
                date: r.slip_date || (r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''),
                time: r.slip_time || '',
                createdByName: r.created_by,
                createdById: r.created_by_id,
                avatarText: r.avatar_text || (r.created_by ? r.created_by.slice(0, 2).toUpperCase() : 'ET'),
                avatarBg: r.avatar_bg || 'bg-violet-100 text-violet-700 border-violet-200',
                new_development: isNewDev,
                carv: isCarv,
                running_part: isRunningPart,
                new_applicator: isNewApplicator,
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

        let parsedJsonRows = [];
        if (record.rows_data) {
            try {
                parsedJsonRows = JSON.parse(record.rows_data);
            } catch (e) {
                parsedJsonRows = [];
            }
        }

        let rows = rowsResult.recordset || [];
        if (rows.length === 0 && parsedJsonRows.length > 0) {
            rows = parsedJsonRows;
        }

        const testRows = rows.map((row, idx) => ({
            id: row.id,
            sNo: String(row.s_no || row.sNo || (idx + 1)),
            requiredTest: row.required_test !== undefined ? row.required_test : (row.requiredTest || ''),
            standardName: row.standard_name !== undefined ? row.standard_name : (row.standardName || ''),
            actual: row.actual !== undefined ? row.actual : '',
            status: row.status !== undefined ? row.status : '',
            machineName: row.machineName !== undefined ? row.machineName : (parsedJsonRows[idx]?.machineName || ''),
            remarks: row.remarks !== undefined ? row.remarks : '',
        }));

        while (testRows.length < 5) {
            const nextIdx = testRows.length + 1;
            testRows.push({
                sNo: `${nextIdx}`,
                requiredTest: '',
                standardName: '',
                actual: '',
                status: '',
                machineName: '',
                remarks: '',
            });
        }

        const isNewDev = Boolean(record.new_development);
        const isCarv = Boolean(record.carv);
        const isRunningPart = Boolean(record.running_part);
        const isNewApplicator = Boolean(record.new_applicator);

        let eventTrigger = 'New Development';
        if (isNewApplicator) eventTrigger = 'New Applicator';
        else if (isCarv) eventTrigger = 'CARV';
        else if (isRunningPart) eventTrigger = 'Running Part';

        const parsedApproval = parseApprovalDetails(record.approved_by, record.status);
        const completionStatus = resolveCompletionStatus({ payload: record });

        const formData = {
            date: record.slip_date || '',
            time: record.slip_time || '',
            newDevelopment: isNewDev,
            carv: isCarv,
            runningPart: isRunningPart,
            newApplicator: isNewApplicator,
            projectName: record.project_name || '',
            submissionFrequency: record.submission_frequency || '',
            partName: record.part_name || '',
            partNo: record.part_no || '',
            productType: record.product_type || '',
            noOfCavity: record.no_of_cavity || '',
            lotNo: record.lot_no || '',
            nosOfSample: record.nos_of_sample || '',
            lotDate: record.lot_date || '',
            manufacturingLocation: record.manufacturing_location || '',
            materialName: record.material_name || '',
            materialGradeClass: record.material_grade_class || '',
            fmeUniquePart: record.fme_unique_part || '',
            fasUniquePart: record.fas_unique_part || '',
            customerDirectedPart: record.customer_directed_part || '',
            supplierInspectionReport: decodeFileCell(record.supplier_inspection_report, record.supplier_inspection_report_files),
            mtcReceived: record.mtc_received || '',
            partApplicabilityMatrixReceived: record.part_applicability_matrix_received || '',
            testingStandardReceived: record.testing_standard_received || '',
            testingMethod: decodeFileCell(record.testing_method, record.testing_method_files),
            jigFixtureRequirement: record.jig_fixture_requirement || '',
            ppapDocApplicable: record.ppap_doc_applicable || '',
            ppapDocReceived: record.ppap_doc_received || '',
            requestedName: record.requested_name || '',
            receivedBy: record.received_by || 'Rakesh Sharma',
            receivedByDecision: record.received_by_decision || '',
            purposeForTesting: record.purpose_for_testing || '',
            deptt: record.dept || record.department || '',
            requestBy: record.request_by || '',
            checkedBy: record.checked_by || '',
            verifiedBy: record.verified_by || '',
            approvedBy: record.approved_by || '',
            approvalStatus: parsedApproval.approvalStatus,
            approvalName: parsedApproval.approvalName,
            approvalDate: parsedApproval.approvalDate,
            rejectionReason: parsedApproval.rejectionReason,
            completionStatus,
            revDocNo: record.rev_doc_no || 'FRM/QA/087',
            revNo: record.rev_no || '00',
            revDate: record.rev_date || '19.1.11',
        };

        return {
            ...record,
            topic: record.requisition_name,
            requisitionName: record.requisition_name,
            unit: record.plant_name,
            plantName: record.plant_name,
            plantCode: record.plant_code,
            requisitionType: 'Event Test Requisition',
            completionStatus,
            eventTrigger,
            date: record.slip_date || '',
            createdByName: record.created_by,
            createdById: record.created_by_id,
            avatarText: record.avatar_text || 'ET',
            avatarBg: record.avatar_bg || 'bg-violet-100 text-violet-700 border-violet-200',
            new_development: isNewDev,
            carv: isCarv,
            running_part: isRunningPart,
            new_applicator: isNewApplicator,
            formData,
            rows: testRows,
        };
    },

    /**
     * Create a new Event Test Requisition and its test rows.
     */
    async create(data) {
        const id = data.id || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const formData = data.formData || {};
        const rows = Array.isArray(data.rows) ? data.rows : [];
        const rowsJson = JSON.stringify(rows);
        const supplierReport = encodeFileCell(formData.supplierInspectionReport || data.supplier_inspection_report || data.supplierInspectionReport);
        const testingMethod = encodeFileCell(formData.testingMethod || data.testing_method || data.testingMethod);
        const { approvedBy: resolvedCreateApprovedBy, status: resolvedCreateStatus } = resolvePersistedApproval({ payload: data, formData });

        // Resolve plant_id
        let plantId = data.plant_id || data.plantId;
        const pName = data.plant_name || data.plantName || data.plant || data.unit;
        if (!plantId && pName) {
            const plantRes = await query(`SELECT id FROM plants WHERE UPPER(name) = UPPER(@name);`, { name: pName });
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
                received_by_decision, supplier_inspection_report_files, testing_method_files,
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
                @received_by_decision, @supplier_inspection_report_files, @testing_method_files,
                GETDATE(), GETDATE()
            );

            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('CREATE', 'EVENT_TEST_REQUISITION', @id, @created_by, @requisition_name, GETDATE());
        `;

        await query(sqlText, {
            id,
            plant_id: plantId,
            requisition_name: data.requisition_name || data.requisitionName || data.topic || 'Event Test Requisition',
            description: data.description || '',
            department: data.department || formData.deptt || data.deptt || '',
            section: data.section || '',
            status: resolvedCreateStatus,
            created_by: data.created_by || data.createdByName || 'Authorized User',
            created_by_id: data.created_by_id || data.createdById || 'USER',
            avatar_text: data.avatar_text || data.avatarText || ((data.created_by || data.createdByName || 'ET').slice(0, 2).toUpperCase()),
            avatar_bg: data.avatar_bg || data.avatarBg || 'bg-violet-100 text-violet-700 border-violet-200',
            new_development: (formData.newDevelopment !== undefined ? formData.newDevelopment : (data.new_development || data.newDevelopment)) ? 1 : 0,
            carv: (formData.carv !== undefined ? formData.carv : data.carv) ? 1 : 0,
            running_part: (formData.runningPart !== undefined ? formData.runningPart : (data.running_part || data.runningPart)) ? 1 : 0,
            new_applicator: (formData.newApplicator !== undefined ? formData.newApplicator : (data.new_applicator || data.newApplicator)) ? 1 : 0,
            slip_date: formData.date || data.slip_date || data.date || '',
            slip_time: formData.time || data.slip_time || data.time || '',
            project_name: formData.projectName || data.project_name || data.projectName || '',
            submission_frequency: formData.submissionFrequency || data.submission_frequency || data.submissionFrequency || '',
            part_name: formData.partName || data.part_name || data.partName || '',
            part_no: formData.partNo || data.part_no || data.partNo || '',
            product_type: formData.productType || data.product_type || data.productType || '',
            no_of_cavity: formData.noOfCavity || data.no_of_cavity || data.noOfCavity || '',
            lot_no: formData.lotNo || data.lot_no || data.lotNo || '',
            nos_of_sample: formData.nosOfSample || data.nos_of_sample || data.nosOfSample || '',
            lot_date: formData.lotDate || data.lot_date || data.lotDate || '',
            manufacturing_location: formData.manufacturingLocation || data.manufacturing_location || data.manufacturingLocation || '',
            material_name: formData.materialName || data.material_name || data.materialName || '',
            material_grade_class: formData.materialGradeClass || data.material_grade_class || data.materialGradeClass || '',
            fme_unique_part: formData.fmeUniquePart || data.fme_unique_part || data.fmeUniquePart || '',
            fas_unique_part: formData.fasUniquePart || data.fas_unique_part || data.fasUniquePart || '',
            customer_directed_part: formData.customerDirectedPart || data.customer_directed_part || data.customerDirectedPart || '',
            supplier_inspection_report: supplierReport.text,
            supplier_inspection_report_files: supplierReport.files,
            mtc_received: formData.mtcReceived || data.mtc_received || data.mtcReceived || '',
            part_applicability_matrix_received: formData.partApplicabilityMatrixReceived || data.part_applicability_matrix_received || data.partApplicabilityMatrixReceived || '',
            testing_standard_received: formData.testingStandardReceived || data.testing_standard_received || data.testingStandardReceived || '',
            testing_method: testingMethod.text,
            testing_method_files: testingMethod.files,
            jig_fixture_requirement: formData.jigFixtureRequirement || data.jig_fixture_requirement || data.jigFixtureRequirement || '',
            ppap_doc_applicable: formData.ppapDocApplicable || data.ppap_doc_applicable || data.ppapDocApplicable || '',
            ppap_doc_received: formData.ppapDocReceived || data.ppap_doc_received || data.ppapDocReceived || '',
            requested_name: formData.requestedName || data.requested_name || data.requestedName || '',
            received_by: formData.receivedBy || data.received_by || data.receivedBy || 'Rakesh Sharma',
            received_by_decision: formData.receivedByDecision || '',
            purpose_for_testing: formData.purposeForTesting || data.purpose_for_testing || data.purposeForTesting || '',
            dept: formData.deptt || data.dept || data.deptt || data.department || 'Quality Assurance (QA)',
            request_by: formData.requestBy || data.request_by || data.requestBy || '',
            checked_by: formData.checkedBy || data.checked_by || data.checkedBy || '',
            verified_by: formData.verifiedBy || data.verified_by || data.verifiedBy || '',
            approved_by: resolvedCreateApprovedBy,
            rev_doc_no: formData.revDocNo || data.rev_doc_no || 'FRM/QA/087',
            rev_no: formData.revNo || data.rev_no || '00',
            rev_date: formData.revDate || data.rev_date || '19.1.11',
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
                    s_no: parseInt(r.sNo || r.s_no || (i + 1), 10),
                    required_test: r.requiredTest || r.required_test || '',
                    standard_name: r.standardName || r.standard_name || '',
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
        if (resolveCompletionStatus({ payload: existing, formData: existing.formData }) === 'Complete') {
            return { blockedComplete: true };
        }

        const formData = data.formData || {};
        const rows = Array.isArray(data.rows) ? data.rows : existing.rows || [];
        const rowsJson = JSON.stringify(rows);
        const supplierReport = encodeFileCell(
            formData.supplierInspectionReport ?? data.supplier_inspection_report ?? existing.formData.supplierInspectionReport
        );
        const testingMethod = encodeFileCell(formData.testingMethod ?? data.testing_method ?? existing.formData.testingMethod);
        const { approvedBy: resolvedUpdateApprovedBy, status: resolvedUpdateStatus } = resolvePersistedApproval({ payload: data, formData, existing });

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
                supplier_inspection_report_files = @supplier_inspection_report_files,
                mtc_received = @mtc_received,
                part_applicability_matrix_received = @part_applicability_matrix_received,
                testing_standard_received = @testing_standard_received,
                testing_method = @testing_method,
                testing_method_files = @testing_method_files,
                jig_fixture_requirement = @jig_fixture_requirement,
                ppap_doc_applicable = @ppap_doc_applicable,
                ppap_doc_received = @ppap_doc_received,
                requested_name = @requested_name,
                received_by = @received_by,
                received_by_decision = @received_by_decision,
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
            requisition_name: data.requisition_name !== undefined ? data.requisition_name : (data.requisitionName || data.topic || existing.requisition_name),
            description: data.description !== undefined ? data.description : existing.description,
            department: data.department || formData.deptt || existing.department,
            section: data.section !== undefined ? data.section : existing.section,
            status: resolvedUpdateStatus,
            new_development: formData.newDevelopment !== undefined ? (formData.newDevelopment ? 1 : 0) : (data.new_development !== undefined ? (data.new_development ? 1 : 0) : existing.new_development),
            carv: formData.carv !== undefined ? (formData.carv ? 1 : 0) : (data.carv !== undefined ? (data.carv ? 1 : 0) : existing.carv),
            running_part: formData.runningPart !== undefined ? (formData.runningPart ? 1 : 0) : (data.running_part !== undefined ? (data.running_part ? 1 : 0) : existing.running_part),
            new_applicator: formData.newApplicator !== undefined ? (formData.newApplicator ? 1 : 0) : (data.new_applicator !== undefined ? (data.new_applicator ? 1 : 0) : existing.new_applicator),
            slip_date: formData.date !== undefined ? formData.date : (data.slip_date !== undefined ? data.slip_date : existing.slip_date),
            slip_time: formData.time !== undefined ? formData.time : (data.slip_time !== undefined ? data.slip_time : existing.slip_time),
            project_name: formData.projectName !== undefined ? formData.projectName : (data.project_name !== undefined ? data.project_name : existing.project_name),
            submission_frequency: formData.submissionFrequency !== undefined ? formData.submissionFrequency : (data.submission_frequency !== undefined ? data.submission_frequency : existing.submission_frequency),
            part_name: formData.partName !== undefined ? formData.partName : (data.part_name !== undefined ? data.part_name : existing.part_name),
            part_no: formData.partNo !== undefined ? formData.partNo : (data.part_no !== undefined ? data.part_no : existing.part_no),
            product_type: formData.productType !== undefined ? formData.productType : (data.product_type !== undefined ? data.product_type : existing.product_type),
            no_of_cavity: formData.noOfCavity !== undefined ? formData.noOfCavity : (data.no_of_cavity !== undefined ? data.no_of_cavity : existing.no_of_cavity),
            lot_no: formData.lotNo !== undefined ? formData.lotNo : (data.lot_no !== undefined ? data.lot_no : existing.lot_no),
            nos_of_sample: formData.nosOfSample !== undefined ? formData.nosOfSample : (data.nos_of_sample !== undefined ? data.nos_of_sample : existing.nos_of_sample),
            lot_date: formData.lotDate !== undefined ? formData.lotDate : (data.lot_date !== undefined ? data.lot_date : existing.lot_date),
            manufacturing_location: formData.manufacturingLocation !== undefined ? formData.manufacturingLocation : (data.manufacturing_location !== undefined ? data.manufacturing_location : existing.manufacturing_location),
            material_name: formData.materialName !== undefined ? formData.materialName : (data.material_name !== undefined ? data.material_name : existing.material_name),
            material_grade_class: formData.materialGradeClass !== undefined ? formData.materialGradeClass : (data.material_grade_class !== undefined ? data.material_grade_class : existing.material_grade_class),
            fme_unique_part: formData.fmeUniquePart !== undefined ? formData.fmeUniquePart : (data.fme_unique_part !== undefined ? data.fme_unique_part : existing.fme_unique_part),
            fas_unique_part: formData.fasUniquePart !== undefined ? formData.fasUniquePart : (data.fas_unique_part !== undefined ? data.fas_unique_part : existing.fas_unique_part),
            customer_directed_part: formData.customerDirectedPart !== undefined ? formData.customerDirectedPart : (data.customer_directed_part !== undefined ? data.customer_directed_part : existing.customer_directed_part),
            supplier_inspection_report: supplierReport.text,
            supplier_inspection_report_files: supplierReport.files,
            mtc_received: formData.mtcReceived !== undefined ? formData.mtcReceived : (data.mtc_received !== undefined ? data.mtc_received : existing.mtc_received),
            part_applicability_matrix_received: formData.partApplicabilityMatrixReceived !== undefined ? formData.partApplicabilityMatrixReceived : (data.part_applicability_matrix_received !== undefined ? data.part_applicability_matrix_received : existing.part_applicability_matrix_received),
            testing_standard_received: formData.testingStandardReceived !== undefined ? formData.testingStandardReceived : (data.testing_standard_received !== undefined ? data.testing_standard_received : existing.testing_standard_received),
            testing_method: testingMethod.text,
            testing_method_files: testingMethod.files,
            jig_fixture_requirement: formData.jigFixtureRequirement !== undefined ? formData.jigFixtureRequirement : (data.jig_fixture_requirement !== undefined ? data.jig_fixture_requirement : existing.jig_fixture_requirement),
            ppap_doc_applicable: formData.ppapDocApplicable !== undefined ? formData.ppapDocApplicable : (data.ppap_doc_applicable !== undefined ? data.ppap_doc_applicable : existing.ppap_doc_applicable),
            ppap_doc_received: formData.ppapDocReceived !== undefined ? formData.ppapDocReceived : (data.ppap_doc_received !== undefined ? data.ppap_doc_received : existing.ppap_doc_received),
            requested_name: formData.requestedName !== undefined ? formData.requestedName : (data.requested_name !== undefined ? data.requested_name : existing.requested_name),
            received_by: formData.receivedBy !== undefined ? formData.receivedBy : (data.received_by !== undefined ? data.received_by : existing.received_by),
            received_by_decision: formData.receivedByDecision ?? existing.received_by_decision ?? '',
            purpose_for_testing: formData.purposeForTesting !== undefined ? formData.purposeForTesting : (data.purpose_for_testing !== undefined ? data.purpose_for_testing : existing.purpose_for_testing),
            dept: formData.deptt !== undefined ? formData.deptt : (data.dept !== undefined ? data.dept : (data.deptt !== undefined ? data.deptt : (data.department !== undefined ? data.department : existing.dept))),
            request_by: formData.requestBy !== undefined ? formData.requestBy : (data.request_by !== undefined ? data.request_by : existing.request_by),
            checked_by: formData.checkedBy !== undefined ? formData.checkedBy : (data.checked_by !== undefined ? data.checked_by : existing.checked_by),
            verified_by: formData.verifiedBy !== undefined ? formData.verifiedBy : (data.verified_by !== undefined ? data.verified_by : existing.verified_by),
            approved_by: resolvedUpdateApprovedBy,
            rows_data: rowsJson,
            updated_by: data.updated_by || data.updatedBy || data.created_by || 'System',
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
                    s_no: parseInt(r.sNo || r.s_no || (i + 1), 10),
                    required_test: r.requiredTest || r.required_test || '',
                    standard_name: r.standardName || r.standard_name || '',
                    actual: r.actual || '',
                    status: r.status || '',
                    remarks: r.remarks || '',
                });
            }
        }

        return await this.getById(id);
    },

    /**
     * Adds a machine to one row (see addMachineToRow). Null when the requisition does not exist.
     */
    async addRowMachine(id, sNo, machineName) {
        const existing = await this.getById(id);
        if (!existing) return null;
        if (existing.completionStatus === 'Complete') return { blockedComplete: true };
        return addMachineToRow('event', id, sNo, machineName, (recordId) => this.getById(recordId));
    },

    /**
     * Delete an Event Test Requisition.
     */
    async delete(id, deletedBy = 'System') {
        const existing = await this.getById(id);
        if (!existing) return false;
        if (resolveCompletionStatus({ payload: existing, formData: existing.formData }) === 'Complete') {
            return { blockedComplete: true };
        }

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

