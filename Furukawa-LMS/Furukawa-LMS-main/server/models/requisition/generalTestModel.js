/**
 * General Test Requisition Model & Data Access
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 * Schema Table: dbo.general_test_requisitions & dbo.general_test_rows
 * Form: Q.A. LAB REQUISITION SLIP
 */

import { query } from '../../db/requisition/db.js';
import {
    parseApprovalDetails,
    resolvePersistedApproval,
    resolveCompletionStatus,
} from './approvalHelpers.js';
import { addMachineToRow } from './sheetCellHelpers.js';

export const GeneralTestModel = {
    /**
     * Retrieve paginated General Test Requisitions with filtering.
     * Default plant: 'Bawal'
     * Default requisitionType: 'General Test Requisition'
     * 
     * @param {Object} options
     * @param {string} [options.plant='Bawal'] - Plant name or 'All Units'
     * @param {string} [options.requisitionType='General Test Requisition'] - Requisition type
     * @param {string} [options.department] - Department filter
     * @param {string} [options.search] - Search keyword (name, description, part, creator)
     * @param {string} [options.status] - Status filter (Active, Completed, etc.)
     * @param {number} [options.page=1] - Page number (1-based)
     * @param {number} [options.limit=10] - Number of items per page
     */
    async getPaginated({
        plant = 'Bawal',
        requisitionType = 'General Test Requisition',
        department,
        search,
        status,
        page = 1,
        limit = 10,
    } = {}) {
        // Normalize page and limit
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
        const offset = (pageNum - 1) * limitNum;

        // Effective filter defaults
        const effectivePlant = (plant && plant.trim() !== '') ? plant.trim() : 'Bawal';
        const effectiveType = (requisitionType && requisitionType.trim() !== '') ? requisitionType.trim() : 'General Test Requisition';

        let whereClauses = [];
        let params = {
            limit: limitNum,
            offset: offset,
        };

        // 1. Plant filter (Default is 'Bawal', bypassed if 'All Units' or 'all')
        if (effectivePlant.toLowerCase() !== 'all units' && effectivePlant.toLowerCase() !== 'all') {
            whereClauses.push('(LOWER(p.name) = LOWER(@plant) OR LOWER(p.code) = LOWER(@plant))');
            params.plant = effectivePlant;
        }

        // 2. Department filter
        if (department && department !== 'All Departments') {
            whereClauses.push('LOWER(g.department) = LOWER(@department)');
            params.department = department.trim();
        }

        // 3. Status filter
        if (status) {
            whereClauses.push('LOWER(g.status) = LOWER(@status)');
            params.status = status.trim();
        }

        // 4. Search keyword filter
        if (search && search.trim() !== '') {
            whereClauses.push(`(
                g.requisition_name LIKE @search OR 
                g.description LIKE @search OR 
                g.part_name LIKE @search OR 
                g.part_no LIKE @search OR 
                g.created_by LIKE @search OR
                g.section LIKE @search
            )`);
            params.search = `%${search.trim()}%`;
        }

        const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

        // Count total matching records
        const countSql = `
            SELECT COUNT(*) AS total
            FROM general_test_requisitions g
            INNER JOIN plants p ON g.plant_id = p.id
            ${whereSql};
        `;
        const countRes = await query(countSql, params);
        const total = countRes.recordset && countRes.recordset[0] ? countRes.recordset[0].total : 0;

        // Query paginated items
        const dataSql = `
            SELECT 
                g.id,
                g.plant_id AS plantId,
                p.name AS plantName,
                p.code AS plantCode,
                'General Test Requisition' AS requisitionType,
                g.requisition_name AS requisitionName,
                g.requisition_name AS topic,
                g.description,
                g.department,
                g.section,
                g.status,
                g.approved_by AS approvedBy,
                COALESCE(g.slip_date, CONVERT(NVARCHAR(30), g.created_at, 106)) AS date,
                g.slip_date AS slipDate,
                g.slip_time AS slipTime,
                g.created_by AS createdBy,
                g.created_by AS createdByName,
                g.created_by_id AS createdById,
                COALESCE(g.avatar_text, 'JD') AS avatarText,
                COALESCE(g.avatar_bg, 'bg-blue-100 text-blue-700 border-blue-200') AS avatarBg,
                g.project_name AS projectName,
                g.part_name AS partName,
                g.part_no AS partNo,
                g.created_at AS createdAt,
                g.updated_at AS updatedAt
            FROM general_test_requisitions g
            INNER JOIN plants p ON g.plant_id = p.id
            ${whereSql}
            ORDER BY g.created_at DESC
            OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
        `;

        const dataRes = await query(dataSql, params);
        const rawItems = dataRes.recordset || [];

        // Add 1-based sequential sNo and parsed approval status for client display
        const items = rawItems.map((item, idx) => {
            const parsedApproval = parseApprovalDetails(item.approvedBy, item.status);
            const completionStatus = resolveCompletionStatus({ payload: item });
            return {
                sNo: offset + idx + 1,
                ...item,
                completionStatus,
                approvalStatus: parsedApproval.approvalStatus || 'Pending',
                approvalName: parsedApproval.approvalName,
                approvalDate: parsedApproval.approvalDate,
                rejectionReason: parsedApproval.rejectionReason,
            };
        });

        const totalPages = Math.ceil(total / limitNum) || 1;

        return {
            items,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                totalPages,
                hasNextPage: pageNum < totalPages,
                hasPrevPage: pageNum > 1,
            },
            appliedFilters: {
                plant: effectivePlant,
                requisitionType: effectiveType,
                department: department || null,
                search: search || null,
                status: status || null,
            }
        };
    },

    /**
     * Retrieve a specific General Test Requisition form by ID with complete form fields and test rows.
     * Triggered when a user clicks the requisition action button (view/edit).
     * 
     * @param {string} id - Requisition unique ID
     */
    async getById(id) {
        const sqlText = `
            SELECT 
                g.*,
                p.name AS plant_name,
                p.code AS plant_code
            FROM general_test_requisitions g
            INNER JOIN plants p ON g.plant_id = p.id
            WHERE g.id = @id;
        `;

        const result = await query(sqlText, { id });
        if (!result.recordset || result.recordset.length === 0) {
            return null;
        }

        const r = result.recordset[0];

        // Fetch normalized child test rows from dbo.general_test_rows
        const rowsResult = await query(
            `SELECT id, s_no AS sNo, characteristics, specified, actual, status, remarks 
             FROM general_test_rows 
             WHERE requisition_id = @id 
             ORDER BY s_no ASC;`,
            { id }
        );

        let parsedJsonRows = [];
        if (r.rows_data) {
            try {
                parsedJsonRows = JSON.parse(r.rows_data);
            } catch (e) {
                parsedJsonRows = [];
            }
        }

        let testRows = rowsResult.recordset || [];
        if (testRows.length > 0 && Array.isArray(parsedJsonRows) && parsedJsonRows.length > 0) {
            testRows = testRows.map((row, idx) => ({
                ...row,
                machineName: row.machineName || parsedJsonRows[idx]?.machineName || '',
            }));
        }

        // Fallback to cached rows_data if general_test_rows has no rows
        if (testRows.length === 0 && parsedJsonRows.length > 0) {
            testRows = parsedJsonRows;
        }

        // Ensure at least 5 rows for UI layout standard
        while (testRows.length < 5) {
            const nextIdx = testRows.length + 1;
            testRows.push({
                sNo: `${nextIdx}`,
                characteristics: '',
                specified: '',
                actual: '',
                status: '',
                machineName: '',
                remarks: '',
            });
        }

        const parsedApproval = parseApprovalDetails(r.approved_by, r.status);
        const completionStatus = resolveCompletionStatus({ payload: { status: r.status } });

        // Return structured format matching both frontend QA slip (Image 2) and dashboard table
        return {
            id: r.id,
            requisitionName: r.requisition_name,
            topic: r.requisition_name,
            description: r.description || '',
            department: r.department,
            section: r.section,
            plantId: r.plant_id,
            plantName: r.plant_name,
            plantCode: r.plant_code,
            requisitionType: 'General Test Requisition',
            status: r.status,
            completionStatus,
            date: r.slip_date || '',
            createdByName: r.created_by,
            createdById: r.created_by_id,
            avatarText: r.avatar_text || 'GT',
            avatarBg: r.avatar_bg || 'bg-blue-100 text-blue-700 border-blue-200',
            createdAt: r.created_at,
            updatedAt: r.updated_at,

            // Slip Form Data (Q.A. LAB REQUISITION SLIP)
            formData: {
                date: r.slip_date || '',
                time: r.slip_time || '',
                projectName: r.project_name || '',
                submissionFrequency: r.submission_frequency || '',
                partName: r.part_name || '',
                partNo: r.part_no || '',
                productType: r.product_type || '',
                lotNo: r.lot_no || '',
                nosOfSample: r.nos_of_sample || '',
                requestedName: r.requested_name || '',
                receivedBy: r.received_by || 'Rakesh Sharma',
                receivedByDecision: r.received_by_decision || '',
                purpose: r.purpose || '',
                deptt: r.dept || r.department || '',
                requestBy: r.request_by || '',
                approvedBy: r.approved_by || '',
                approvalStatus: parsedApproval.approvalStatus,
                approvalName: parsedApproval.approvalName,
                approvalDate: parsedApproval.approvalDate,
                rejectionReason: parsedApproval.rejectionReason,
                completionStatus,
                revDocNo: r.rev_doc_no || 'FRM/QA/087',
                revNo: r.rev_no || '00',
                revDate: r.rev_date || '19.1.11',
            },

            // Test line items
            rows: testRows,
        };
    },

    /**
     * Create a new General Test Requisition and its test rows.
     * Supports both modal creation ("Add New Requisition") and full QA slip submissions.
     */
    async create(payload) {
        const id = payload.id || `gen-${Date.now()}-${Math.random().toString(36).substr(2, 7)}`;
        const formData = payload.formData || {};
        const rows = Array.isArray(payload.rows) ? payload.rows : [];

        // Resolve plant ID (default to Bawal)
        let plantId = payload.plantId || payload.plant_id;
        if (!plantId) {
            const plantName = payload.plantName || payload.plant || 'Bawal';
            const plantRes = await query(`SELECT TOP 1 id FROM plants WHERE LOWER(name) = LOWER(@plantName);`, { plantName });
            if (plantRes.recordset && plantRes.recordset[0]) {
                plantId = plantRes.recordset[0].id;
            } else {
                plantId = 1; // Default Bawal plant ID
            }
        }

        const requisitionName = payload.requisitionName || payload.requisition_name || payload.topic || 'General Test Requisition';
        const description = payload.description || '';
        const department = payload.department || formData.deptt || '';
        const section = payload.section || '';
        const createdBy = payload.createdBy || payload.createdByName || payload.created_by || 'Authorized User';
        const createdById = payload.createdById || payload.created_by_id || 'USER';
        const avatarText = payload.avatarText || (createdBy.slice(0, 2).toUpperCase() || 'GT');
        const avatarBg = payload.avatarBg || 'bg-blue-100 text-blue-700 border-blue-200';

        const slipDate = formData.date || payload.date || payload.slip_date || '';
        const slipTime = formData.time || payload.time || payload.slip_time || '';
        const projectName = formData.projectName || payload.projectName || payload.project_name || '';
        const submissionFrequency = formData.submissionFrequency || payload.submissionFrequency || payload.submission_frequency || '';
        const partName = formData.partName || payload.partName || payload.part_name || '';
        const partNo = formData.partNo || payload.partNo || payload.part_no || '';
        const productType = formData.productType || payload.productType || payload.product_type || '';
        const lotNo = formData.lotNo || payload.lotNo || payload.lot_no || '';
        const nosOfSample = formData.nosOfSample || payload.nosOfSample || payload.nos_of_sample || '';
        const requestedName = formData.requestedName || payload.requestedName || payload.requested_name || '';
        const receivedBy = formData.receivedBy || payload.receivedBy || payload.received_by || 'Rakesh Sharma';
        const receivedByDecision = formData.receivedByDecision || '';
        const purpose = formData.purpose || payload.purpose || '';
        const dept = formData.deptt || payload.dept || department;
        const requestBy = formData.requestBy || payload.requestBy || payload.request_by || '';
        const { approvedBy, status } = resolvePersistedApproval({ payload, formData });
        const revDocNo = formData.revDocNo || 'FRM/QA/087';
        const revNo = formData.revNo || '00';
        const revDate = formData.revDate || '19.1.11';

        const rowsJson = JSON.stringify(rows);

        const sqlText = `
            INSERT INTO general_test_requisitions (
                id, plant_id, requisition_name, description, department, section, status,
                created_by, created_by_id, avatar_text, avatar_bg,
                slip_date, slip_time, project_name, submission_frequency, part_name, part_no,
                product_type, lot_no, nos_of_sample, requested_name, received_by, received_by_decision, purpose,
                dept, request_by, approved_by, rev_doc_no, rev_no, rev_date, rows_data,
                created_at, updated_at
            )
            VALUES (
                @id, @plantId, @requisitionName, @description, @department, @section, @status,
                @createdBy, @createdById, @avatarText, @avatarBg,
                @slipDate, @slipTime, @projectName, @submissionFrequency, @partName, @partNo,
                @productType, @lotNo, @nosOfSample, @requestedName, @receivedBy, @receivedByDecision, @purpose,
                @dept, @requestBy, @approvedBy, @revDocNo, @revNo, @revDate, @rowsJson,
                GETDATE(), GETDATE()
            );

            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('CREATE', 'GENERAL_TEST_REQUISITION', @id, @createdBy, @requisitionName, GETDATE());
        `;

        await query(sqlText, {
            id,
            plantId,
            requisitionName,
            description,
            department,
            section,
            status,
            createdBy,
            createdById,
            avatarText,
            avatarBg,
            slipDate,
            slipTime,
            projectName,
            submissionFrequency,
            partName,
            partNo,
            productType,
            lotNo,
            nosOfSample,
            requestedName,
            receivedBy,
            receivedByDecision,
            purpose,
            dept,
            requestBy,
            approvedBy,
            revDocNo,
            revNo,
            revDate,
            rowsJson,
        });

        // Insert child rows into dbo.general_test_rows
        if (rows.length > 0) {
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                await query(`
                    INSERT INTO general_test_rows (requisition_id, s_no, characteristics, specified, actual, status, remarks, created_at)
                    VALUES (@reqId, @sNo, @characteristics, @specified, @actual, @status, @remarks, GETDATE());
                `, {
                    reqId: id,
                    sNo: parseInt(r.sNo || (i + 1), 10),
                    characteristics: r.characteristics || '',
                    specified: r.specified || '',
                    actual: r.actual || '',
                    status: r.status || '',
                    remarks: r.remarks || '',
                });
            }
        }

        return await this.getById(id);
    },

    /**
     * Update an existing General Test Requisition and its test rows.
     */
    async update(id, payload) {
        const existing = await this.getById(id);
        if (!existing) return null;
        if (resolveCompletionStatus({ payload: existing, formData: existing.formData }) === 'Complete') {
            return { blockedComplete: true };
        }

        const formData = payload.formData || {};
        const rows = Array.isArray(payload.rows) ? payload.rows : existing.rows;
        const rowsJson = JSON.stringify(rows);

        const requisitionName = payload.requisitionName || payload.requisition_name || payload.topic || existing.requisitionName;
        const description = payload.description !== undefined ? payload.description : existing.description;
        const department = payload.department || formData.deptt || existing.department;
        const section = payload.section || existing.section;
        const { approvedBy, status } = resolvePersistedApproval({ payload, formData, existing });

        const slipDate = formData.date !== undefined ? formData.date : (payload.date || existing.formData.date);
        const slipTime = formData.time !== undefined ? formData.time : (payload.time || existing.formData.time);
        const projectName = formData.projectName !== undefined ? formData.projectName : existing.formData.projectName;
        const submissionFrequency = formData.submissionFrequency !== undefined ? formData.submissionFrequency : existing.formData.submissionFrequency;
        const partName = formData.partName !== undefined ? formData.partName : existing.formData.partName;
        const partNo = formData.partNo !== undefined ? formData.partNo : existing.formData.partNo;
        const productType = formData.productType !== undefined ? formData.productType : existing.formData.productType;
        const lotNo = formData.lotNo !== undefined ? formData.lotNo : existing.formData.lotNo;
        const nosOfSample = formData.nosOfSample !== undefined ? formData.nosOfSample : existing.formData.nosOfSample;
        const requestedName = formData.requestedName !== undefined ? formData.requestedName : existing.formData.requestedName;
        const receivedBy = formData.receivedBy !== undefined ? formData.receivedBy : existing.formData.receivedBy;
        const receivedByDecision = formData.receivedByDecision ?? existing.formData.receivedByDecision;
        const purpose = formData.purpose !== undefined ? formData.purpose : existing.formData.purpose;
        const dept = formData.deptt !== undefined ? formData.deptt : (payload.dept || payload.department || existing.formData.deptt);
        const requestBy = formData.requestBy !== undefined ? formData.requestBy : existing.formData.requestBy;

        const sqlText = `
            UPDATE general_test_requisitions
            SET 
                requisition_name = @requisitionName,
                description = @description,
                department = @department,
                section = @section,
                status = @status,
                slip_date = @slipDate,
                slip_time = @slipTime,
                project_name = @projectName,
                submission_frequency = @submissionFrequency,
                part_name = @partName,
                part_no = @partNo,
                product_type = @productType,
                lot_no = @lotNo,
                nos_of_sample = @nosOfSample,
                requested_name = @requestedName,
                received_by = @receivedBy,
                received_by_decision = @receivedByDecision,
                purpose = @purpose,
                dept = @dept,
                request_by = @requestBy,
                approved_by = @approvedBy,
                rows_data = @rowsJson,
                updated_at = GETDATE()
            WHERE id = @id;

            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('UPDATE', 'GENERAL_TEST_REQUISITION', @id, @updatedBy, @requisitionName, GETDATE());
        `;

        await query(sqlText, {
            id,
            requisitionName,
            description,
            department,
            section,
            status,
            slipDate,
            slipTime,
            projectName,
            submissionFrequency,
            partName,
            partNo,
            productType,
            lotNo,
            nosOfSample,
            requestedName,
            receivedBy,
            receivedByDecision,
            purpose,
            dept,
            requestBy,
            approvedBy,
            rowsJson,
            updatedBy: payload.updatedBy || payload.createdByName || 'System',
        });

        // Re-synchronize child test rows if rows array was supplied
        if (Array.isArray(payload.rows)) {
            await query(`DELETE FROM general_test_rows WHERE requisition_id = @id;`, { id });
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                await query(`
                    INSERT INTO general_test_rows (requisition_id, s_no, characteristics, specified, actual, status, remarks, created_at)
                    VALUES (@reqId, @sNo, @characteristics, @specified, @actual, @status, @remarks, GETDATE());
                `, {
                    reqId: id,
                    sNo: parseInt(r.sNo || (i + 1), 10),
                    characteristics: r.characteristics || '',
                    specified: r.specified || '',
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
        return addMachineToRow('general', id, sNo, machineName, (recordId) => this.getById(recordId));
    },

    /**
     * Delete a General Test Requisition and its test rows.
     */
    async delete(id, deletedBy = 'System') {
        const existing = await this.getById(id);
        if (!existing) return false;
        if (resolveCompletionStatus({ payload: existing, formData: existing.formData }) === 'Complete') {
            return { blockedComplete: true };
        }

        await query(`DELETE FROM general_test_requisitions WHERE id = @id;`, { id });
        await query(`
            INSERT INTO audit_logs (action, entity_type, entity_id, performed_by, details, timestamp)
            VALUES ('DELETE', 'GENERAL_TEST_REQUISITION', @id, @deletedBy, @details, GETDATE());
        `, {
            id,
            deletedBy,
            details: `Deleted General Test Requisition: ${existing.requisitionName}`,
        });

        return true;
    }
};

export default GeneralTestModel;
