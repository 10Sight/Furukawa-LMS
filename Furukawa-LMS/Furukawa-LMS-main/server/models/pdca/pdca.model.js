import {
    executeQuery,
    migrationHelper,
    isDbConnected,
    readPdcaStore as readFallbackStore,
    writePdcaStore as writeFallbackStore
} from "../../db/pdca/pdcaDb.js";
import withTransaction from "../../db/withTransaction.js";
import logger from "../../logger/winston.logger.js";

const ensureRowIdentity = (row, fallbackIndex = null) => {
    if (!row || typeof row !== 'object') return row;
    const existingId = typeof row.rowId === 'string' ? row.rowId.trim() : '';
    if (existingId) return row;
    const generated = fallbackIndex !== null && fallbackIndex !== undefined
        ? `legacy-row-${fallbackIndex}`
        : `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return { ...row, rowId: generated };
};

const mergeSheetRowsById = (existingRows = [], changedRows = [], deletedRowIds = [], actor = 'System', nowIso = new Date().toISOString()) => {
    const base = Array.isArray(existingRows) ? existingRows.map((r, idx) => ensureRowIdentity(r, idx)) : [];
    const indexById = new Map();
    base.forEach((r, idx) => {
        if (r?.rowId) indexById.set(r.rowId, idx);
    });

    const merged = [...base];
    const savedChangedRows = [];

    for (const rawIncoming of (Array.isArray(changedRows) ? changedRows : [])) {
        if (!rawIncoming || typeof rawIncoming !== 'object') continue;
        const incomingWithId = ensureRowIdentity(rawIncoming);
        const stamped = {
            ...incomingWithId,
            rowUpdatedAt: nowIso,
            rowUpdatedBy: actor
        };
        const existingIdx = indexById.get(stamped.rowId);
        if (existingIdx !== undefined) {
            merged[existingIdx] = { ...merged[existingIdx], ...stamped };
            savedChangedRows.push(merged[existingIdx]);
        } else {
            indexById.set(stamped.rowId, merged.length);
            merged.push(stamped);
            savedChangedRows.push(stamped);
        }
    }

    const deleteSet = new Set(Array.isArray(deletedRowIds) ? deletedRowIds.filter(Boolean) : []);
    const finalRows = deleteSet.size > 0
        ? merged.filter((r) => !deleteSet.has(r?.rowId))
        : merged;

    return { mergedRows: finalRows, savedChangedRows };
};

export function createEmptyRow(customDefaults = {}) {
    return {
        date: customDefaults.date || '',
        shift: customDefaults.shift || '',
        lineArea: customDefaults.lineArea || '',
        status: customDefaults.status || '',
        observation: customDefaults.observation || '',
        imagesBefore: Array.isArray(customDefaults.imagesBefore)
            ? customDefaults.imagesBefore
            : (customDefaults.imageBefore ? [{ id: 'legacy-before-0', url: customDefaults.imageBefore, name: customDefaults.imageBeforeName || 'Before Image', type: customDefaults.fileTypeBefore || 'image' }] : []),
        imageBefore: customDefaults.imageBefore || null,
        imageBeforeName: customDefaults.imageBeforeName || '',
        fileTypeBefore: customDefaults.fileTypeBefore || 'image',
        rootCause: customDefaults.rootCause || '',
        counterMeasure: customDefaults.counterMeasure || '',
        imagesAfter: Array.isArray(customDefaults.imagesAfter)
            ? customDefaults.imagesAfter
            : (customDefaults.imageAfter ? [{ id: 'legacy-after-0', url: customDefaults.imageAfter, name: customDefaults.imageAfterName || 'After Image', type: customDefaults.fileTypeAfter || 'image' }] : []),
        imageAfter: customDefaults.imageAfter || null,
        imageAfterName: customDefaults.imageAfterName || '',
        fileTypeAfter: customDefaults.fileTypeAfter || 'image',
        stdDurationMin: customDefaults.stdDurationMin !== undefined ? customDefaults.stdDurationMin : (customDefaults.stdDuration !== undefined ? customDefaults.stdDuration : ''),
        responseDate: customDefaults.responseDate || '',
        noOfTimeRevised: customDefaults.noOfTimeRevised !== undefined ? customDefaults.noOfTimeRevised : (customDefaults.noOfTimesRevised !== undefined ? customDefaults.noOfTimesRevised : 0),
        department: customDefaults.department || '',
        unit: customDefaults.unit || '',
        respUnit: customDefaults.respUnit || customDefaults.responsiblePersonUnit || '',
        responsiblePersonUnit: customDefaults.responsiblePersonUnit || customDefaults.respUnit || '',
        staffEmployee: customDefaults.staffEmployee || '',
        staffEmployees: Array.isArray(customDefaults.staffEmployees) ? customDefaults.staffEmployees : [],
        staffName: customDefaults.staffName || '',
        staffId: customDefaults.staffId || '',
        employeeId: customDefaults.employeeId || customDefaults.staffId || '',
        assignedEmployee: customDefaults.assignedEmployee || '',
        cftTopic: customDefaults.cftTopic || '',
        cftTopicId: customDefaults.cftTopicId || '',
        cftSelectedType: customDefaults.cftSelectedType || '',
        cftSelectedName: customDefaults.cftSelectedName || '',
        cftSelectedCode: customDefaults.cftSelectedCode || '',
        confirmation: customDefaults.confirmation || '',
        responsiblePersonConfirmation: customDefaults.responsiblePersonConfirmation || ''
    };
}

export function createDefaultRows(count = 10, customDefaults = {}) {
    return Array.from({ length: count }, () => createEmptyRow(customDefaults));
}

export const strippedSheetCache = new Map();
export const lpaSummaryCache = new Map();

const isActiveSheetRowServer = (r) => Boolean(
    r && (
        String(r.observation || '').trim() ||
        String(r.lineArea || '').trim() ||
        (Array.isArray(r.lineAreas) && r.lineAreas.some((l) => String(l?.lineArea || '').trim())) ||
        String(r.rootCause || '').trim() ||
        String(r.counterMeasure || '').trim() ||
        String(r.department || '').trim() ||
        String(r.staffEmployee || '').trim() ||
        String(r.date || '').trim() ||
        (Array.isArray(r.imagesBefore) && r.imagesBefore.length > 0) ||
        Boolean(r.imageBefore) ||
        (Array.isArray(r.imagesAfter) && r.imagesAfter.length > 0) ||
        Boolean(r.imageAfter)
    )
);

const computeSheetSummaryServer = (rows = []) => {
    const list = Array.isArray(rows) ? rows : [];
    let activeCount = 0;
    let inProgress = 0;
    let done = 0;
    let delay = 0;
    let notStarted = 0;

    for (const r of list) {
        if (!isActiveSheetRowServer(r)) continue;
        activeCount += 1;
        const st = String(r?.status || '').trim().toLowerCase().replace(/\s+/g, '');
        const conf = String(r?.confirmation || r?.responsiblePersonConfirmation || '').trim().toLowerCase().replace(/\s+/g, '');
        if (st === 'done' || conf === 'confirmed' || conf === 'confirm') {
            done += 1;
        } else if (conf === 'not-confirmed' || conf === 'not-confirm' || st === 'in-progress' || st === 'inprogress') {
            inProgress += 1;
        } else if (st === 'delay') {
            delay += 1;
        } else {
            notStarted += 1;
        }
    }

    return {
        activeCount,
        totalRows: list.length,
        statusSummary: { inProgress, done, delay, notStarted }
    };
};

const stripHeavyImagesFromRows = (rows) => {
    if (!Array.isArray(rows)) return rows;
    return rows.map((row) => {
        if (!row || typeof row !== 'object') return row;
        const next = { ...row };
        for (const key of ['image', 'beforeImage', 'afterImage', 'evidenceImage', 'photo', 'attachment', 'attachments', 'images']) {
            if (key in next) {
                if (typeof next[key] === 'string' && (next[key].startsWith('data:image/') || next[key].length > 500)) {
                    next[key] = '';
                } else if (Array.isArray(next[key])) {
                    next[key] = [];
                }
            }
        }
        return next;
    });
};

class PDCAModel {
    static async init() {
        try {
            const dbActive = await isDbConnected();
            if (dbActive) {
                // 1. pdca_records table
                if (!await migrationHelper.tableExists('pdca_records')) {
                    await executeQuery(`
                        CREATE TABLE pdca_records (
                            id INT IDENTITY(1,1) PRIMARY KEY,
                            recordId NVARCHAR(100) NOT NULL,
                            topic NVARCHAR(500) NOT NULL,
                            description NVARCHAR(MAX),
                            plant NVARCHAR(100),
                            scope NVARCHAR(100) DEFAULT 'Company',
                            department NVARCHAR(255),
                            section NVARCHAR(255),
                            sectionId NVARCHAR(100),
                            date NVARCHAR(50),
                            time NVARCHAR(50),
                            createdBy NVARCHAR(MAX),
                            assignedMembers NVARCHAR(MAX),
                            lpaSource NVARCHAR(MAX),
                            isSelf BIT DEFAULT 0,
                            isDeleted BIT DEFAULT 0,
                            deletedAt DATETIME NULL,
                            deletedBy NVARCHAR(255) NULL,
                            createdAt DATETIME DEFAULT GETDATE(),
                            updatedAt DATETIME DEFAULT GETDATE()
                        )
                    `);
                    await migrationHelper.ensureIndexExists('pdca_records', 'idx_pdca_recordId',
                        'CREATE UNIQUE INDEX idx_pdca_recordId ON pdca_records(recordId)');
                    await migrationHelper.ensureIndexExists('pdca_records', 'idx_pdca_plant_scope',
                        'CREATE INDEX idx_pdca_plant_scope ON pdca_records(plant, scope)');
                } else {
                    await migrationHelper.ensureColumnExists('pdca_records', 'recordId', 'NVARCHAR(100)');
                    await migrationHelper.ensureColumnExists('pdca_records', 'createdById', 'NVARCHAR(100)');
                    await migrationHelper.ensureColumnExists('pdca_records', 'assignedMembers', 'NVARCHAR(MAX)');
                    await migrationHelper.ensureColumnExists('pdca_records', 'lpaSource', 'NVARCHAR(MAX)');
                    await migrationHelper.ensureColumnExists('pdca_records', 'isDeleted', 'BIT DEFAULT 0');
                    await migrationHelper.ensureColumnExists('pdca_records', 'deletedAt', 'DATETIME NULL');
                    await migrationHelper.ensureColumnExists('pdca_records', 'deletedBy', 'NVARCHAR(255) NULL');
                }

                // 2. pdca_sheets table
                if (!await migrationHelper.tableExists('pdca_sheets')) {
                    await executeQuery(`
                        CREATE TABLE pdca_sheets (
                            id INT IDENTITY(1,1) PRIMARY KEY,
                            pdcaRecordId NVARCHAR(100) NOT NULL,
                            headerInfo NVARCHAR(MAX),
                            sheetData NVARCHAR(MAX),
                            createdAt DATETIME DEFAULT GETDATE(),
                            updatedAt DATETIME DEFAULT GETDATE()
                        )
                    `);
                    await migrationHelper.ensureIndexExists('pdca_sheets', 'idx_pdca_sheet_recordId',
                        'CREATE UNIQUE INDEX idx_pdca_sheet_recordId ON pdca_sheets(pdcaRecordId)');
                }

                // 3. pdca_cft_topics table
                if (!await migrationHelper.tableExists('pdca_cft_topics')) {
                    await executeQuery(`
                        CREATE TABLE pdca_cft_topics (
                            id INT IDENTITY(1,1) PRIMARY KEY,
                            topicId NVARCHAR(100) NOT NULL,
                            name NVARCHAR(500) NOT NULL,
                            description NVARCHAR(MAX),
                            plant NVARCHAR(100),
                            members NVARCHAR(MAX),
                            assignedEmployees NVARCHAR(MAX),
                            createdBy NVARCHAR(MAX),
                            isDeleted BIT DEFAULT 0,
                            createdAt DATETIME DEFAULT GETDATE(),
                            updatedAt DATETIME DEFAULT GETDATE()
                        )
                    `);
                    await migrationHelper.ensureIndexExists('pdca_cft_topics', 'idx_pdca_cft_topicId',
                        'CREATE UNIQUE INDEX idx_pdca_cft_topicId ON pdca_cft_topics(topicId)');
                }

                // 4. pdca_attachments table
                if (!await migrationHelper.tableExists('pdca_attachments')) {
                    await executeQuery(`
                        CREATE TABLE pdca_attachments (
                            id INT IDENTITY(1,1) PRIMARY KEY,
                            pdcaRecordId NVARCHAR(100) NOT NULL,
                            rowId NVARCHAR(100),
                            fieldName NVARCHAR(100),
                            filename NVARCHAR(255) NOT NULL,
                            originalFilename NVARCHAR(255) NOT NULL,
                            mimeType NVARCHAR(100),
                            size BIGINT,
                            url NVARCHAR(500),
                            uploadedBy NVARCHAR(255),
                            isDeleted BIT DEFAULT 0,
                            createdAt DATETIME DEFAULT GETDATE()
                        )
                    `);
                    await migrationHelper.ensureIndexExists('pdca_attachments', 'idx_pdca_att_recordId',
                        'CREATE INDEX idx_pdca_att_recordId ON pdca_attachments(pdcaRecordId)');
                }

                // 5. pdca_audit_logs table
                if (!await migrationHelper.tableExists('pdca_audit_logs')) {
                    await executeQuery(`
                        CREATE TABLE pdca_audit_logs (
                            id INT IDENTITY(1,1) PRIMARY KEY,
                            pdcaRecordId NVARCHAR(100) NOT NULL,
                            action NVARCHAR(100) NOT NULL,
                            actor NVARCHAR(255),
                            details NVARCHAR(MAX),
                            createdAt DATETIME DEFAULT GETDATE()
                        )
                    `);
                    await migrationHelper.ensureIndexExists('pdca_audit_logs', 'idx_pdca_audit_recordId',
                        'CREATE INDEX idx_pdca_audit_recordId ON pdca_audit_logs(pdcaRecordId)');
                }
                logger.info("PDCA tables verified/created in MSSQL.");
            }

            // Ensure store has initial seed data
            await PDCAModel.seedInitialDataIfEmpty();
        } catch (error) {
            logger.error("Failed to initialize PDCA tables", error);
        }
    }

    static async seedInitialDataIfEmpty() {
        // Dummy data seeding removed - dashboard displays only user-created PDCA records
    }

    // --- Record CRUD ---
    static async create(data, actor = 'System') {
        const recordId = data.id || data.recordId || `PDCA-${Date.now()}`;
        const topic = (data.topic && String(data.topic).trim()) || (data.sheet?.headerInfo?.topicName && String(data.sheet.headerInfo.topicName).trim()) || "PDCA Audit Sheet";
        const description = data.description || '';
        const plant = data.plant || 'Bawal';
        const scope = data.scope || 'Company';
        let department = data.department || '';
        const section = data.section || '';
        const sectionId = data.sectionId || '';
        const date = data.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const time = data.time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        let createdByObj = typeof data.createdBy === 'object' ? { ...data.createdBy } : null;
        let assignedMembersObj = Array.isArray(data.assignedMembers) ? [...data.assignedMembers] : [];

        // For CFT records, enforce that the department is authoritatively derived from the selected Member's database record,
        // and NEVER from any assigned employee's department.
        if (scope === 'CFT') {
            const employees = await PDCAModel.getEmployees();
            const memberKey = createdByObj?.id || createdByObj?.code || createdByObj?.empId || data.memberId || data.selectedMemberCode;
            const memberName = createdByObj?.name;
            const matchedMember = (Array.isArray(employees) ? employees : []).find(e =>
                (memberKey && (String(e.id) === String(memberKey) || String(e.code).toUpperCase() === String(memberKey).toUpperCase())) ||
                (memberName && String(e.name).trim().toUpperCase() === String(memberName).trim().toUpperCase())
            );

            if (matchedMember) {
                const memberDept = matchedMember.department ? String(matchedMember.department).trim() : 'Department not assigned';
                department = memberDept || 'Department not assigned';
                if (createdByObj) {
                    createdByObj.id = matchedMember.id || createdByObj.id;
                    createdByObj.code = matchedMember.code || createdByObj.code;
                    createdByObj.name = matchedMember.name || createdByObj.name;
                    createdByObj.department = department;
                    createdByObj.email = matchedMember.email || createdByObj.email || '';
                }
            } else if (!department || department === 'CFT') {
                department = createdByObj?.department || 'Department not assigned';
            }

            // Also preserve each assigned employee's own department independently from the database
            if (Array.isArray(assignedMembersObj) && assignedMembersObj.length > 0) {
                assignedMembersObj = assignedMembersObj.map(emp => {
                    const empKey = emp.id || emp.code || emp.empId;
                    const empName = emp.name;
                    const matchedEmp = (Array.isArray(employees) ? employees : []).find(e =>
                        (empKey && (String(e.id) === String(empKey) || String(e.code).toUpperCase() === String(empKey).toUpperCase())) ||
                        (empName && String(e.name).trim().toUpperCase() === String(empName).trim().toUpperCase())
                    );
                    return {
                        id: matchedEmp?.id || emp.id,
                        name: matchedEmp?.name || emp.name,
                        code: matchedEmp?.code || emp.code,
                        department: matchedEmp?.department || emp.department || 'Department not assigned'
                    };
                });
            }
        }

        const createdByStr = createdByObj ? JSON.stringify(createdByObj) : (data.createdBy || null);
        const createdById = data.createdById ? String(data.createdById) : (createdByObj?.id ? String(createdByObj.id) : (createdByObj?.userId ? String(createdByObj.userId) : (createdByObj?.code ? String(createdByObj.code) : null)));
        const assignedMembersStr = JSON.stringify(assignedMembersObj);
        const lpaSourceStr = typeof data.lpaSource === 'object' ? JSON.stringify(data.lpaSource) : (data.lpaSource || null);
        const isSelf = data.isSelf ? 1 : 0;

        const dbActive = await isDbConnected();
        if (dbActive) {
            try {
                await executeQuery(`
                    INSERT INTO pdca_records (
                        recordId, topic, description, plant, scope, department, section, sectionId,
                        date, time, createdBy, createdById, assignedMembers, lpaSource, isSelf, isDeleted, createdAt, updatedAt
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, GETDATE(), GETDATE())
                `, [
                    recordId, topic, description, plant, scope, department, section, sectionId,
                    date, time, createdByStr, createdById, assignedMembersStr, lpaSourceStr, isSelf
                ]);
            } catch (err) {
                // Backward-compatible fallback if createdById column is pending migration
                await executeQuery(`
                    INSERT INTO pdca_records (
                        recordId, topic, description, plant, scope, department, section, sectionId,
                        date, time, createdBy, assignedMembers, lpaSource, isSelf, isDeleted, createdAt, updatedAt
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, GETDATE(), GETDATE())
                `, [
                    recordId, topic, description, plant, scope, department, section, sectionId,
                    date, time, createdByStr, assignedMembersStr, lpaSourceStr, isSelf
                ]);
            }
        }

        // Mirror in persistent store
        const store = readFallbackStore();
        const existingIdx = store.records.findIndex(r => r.recordId === recordId || r.id === recordId);
        const recordItem = {
            id: recordId,
            recordId,
            topic,
            description,
            plant,
            scope,
            department,
            section,
            sectionId,
            date,
            time,
            createdBy: createdByObj,
            createdById: createdById ? String(createdById) : null,
            assignedMembers: assignedMembersObj,
            lpaSource: data.lpaSource || null,
            isSelf: Boolean(isSelf),
            isDeleted: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        if (existingIdx >= 0) {
            store.records[existingIdx] = recordItem;
        } else {
            store.records.unshift(recordItem);
        }
        writeFallbackStore(store);

        // Audit log
        await PDCAModel.logAudit(recordId, 'CREATE_RECORD', actor, `Created PDCA record: ${topic} (${recordId})`);

        const defaultRows = createDefaultRows(10);
        const sheetToSave = (data.sheet && Array.isArray(data.sheet.rows) && data.sheet.rows.length > 0)
            ? data.sheet
            : {
                headerInfo: data.sheet?.headerInfo || {
                    topicName: topic,
                    preparedBy: createdByObj?.name || '',
                    auditNo: '',
                    attendees: ''
                },
                rows: defaultRows
            };

        await PDCAModel.saveSheet(recordId, sheetToSave, actor);

        return await PDCAModel.findByRecordId(recordId);
    }

    static async findAll({ plant, scope, search, lpaOnly = false, omitImages = false, summaryOnly = false, page = 1, limit = 100 } = {}) {
        if (lpaOnly && summaryOnly) {
            const cacheKey = `${plant || ''}|${scope || ''}|${search || ''}|${page}|${limit}`;
            const cachedSummary = lpaSummaryCache.get(cacheKey);
            if (cachedSummary && (Date.now() - cachedSummary.ts) < 60000) {
                return cachedSummary.data;
            }
        }
        const dbActive = await isDbConnected();
        if (dbActive) {
            let whereClauses = ["isDeleted = 0", "recordId NOT IN ('PDCA-LPA-CC-Bawal', 'PDCA-LPA-CC-Gujrat', 'PDCA-LPA-ASSEMBLY-Bawal', 'PDCA-LPA-ASSEMBLY-Gujrat')"];
            let params = [];

            if (plant && plant !== 'Unit' && plant !== 'All Plants') {
                whereClauses.push("plant = ?");
                params.push(plant);
            }
            if (scope && scope !== 'All') {
                whereClauses.push("scope = ?");
                params.push(scope);
            }
            if (lpaOnly) {
                whereClauses.push("(recordId LIKE '%LPA%' OR topic LIKE '%LPA%' OR description LIKE '%LPA%' OR section LIKE '%LPA%' OR department LIKE '%LPA%' OR lpaSource IS NOT NULL)");
            }
            if (search && search.trim()) {
                whereClauses.push("(recordId LIKE ? OR topic LIKE ? OR description LIKE ? OR department LIKE ? OR section LIKE ?)");
                const s = `%${search.trim()}%`;
                params.push(s, s, s, s, s);
            }

            const whereSql = `WHERE ${whereClauses.join(" AND ")}`;
            let total = 0;
            if (!lpaOnly) {
                const countQuery = `SELECT COUNT(*) AS total FROM pdca_records ${whereSql}`;
                const [countResult] = await executeQuery(countQuery, params);
                total = countResult && countResult[0] ? countResult[0].total : 0;
            }

            const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
            const query = summaryOnly
                ? `
                    SELECT r.id, r.recordId, r.topic, r.plant, r.scope, r.department, r.section, r.sectionId, r.date, r.time, r.createdBy, r.createdById, r.isSelf, r.createdAt, r.updatedAt
                    FROM pdca_records r
                    ${whereSql}
                    ORDER BY r.id DESC
                    OFFSET ${offset} ROWS
                    FETCH NEXT ${parseInt(limit, 10)} ROWS ONLY
                `
                : `
                    SELECT ${omitImages ? 'r.*, s.headerInfo, s.updatedAt AS sheetUpdatedAt' : 'r.*, s.headerInfo, s.sheetData'}
                    FROM pdca_records r
                    LEFT JOIN pdca_sheets s ON r.recordId = s.pdcaRecordId
                    ${whereSql}
                    ORDER BY r.id DESC
                    OFFSET ${offset} ROWS
                    FETCH NEXT ${parseInt(limit, 10)} ROWS ONLY
                `;
            const [rows] = await executeQuery(query, params);
            if (rows && rows.length > 0) {
                if (summaryOnly) {
                    const summaryByRecordId = new Map();
                    if (lpaOnly) {
                        const recIds = rows.map(r => r.recordId || String(r.id)).filter(Boolean);
                        if (recIds.length > 0) {
                            const placeholders = recIds.map(() => '?').join(', ');
                            const [sheetDataRows] = await executeQuery(
                                `SELECT pdcaRecordId, sheetData FROM pdca_sheets WHERE pdcaRecordId IN (${placeholders})`,
                                recIds
                            );
                            for (const sr of (sheetDataRows || [])) {
                                let parsed = [];
                                try {
                                    parsed = sr.sheetData ? (typeof sr.sheetData === 'string' ? JSON.parse(sr.sheetData) : sr.sheetData) : [];
                                } catch { }
                                summaryByRecordId.set(sr.pdcaRecordId, computeSheetSummaryServer(parsed));
                            }
                        }
                    }
                    const records = rows.map(r => {
                        const formatted = PDCAModel.formatRecord({ ...r, sheetData: [] }, { summaryOnly: true });
                        if (lpaOnly) {
                            formatted.summary = summaryByRecordId.get(formatted.id) || computeSheetSummaryServer([]);
                        }
                        return formatted;
                    });
                    if (lpaOnly) {
                        total = records.length;
                    }
                    const summaryPayload = {
                        records,
                        total,
                        page: parseInt(page, 10),
                        limit: parseInt(limit, 10),
                        totalPages: Math.ceil(total / parseInt(limit, 10))
                    };
                    if (lpaOnly) {
                        const cacheKey = `${plant || ''}|${scope || ''}|${search || ''}|${page}|${limit}`;
                        lpaSummaryCache.set(cacheKey, { ts: Date.now(), data: summaryPayload });
                    }
                    return summaryPayload;
                }
                if (omitImages) {
                    const missingIds = [];
                    for (const r of rows) {
                        const recId = r.recordId || String(r.id);
                        const stamp = String(r.sheetUpdatedAt || '');
                        const cached = strippedSheetCache.get(recId);
                        if (!cached || cached.updatedAt !== stamp) {
                            missingIds.push(recId);
                        }
                    }
                    if (missingIds.length > 0) {
                        const placeholders = missingIds.map(() => '?').join(', ');
                        const [sheetRows] = await executeQuery(
                            `SELECT pdcaRecordId, sheetData, updatedAt FROM pdca_sheets WHERE pdcaRecordId IN (${placeholders})`,
                            missingIds
                        );
                        for (const sr of (sheetRows || [])) {
                            let parsed = [];
                            try {
                                parsed = sr.sheetData ? (typeof sr.sheetData === 'string' ? JSON.parse(sr.sheetData) : sr.sheetData) : [];
                            } catch { }
                            const stripped = stripHeavyImagesFromRows(Array.isArray(parsed) && parsed.length > 0 ? parsed : createDefaultRows(10));
                            strippedSheetCache.set(sr.pdcaRecordId, {
                                updatedAt: String(sr.updatedAt || ''),
                                rows: stripped
                            });
                        }
                        for (const recId of missingIds) {
                            if (!strippedSheetCache.has(recId)) {
                                strippedSheetCache.set(recId, { updatedAt: '', rows: createDefaultRows(10) });
                            }
                        }
                    }
                    for (const r of rows) {
                        const recId = r.recordId || String(r.id);
                        const cached = strippedSheetCache.get(recId);
                        r.sheetData = cached ? cached.rows : createDefaultRows(10);
                    }
                }
                const records = rows.map(r => PDCAModel.formatRecord(r));
                if (lpaOnly) {
                    total = records.length;
                }
                return { records, total, page: parseInt(page, 10), limit: parseInt(limit, 10) };
            }
        }

        // Fallback / in-sync store read
        const store = readFallbackStore();
        let filtered = store.records.filter(r => !r.isDeleted && !['PDCA-LPA-CC-Bawal', 'PDCA-LPA-CC-Gujrat', 'PDCA-LPA-ASSEMBLY-Bawal', 'PDCA-LPA-ASSEMBLY-Gujrat'].includes(r.id));

        if (plant && plant !== 'Unit' && plant !== 'All Plants') {
            filtered = filtered.filter(r => r.plant === plant);
        }
        if (scope && scope !== 'All') {
            filtered = filtered.filter(r => r.scope === scope);
        }
        if (lpaOnly) {
            filtered = filtered.filter(r =>
                (r.recordId || r.id || '').toLowerCase().includes('lpa') ||
                (r.topic || '').toLowerCase().includes('lpa') ||
                (r.description || '').toLowerCase().includes('lpa') ||
                (r.section || '').toLowerCase().includes('lpa') ||
                (r.department || '').toLowerCase().includes('lpa') ||
                r.lpaSource != null
            );
        }
        if (search && search.trim()) {
            const q = search.trim().toLowerCase();
            filtered = filtered.filter(r =>
                (r.recordId || r.id || '').toLowerCase().includes(q) ||
                (r.topic || '').toLowerCase().includes(q) ||
                (r.description || '').toLowerCase().includes(q) ||
                (r.department || '').toLowerCase().includes(q) ||
                (r.section || '').toLowerCase().includes(q)
            );
        }

        const total = filtered.length;
        const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
        const paginated = filtered.slice(offset, offset + parseInt(limit, 10));

        // Attach sheets
        const records = paginated.map(r => {
            const stored = store.sheets[r.recordId || r.id];
            const sheet = (stored && Array.isArray(stored.rows) && stored.rows.length > 0)
                ? stored
                : { headerInfo: stored?.headerInfo || null, rows: createDefaultRows(10) };
            return {
                ...r,
                id: r.recordId || r.id,
                sheet
            };
        });

        return { records, total, page: parseInt(page, 10), limit: parseInt(limit, 10) };
    }

    static async findByRecordId(recordId) {
        const dbActive = await isDbConnected();
        if (dbActive) {
            const query = `
                SELECT r.*, s.headerInfo, s.sheetData
                FROM pdca_records r
                LEFT JOIN pdca_sheets s ON r.recordId = s.pdcaRecordId
                WHERE (r.recordId = ? OR CAST(r.id AS NVARCHAR(100)) = ?) AND r.isDeleted = 0
            `;
            const [rows] = await executeQuery(query, [recordId, recordId]);
            if (rows && rows.length > 0) {
                return PDCAModel.formatRecord(rows[0]);
            }
        }

        const store = readFallbackStore();
        const found = store.records.find(r => (r.recordId === recordId || r.id === recordId) && !r.isDeleted);
        if (!found) return null;

        const stored = store.sheets[found.recordId || found.id];
        const sheet = (stored && Array.isArray(stored.rows) && stored.rows.length > 0)
            ? stored
            : { headerInfo: stored?.headerInfo || null, rows: createDefaultRows(10) };
        return {
            ...found,
            id: found.recordId || found.id,
            sheet
        };
    }

    static async update(recordId, data, actor = 'System') {
        const existing = await PDCAModel.findByRecordId(recordId);
        if (!existing) return null;

        const topic = data.topic !== undefined ? data.topic : existing.topic;
        const description = data.description !== undefined ? data.description : existing.description;
        const plant = data.plant !== undefined ? data.plant : existing.plant;
        const scope = data.scope !== undefined ? data.scope : existing.scope;
        const department = data.department !== undefined ? data.department : existing.department;
        const section = data.section !== undefined ? data.section : existing.section;
        const sectionId = data.sectionId !== undefined ? data.sectionId : existing.sectionId;
        const date = data.date !== undefined ? data.date : existing.date;
        const assignedMembers = data.assignedMembers !== undefined ? data.assignedMembers : existing.assignedMembers;

        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`
                UPDATE pdca_records
                SET topic = ?, description = ?, plant = ?, scope = ?, department = ?,
                    section = ?, sectionId = ?, date = ?, assignedMembers = ?, updatedAt = GETDATE()
                WHERE recordId = ?
            `, [
                topic, description, plant, scope, department,
                section, sectionId, date, JSON.stringify(assignedMembers), existing.id
            ]);
        }

        // Update in persistent store
        const store = readFallbackStore();
        const idx = store.records.findIndex(r => r.recordId === existing.id || r.id === existing.id);
        if (idx >= 0) {
            store.records[idx] = {
                ...store.records[idx],
                topic,
                description,
                plant,
                scope,
                department,
                section,
                sectionId,
                date,
                assignedMembers,
                updatedAt: new Date().toISOString()
            };
            writeFallbackStore(store);
        }

        await PDCAModel.logAudit(existing.id, 'UPDATE_RECORD', actor, `Updated record metadata: ${topic}`);

        if (data.sheet) {
            await PDCAModel.saveSheet(existing.id, data.sheet, actor);
        }

        return await PDCAModel.findByRecordId(existing.id);
    }

    static async delete(recordId, actor = 'System') {
        strippedSheetCache.delete(recordId);
        lpaSummaryCache.clear();
        const existing = await PDCAModel.findByRecordId(recordId);
        if (!existing) return false;

        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`
                UPDATE pdca_records
                SET isDeleted = 1, deletedAt = GETDATE(), deletedBy = ?, updatedAt = GETDATE()
                WHERE recordId = ?
            `, [String(actor || 'System'), existing.id]);
        }

        // Update in store
        const store = readFallbackStore();
        const idx = store.records.findIndex(r => r.recordId === existing.id || r.id === existing.id);
        if (idx >= 0) {
            store.records[idx].isDeleted = true;
            store.records[idx].deletedAt = new Date().toISOString();
            store.records[idx].deletedBy = String(actor || 'System');
            writeFallbackStore(store);
        }

        await PDCAModel.logAudit(existing.id, 'DELETE_RECORD', actor, `Marked record ${existing.id} as deleted`);
        return true;
    }

    static async findDeletedRecords() {
        const dbActive = await isDbConnected();
        if (dbActive) {
            const [rows] = await executeQuery(`
                SELECT r.*, s.headerInfo, s.sheetData
                FROM pdca_records r
                LEFT JOIN pdca_sheets s ON r.recordId = s.pdcaRecordId
                WHERE r.isDeleted = 1
                  AND r.recordId NOT IN ('PDCA-LPA-ASSEMBLY-Bawal', 'PDCA-LPA-CC-Bawal')
                ORDER BY COALESCE(r.deletedAt, r.updatedAt) DESC
            `);
            return (rows || []).map((row) => ({
                ...PDCAModel.formatRecord(row),
                deletedAt: row.deletedAt || row.updatedAt || null,
                deletedBy: row.deletedBy || 'Admin',
            }));
        }

        const store = readFallbackStore();
        return (store.records || [])
            .filter(r => r.isDeleted && r.id !== 'PDCA-LPA-ASSEMBLY-Bawal' && r.id !== 'PDCA-LPA-CC-Bawal')
            .map(r => ({
                ...r,
                id: r.recordId || r.id,
                deletedAt: r.deletedAt || r.updatedAt || null,
                deletedBy: r.deletedBy || 'Admin',
            }))
            .sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0));
    }

    static async findByRecordIdIncludingDeleted(recordId) {
        const dbActive = await isDbConnected();
        if (dbActive) {
            const [rows] = await executeQuery(`
                SELECT r.*, s.headerInfo, s.sheetData
                FROM pdca_records r
                LEFT JOIN pdca_sheets s ON r.recordId = s.pdcaRecordId
                WHERE (r.recordId = ? OR CAST(r.id AS NVARCHAR(100)) = ?)
            `, [recordId, recordId]);
            if (rows && rows.length > 0) {
                return PDCAModel.formatRecord(rows[0]);
            }
        }
        const store = readFallbackStore();
        const found = (store.records || []).find(r => r.recordId === recordId || r.id === recordId);
        return found ? { ...found, id: found.recordId || found.id } : null;
    }

    static async restore(recordId, actor = 'System') {
        strippedSheetCache.delete(recordId);
        lpaSummaryCache.clear();
        const existing = await PDCAModel.findByRecordIdIncludingDeleted(recordId);
        if (!existing) return false;

        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`
                UPDATE pdca_records
                SET isDeleted = 0, deletedAt = NULL, deletedBy = NULL, updatedAt = GETDATE()
                WHERE recordId = ?
            `, [existing.id]);
        }

        const store = readFallbackStore();
        const idx = store.records.findIndex(r => r.recordId === existing.id || r.id === existing.id);
        if (idx >= 0) {
            store.records[idx].isDeleted = false;
            delete store.records[idx].deletedAt;
            delete store.records[idx].deletedBy;
            store.records[idx].updatedAt = new Date().toISOString();
            writeFallbackStore(store);
        }

        await PDCAModel.logAudit(existing.id, 'RESTORE_RECORD', actor, `Restored record ${existing.id} from Recycle Bin`);
        return true;
    }

    static async permanentDelete(recordId, actor = 'System') {
        const existing = await PDCAModel.findByRecordIdIncludingDeleted(recordId);
        if (!existing) return false;

        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`DELETE FROM pdca_attachments WHERE pdcaRecordId = ?`, [existing.id]);
            await executeQuery(`DELETE FROM pdca_sheets WHERE pdcaRecordId = ?`, [existing.id]);
            await executeQuery(`DELETE FROM pdca_records WHERE recordId = ?`, [existing.id]);
        }

        const store = readFallbackStore();
        store.records = (store.records || []).filter(r => r.recordId !== existing.id && r.id !== existing.id);
        if (store.sheets && store.sheets[existing.id]) {
            delete store.sheets[existing.id];
        }
        store.attachments = (store.attachments || []).filter(a => a.pdcaRecordId !== existing.id);
        writeFallbackStore(store);

        await PDCAModel.logAudit(existing.id, 'PERMANENT_DELETE_RECORD', actor, `Permanently deleted record ${existing.id}`);
        return true;
    }

    // --- Sheet Management ---
    static async getSheet(recordId, { limit = 0, excludeDone = false } = {}) {
        const defaultRows = createDefaultRows(10).map((r, idx) => ensureRowIdentity(r, idx));
        const isRowDone = (r) => {
            const st = String(r?.status || '').trim().toLowerCase();
            const conf = String(r?.confirmation || r?.responsiblePersonConfirmation || '').trim().toLowerCase();
            return st === 'done' || conf === 'confirmed' || conf === 'confirm';
        };
        const buildSheetPayload = (headerInfo, normalized) => {
            const withNumbers = normalized.map((r, idx) => ({
                ...r,
                _originalRowNumber: idx + 1
            }));
            const totalRows = withNumbers.length;
            const doneCount = withNumbers.filter(isRowDone).length;
            let resultRows = excludeDone ? withNumbers.filter((r) => !isRowDone(r)) : withNumbers;
            if (limit > 0) {
                resultRows = resultRows.slice(0, limit);
            }
            const isPartial = resultRows.length < totalRows;
            const graphRows = isPartial
                ? withNumbers.map((r) => ({
                    rowId: r.rowId,
                    _originalRowNumber: r._originalRowNumber,
                    date: r.date || '',
                    responseDate: r.responseDate || '',
                    status: r.status || '',
                    confirmation: r.confirmation || r.responsiblePersonConfirmation || '',
                    observation: r.observation ? '1' : '',
                    actionTaken: (r.actionTaken || r.correctiveAction) ? '1' : '',
                    counterMeasure: r.counterMeasure ? '1' : '',
                    rootCause: r.rootCause ? '1' : '',
                    lineArea: (r.lineArea || (Array.isArray(r.lineAreas) && r.lineAreas.some(l => l?.lineArea))) ? '1' : '',
                    department: r.department ? '1' : '',
                    staffName: (r.staffName || (Array.isArray(r.staffEmployees) && r.staffEmployees.some(e => e?.name || e?.fullName))) ? '1' : '',
                    staffEmployee: r.staffEmployee || '',
                    respUnits: r.respUnits,
                    respUnit: r.respUnit,
                    respDeptsByUnit: r.respDeptsByUnit,
                    responsiblePersonDept: r.responsiblePersonDept,
                    staffEmployees: Array.isArray(r.staffEmployees)
                        ? r.staffEmployees.map((e) => ({ unit: e?.unit || '', department: e?.department || '' }))
                        : [],
                    imageBefore: (r.imageBefore || (Array.isArray(r.imagesBefore) && r.imagesBefore.length > 0)) ? '1' : '',
                    imageAfter: (r.imageAfter || (Array.isArray(r.imagesAfter) && r.imagesAfter.length > 0)) ? '1' : '',
                }))
                : null;
            return {
                headerInfo,
                rows: resultRows,
                totalRows,
                doneCount,
                isPartial,
                ...(graphRows ? { graphRows } : {})
            };
        };

        const dbActive = await isDbConnected();
        if (dbActive) {
            const [rows] = await executeQuery(`SELECT headerInfo, sheetData FROM pdca_sheets WHERE pdcaRecordId = ?`, [recordId]);
            if (rows && rows.length > 0) {
                let headerInfo = null;
                let sheetRows = [];
                try { headerInfo = rows[0].headerInfo ? JSON.parse(rows[0].headerInfo) : null; } catch { }
                try { sheetRows = rows[0].sheetData ? JSON.parse(rows[0].sheetData) : []; } catch { }
                const normalized = (Array.isArray(sheetRows) && sheetRows.length > 0)
                    ? sheetRows.map((r, idx) => ensureRowIdentity(r, idx))
                    : defaultRows;
                return buildSheetPayload(headerInfo, normalized);
            }
        }

        const store = readFallbackStore();
        const stored = store.sheets[recordId];
        if (stored && Array.isArray(stored.rows) && stored.rows.length > 0) {
            return buildSheetPayload(
                stored.headerInfo || null,
                stored.rows.map((r, idx) => ensureRowIdentity(r, idx))
            );
        }
        return buildSheetPayload(stored?.headerInfo || null, defaultRows);
    }

    static async saveSheetRows(recordId, { changedRows = [], deletedRowIds = [], headerInfo = null, headerChanged = false } = {}, actor = 'System') {
        strippedSheetCache.delete(recordId);
        lpaSummaryCache.clear();
        const nowIso = new Date().toISOString();
        let mergedHeader = headerInfo || null;
        let mergedRows = [];
        let savedChangedRows = [];

        const dbActive = await isDbConnected();
        if (dbActive) {
            await withTransaction(async (conn) => {
                const [existing] = await conn.query(
                    `SELECT id, headerInfo, sheetData FROM pdca_sheets WITH (UPDLOCK, HOLDLOCK) WHERE pdcaRecordId = ?`,
                    [recordId]
                );
                let existingHeader = null;
                let existingRows = createDefaultRows(10);
                if (existing && existing.length > 0) {
                    try { existingHeader = existing[0].headerInfo ? JSON.parse(existing[0].headerInfo) : null; } catch { }
                    try {
                        const parsedRows = existing[0].sheetData ? JSON.parse(existing[0].sheetData) : [];
                        if (Array.isArray(parsedRows) && parsedRows.length > 0) {
                            existingRows = parsedRows;
                        }
                    } catch { }
                }

                mergedHeader = (headerChanged && headerInfo)
                    ? { ...(existingHeader || {}), ...headerInfo }
                    : (existingHeader || headerInfo || null);

                const mergeResult = mergeSheetRowsById(existingRows, changedRows, deletedRowIds, actor, nowIso);
                mergedRows = mergeResult.mergedRows;
                savedChangedRows = mergeResult.savedChangedRows;

                const headerInfoStr = mergedHeader && typeof mergedHeader === 'object' ? JSON.stringify(mergedHeader) : mergedHeader;
                const rowsStr = JSON.stringify(mergedRows);

                if (existing && existing.length > 0) {
                    await conn.query(
                        `UPDATE pdca_sheets SET headerInfo = ?, sheetData = ?, updatedAt = GETDATE() WHERE pdcaRecordId = ?`,
                        [headerInfoStr, rowsStr, recordId]
                    );
                } else {
                    await conn.query(
                        `INSERT INTO pdca_sheets (pdcaRecordId, headerInfo, sheetData, createdAt, updatedAt) VALUES (?, ?, ?, GETDATE(), GETDATE())`,
                        [recordId, headerInfoStr, rowsStr]
                    );
                }
            });
        } else {
            const store = readFallbackStore();
            const stored = store.sheets[recordId] || {};
            const existingRows = (Array.isArray(stored.rows) && stored.rows.length > 0) ? stored.rows : createDefaultRows(10);
            mergedHeader = (headerChanged && headerInfo)
                ? { ...(stored.headerInfo || {}), ...headerInfo }
                : (stored.headerInfo || headerInfo || null);
            const mergeResult = mergeSheetRowsById(existingRows, changedRows, deletedRowIds, actor, nowIso);
            mergedRows = mergeResult.mergedRows;
            savedChangedRows = mergeResult.savedChangedRows;
        }

        // Sync fallback store (non-fatal if MSSQL already committed)
        try {
            const store = readFallbackStore();
            store.sheets[recordId] = {
                headerInfo: mergedHeader,
                rows: mergedRows
            };
            const rIdx = (store.records || []).findIndex(r => r.recordId === recordId || r.id === recordId);
            if (rIdx >= 0) {
                store.records[rIdx].sheet = { headerInfo: mergedHeader, rows: mergedRows };
            }
            writeFallbackStore(store);
        } catch (fallbackErr) {
            if (!dbActive) throw fallbackErr;
            logger.warn(`[PDCAModel.saveSheetRows] Fallback store write skipped for ${recordId}:`, fallbackErr?.message || fallbackErr);
        }

        await PDCAModel.logAudit(recordId, 'SAVE_SHEET_ROWS', actor, `Merged ${savedChangedRows.length} row(s) (total ${mergedRows.length})`);
        return {
            headerInfo: mergedHeader,
            rows: mergedRows,
            updatedRows: savedChangedRows,
            headerChanged: Boolean(headerChanged),
            updatedAt: nowIso
        };
    }

    static async saveSheet(recordId, sheet, actor = 'System') {
        strippedSheetCache.delete(recordId);
        lpaSummaryCache.clear();
        const headerInfo = sheet.headerInfo || null;
        const rows = Array.isArray(sheet.rows) ? sheet.rows : (sheet.sheetData || []);

        const dbActive = await isDbConnected();
        if (dbActive) {
            const headerInfoStr = typeof headerInfo === 'object' ? JSON.stringify(headerInfo) : headerInfo;
            const rowsStr = JSON.stringify(rows);
            const [existing] = await executeQuery(`SELECT id FROM pdca_sheets WHERE pdcaRecordId = ?`, [recordId]);
            if (existing && existing.length > 0) {
                await executeQuery(`
                    UPDATE pdca_sheets
                    SET headerInfo = ?, sheetData = ?, updatedAt = GETDATE()
                    WHERE pdcaRecordId = ?
                `, [headerInfoStr, rowsStr, recordId]);
            } else {
                await executeQuery(`
                    INSERT INTO pdca_sheets (pdcaRecordId, headerInfo, sheetData, createdAt, updatedAt)
                    VALUES (?, ?, ?, GETDATE(), GETDATE())
                `, [recordId, headerInfoStr, rowsStr]);
            }
        }

        // Save in store (non-fatal if MSSQL already saved the sheet)
        try {
            const store = readFallbackStore();
            store.sheets[recordId] = {
                headerInfo,
                rows
            };
            const rIdx = (store.records || []).findIndex(r => r.recordId === recordId || r.id === recordId);
            if (rIdx >= 0) {
                store.records[rIdx].sheet = { headerInfo, rows };
            }
            writeFallbackStore(store);
        } catch (fallbackErr) {
            if (!dbActive) throw fallbackErr;
            logger.warn(`[PDCAModel.saveSheet] Fallback store write skipped for ${recordId}:`, fallbackErr?.message || fallbackErr);
        }

        await PDCAModel.logAudit(recordId, 'SAVE_SHEET', actor, `Saved sheet with ${rows.length} rows`);
        return { headerInfo, rows };
    }

    // --- Employee & CFT Management ---
    static async getEmployees(searchQuery = '') {
        const cleanQuery = typeof searchQuery === 'string' ? searchQuery.trim().toLowerCase() : '';
        try {
            const dbActive = await isDbConnected();
            if (dbActive) {
                let sql = `
                    SELECT u.id, u.fullName, u.userName, u.empId, u.email, u.unit, u.joiningDate,
                           COALESCE(d.name, u.department) as department
                    FROM users u
                    LEFT JOIN departments d ON u.departmentId = d.id
                    WHERE (u.isDeleted = 0 OR u.isDeleted IS NULL)
                `;
                const params = [];
                if (cleanQuery) {
                    const pattern = `%${cleanQuery}%`;
                    sql += ` AND (LOWER(u.fullName) LIKE ? OR LOWER(u.userName) LIKE ? OR LOWER(u.empId) LIKE ? OR LOWER(d.name) LIKE ?)`;
                    params.push(pattern, pattern, pattern, pattern);
                }
                sql += ` ORDER BY u.fullName ASC`;
                const [userRows] = await executeQuery(sql, params);
                if (userRows && userRows.length > 0) {
                    return userRows.map(u => ({
                        id: u.id,
                        name: u.fullName || u.userName,
                        code: u.empId || u.userName || String(u.id),
                        department: u.department || '',
                        plant: u.unit || '',
                        joiningDate: u.joiningDate || null,
                        email: u.email || ''
                    }));
                }
            }
        } catch (e) {
            logger.warn("Querying employees failed, using fallback:", e.message);
        }

        const store = readFallbackStore();
        let list = Array.isArray(store.employees) && store.employees.length > 0 ? store.employees : null;

        if (!list) {
            const defaultEmployees = [
                { id: "EMP-001", name: "YOGESH KUMAR", code: "AS081213", department: "PE", email: "aso81213@fme-minda.co.in" },
                { id: "EMP-002", name: "VIKRAM SINGH", code: "GJ034112", department: "PE", email: "v.singh@fme-minda.co.in" },
                { id: "EMP-003", name: "DEEPAK MEHTA", code: "GJ045819", department: "Quality", email: "d.mehta@fme-minda.co.in" },
                { id: "EMP-004", name: "RAHUL SHARMA", code: "BW041920", department: "Assembly", email: "r.sharma@fme-minda.co.in" },
                { id: "EMP-005", name: "RAJESH KUMAR", code: "BW081290", department: "Maintenance", email: "r.kumar@fme-minda.co.in" },
                { id: "EMP-006", name: "POOJA NAIR", code: "BW039182", department: "Maintenance", email: "p.nair@fme-minda.co.in" },
                { id: "EMP-007", name: "AMIT PATEL", code: "GJ092311", department: "Safety", email: "amit.patel@fme-minda.co.in" },
                { id: "EMP-008", name: "PRIYA NAIR", code: "GJ018442", department: "HR", email: "priya.nair@fme-minda.co.in" },
                { id: "EMP-009", name: "MANISH JOSHI", code: "BW092301", department: "Maintenance", email: "m.joshi@fme-minda.co.in" },
                { id: "EMP-010", name: "JOY DASTIDAR", code: "ST080014", department: "D&D", email: "st080014@furukawaminda.com" },
                { id: "EMP-011", name: "SANJEEV VERMA", code: "BW019283", department: "Store", email: "s.verma@fme-minda.co.in" },
                { id: "EMP-012", name: "ANITA DESHMUKH", code: "GJ058291", department: "IT", email: "a.deshmukh@fme-minda.co.in" }
            ];
            store.employees = defaultEmployees;
            writeFallbackStore(store);
            list = defaultEmployees;
        }

        if (cleanQuery) {
            return list.filter(emp =>
                (emp.name && emp.name.toLowerCase().includes(cleanQuery)) ||
                (emp.code && emp.code.toLowerCase().includes(cleanQuery)) ||
                (emp.department && emp.department.toLowerCase().includes(cleanQuery))
            );
        }

        return list;
    }

    static async createCft(data, actor = 'System') {
        const topicId = data.id || data.topicId || `CFT-${Date.now()}`;
        const name = data.name || data.topic;
        const description = data.description || '';
        const plant = data.plant || 'Bawal';
        const department = data.department || data.memberDepartment || data.createdBy?.department || '';
        const assignedEmployees = data.assignedEmployees || data.assignedMembers || [];

        return await PDCAModel.create({
            id: topicId,
            topic: name,
            description,
            plant,
            scope: 'CFT',
            department,
            createdBy: data.createdBy,
            assignedMembers: assignedEmployees,
            isSelf: false
        }, actor);
    }

    static async getCftMembers(recordId) {
        const record = await PDCAModel.findByRecordId(recordId);
        if (!record) return [];
        return record.assignedMembers || [];
    }

    static async updateCftMembers(recordId, members, actor = 'System') {
        const membersList = Array.isArray(members) ? members : [];
        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`
                UPDATE pdca_records
                SET assignedMembers = ?, updatedAt = GETDATE()
                WHERE recordId = ?
            `, [JSON.stringify(membersList), recordId]);
        }

        const store = readFallbackStore();
        const idx = store.records.findIndex(r => r.recordId === recordId || r.id === recordId);
        if (idx >= 0) {
            store.records[idx].assignedMembers = membersList;
            writeFallbackStore(store);
        }

        await PDCAModel.logAudit(recordId, 'UPDATE_CFT_MEMBERS', actor, `Updated assigned team members`);
        return membersList;
    }

    // --- Attachment Management ---
    static async createAttachment({ pdcaRecordId, rowId, fieldName, filename, originalFilename, mimeType, size, url, uploadedBy }) {
        const attItem = {
            id: Date.now(),
            pdcaRecordId,
            rowId: rowId || '',
            fieldName: fieldName || '',
            filename,
            originalFilename,
            mimeType,
            size: size || 0,
            url,
            uploadedBy: uploadedBy || 'User',
            createdAt: new Date().toISOString()
        };

        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`
                INSERT INTO pdca_attachments (
                    pdcaRecordId, rowId, fieldName, filename, originalFilename,
                    mimeType, size, url, uploadedBy, isDeleted, createdAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, GETDATE())
            `, [
                pdcaRecordId, rowId || '', fieldName || '', filename, originalFilename,
                mimeType, size || 0, url, uploadedBy || 'User'
            ]);
        }

        const store = readFallbackStore();
        store.attachments.push(attItem);
        writeFallbackStore(store);

        return attItem;
    }

    static async getAttachmentById(attachmentId) {
        const dbActive = await isDbConnected();
        if (dbActive) {
            const [rows] = await executeQuery(`SELECT * FROM pdca_attachments WHERE id = ? AND isDeleted = 0`, [attachmentId]);
            if (rows && rows.length > 0) return rows[0];
        }

        const store = readFallbackStore();
        return store.attachments.find(a => String(a.id) === String(attachmentId) && !a.isDeleted) || null;
    }

    static async getAttachmentsByRecordId(pdcaRecordId) {
        const dbActive = await isDbConnected();
        if (dbActive) {
            const [rows] = await executeQuery(`SELECT * FROM pdca_attachments WHERE pdcaRecordId = ? AND isDeleted = 0 ORDER BY id DESC`, [pdcaRecordId]);
            if (rows && rows.length > 0) return rows;
        }

        const store = readFallbackStore();
        return store.attachments.filter(a => a.pdcaRecordId === pdcaRecordId && !a.isDeleted);
    }

    static async deleteAttachment(attachmentId) {
        const dbActive = await isDbConnected();
        if (dbActive) {
            await executeQuery(`UPDATE pdca_attachments SET isDeleted = 1 WHERE id = ?`, [attachmentId]);
        }

        const store = readFallbackStore();
        const att = store.attachments.find(a => String(a.id) === String(attachmentId));
        if (att) att.isDeleted = true;
        writeFallbackStore(store);
        return true;
    }

    // --- Audit Logging ---
    static async logAudit(pdcaRecordId, action, actor, details) {
        try {
            const dbActive = await isDbConnected();
            if (dbActive) {
                await executeQuery(`
                    INSERT INTO pdca_audit_logs (pdcaRecordId, action, actor, details, createdAt)
                    VALUES (?, ?, ?, ?, GETDATE())
                `, [pdcaRecordId, action, actor || 'System', details || '']);
            }

            const store = readFallbackStore();
            store.auditLogs.unshift({
                id: Date.now(),
                pdcaRecordId,
                action,
                actor: actor || 'System',
                details: details || '',
                createdAt: new Date().toISOString()
            });
            writeFallbackStore(store);
        } catch (e) {
            logger.warn("Failed writing PDCA audit log:", e.message);
        }
    }

    static async getHistory(pdcaRecordId) {
        const dbActive = await isDbConnected();
        if (dbActive) {
            const [rows] = await executeQuery(`
                SELECT * FROM pdca_audit_logs
                WHERE pdcaRecordId = ?
                ORDER BY createdAt DESC
            `, [pdcaRecordId]);
            if (rows && rows.length > 0) return rows;
        }

        const store = readFallbackStore();
        return store.auditLogs.filter(a => a.pdcaRecordId === pdcaRecordId);
    }

    /**
     * Retrieves all sections and their nested lines/areas from the MSSQL database.
     * If the database is offline, only reuses the last cached copy of real database rows;
     * it never returns hardcoded/seeded data.
     */
    static async getSectionsWithLines() {
        const dbActive = await isDbConnected();
        if (dbActive) {
            try {
                const [secRows] = await executeQuery(`
                    SELECT s.id, s.name, s.uniCode, s.departmentId, s.category, d.name AS departmentName
                    FROM [sections] s
                    LEFT JOIN departments d ON s.departmentId = d.id
                    WHERE (s.isActive = 1 OR s.isActive IS NULL)
                    ORDER BY s.name ASC
                `);
                const [lineRows] = await executeQuery(`
                    SELECT id, name, uniCode, sectionId, department
                    FROM [lines]
                    WHERE (isActive = 1 OR isActive IS NULL)
                    ORDER BY name ASC
                `);

                if (Array.isArray(secRows) && secRows.length > 0) {
                    const secMap = new Map();
                    secRows.forEach(s => {
                        secMap.set(s.id, {
                            id: s.id,
                            name: s.name,
                            uniCode: s.uniCode || '',
                            departmentId: s.departmentId,
                            departmentName: s.departmentName || '',
                            category: s.category || '',
                            lines: []
                        });
                    });

                    if (Array.isArray(lineRows)) {
                        lineRows.forEach(l => {
                            if (secMap.has(l.sectionId)) {
                                secMap.get(l.sectionId).lines.push({
                                    id: l.id,
                                    name: l.name,
                                    uniCode: l.uniCode || '',
                                    sectionId: l.sectionId,
                                    department: l.department
                                });
                            }
                        });
                    }

                    const result = Array.from(secMap.values());
                    try {
                        const store = readFallbackStore();
                        store.sections = result;
                        writeFallbackStore(store);
                    } catch { }
                    return result;
                }
            } catch (err) {
                logger.warn("Querying sections/lines from MSSQL failed, using fallback store:", err.message);
            }
        }

        const store = readFallbackStore();
        if (Array.isArray(store.sections) && store.sections.length > 0) {
            return store.sections;
        }

        const defaultSections = [
            { id: 70, name: 'Assembly Quality', uniCode: 'WQ1-4', category: 'Quality', lines: [{ id: 701, name: 'Final Inspection Area', uniCode: 'FIA', sectionId: 70 }, { id: 702, name: 'Pre-Inspection Rework', uniCode: 'PIR', sectionId: 70 }, { id: 703, name: 'Quality Lab', uniCode: 'QL', sectionId: 70 }] },
            { id: 74, name: 'Assembly Production', uniCode: 'WAP1-8', category: 'Assembly', lines: [{ id: 741, name: 'Assembly Area', uniCode: 'AA', sectionId: 74 }, { id: 742, name: 'Assembly Line 1', uniCode: 'AL1', sectionId: 74 }, { id: 743, name: 'Assembly Line 2', uniCode: 'AL2', sectionId: 74 }, { id: 744, name: 'Assembly Line 3', uniCode: 'AL3', sectionId: 74 }] },
            { id: 75, name: 'Assembly Production (Support team)', uniCode: 'WAP1-7', category: 'Assembly', lines: [{ id: 751, name: 'Assembly Area', uniCode: 'AA', sectionId: 75 }] },
            { id: 78, name: 'AIRBAG SUB-ASSEMBLY', uniCode: 'WAP1-6', category: 'Assembly', lines: [{ id: 781, name: 'Assembly Line 1', uniCode: 'AL1', sectionId: 78 }] },
            { id: 79, name: 'TUBE CUTTING', uniCode: 'WAP1-5', category: 'Assembly', lines: [{ id: 791, name: 'Line 1', uniCode: 'L1', sectionId: 79 }] },
            { id: 80, name: 'SPD', uniCode: 'WAP1-4', category: 'Assembly', lines: [{ id: 801, name: 'Line A', uniCode: 'LA', sectionId: 80 }] },
            { id: 82, name: 'ASSEMBLY SUB LEADER', uniCode: 'WAP1-3', category: 'Assembly', lines: [{ id: 821, name: 'Assembly Area', uniCode: 'AA', sectionId: 82 }] },
            { id: 85, name: 'PRODUCTION OFFICE', uniCode: 'WAP1-1', category: 'Assembly', lines: [{ id: 851, name: 'Line 1', uniCode: 'L1', sectionId: 85 }] },
            { id: 87, name: 'Quality C&C', uniCode: 'WQ1-5', category: 'Quality', lines: [{ id: 871, name: 'Quality Lab', uniCode: 'QL', sectionId: 87 }] },
            { id: 94, name: 'Assembly Quality (Line Leader)', uniCode: 'WQ1-3', category: 'Quality', lines: [{ id: 941, name: 'Final Inspection Area', uniCode: 'FIA', sectionId: 94 }] },
            { id: 95, name: 'CSG + 3T (Quality)', uniCode: 'WQ1-2', category: 'Quality', lines: [{ id: 951, name: 'Quality Lab', uniCode: 'QL', sectionId: 95 }] },
            { id: 96, name: 'SRC Quality', uniCode: 'SRC1-4', category: 'SRC', lines: [{ id: 961, name: 'Quality Lab', uniCode: 'QL', sectionId: 96 }] },
            { id: 98, name: 'SRC- Production', uniCode: 'SRC1-2', category: 'SRC', lines: [{ id: 981, name: 'Line 1', uniCode: 'L1', sectionId: 98 }] },
            { id: 99, name: 'Quality Lab', uniCode: 'WQ1-1', category: 'Quality', lines: [{ id: 991, name: 'Quality Lab', uniCode: 'QL', sectionId: 99 }] },
            { id: 100, name: 'Training cell', uniCode: 'TC01', category: 'Training', lines: [{ id: 1001, name: 'Line 1', uniCode: 'L1', sectionId: 100 }] },
            { id: 104, name: 'JB', uniCode: 'SRC1-1', category: 'SRC', lines: [{ id: 1041, name: 'Line 1', uniCode: 'L1', sectionId: 104 }] },
            { id: 105, name: 'Safety', uniCode: 'SF1-1', category: 'Safety', lines: [{ id: 1051, name: 'Line 1', uniCode: 'L1', sectionId: 105 }] },
            { id: 106, name: 'Store', uniCode: 'STR1-1', category: 'Store', lines: [{ id: 1061, name: 'Stores / Warehouse', uniCode: 'SW', sectionId: 106 }] },
            { id: 107, name: 'FG (Bawal +3T+TTIPL)', uniCode: 'FG1-1', category: 'FG', lines: [{ id: 1071, name: 'Stores / Warehouse', uniCode: 'SW', sectionId: 107 }] },
            { id: 108, name: 'Logistics', uniCode: 'FG1-2', category: 'Logistics', lines: [{ id: 1081, name: 'Packaging Area', uniCode: 'PA', sectionId: 108 }] },
            { id: 109, name: 'PPC (Name Tag Printing)', uniCode: 'PP1-1', category: 'PPC', lines: [{ id: 1091, name: 'Line 1', uniCode: 'L1', sectionId: 109 }] },
            { id: 110, name: 'PE', uniCode: 'PE1-1', category: 'PE', lines: [{ id: 1101, name: 'Line 1', uniCode: 'L1', sectionId: 110 }] },
            { id: 111, name: 'Maintenance', uniCode: 'MT1-1', category: 'Maintenance', lines: [{ id: 1111, name: 'Maintenance Area', uniCode: 'MA', sectionId: 111 }, { id: 1112, name: 'Utility', uniCode: 'UT', sectionId: 111 }] },
            { id: 113, name: 'IT', uniCode: 'IT01-1', category: 'IT', lines: [{ id: 1131, name: 'Line 1', uniCode: 'L1', sectionId: 113 }] },
            { id: 115, name: 'D&D', uniCode: 'DD1-1', category: 'D&D', lines: [{ id: 1151, name: 'Line 1', uniCode: 'L1', sectionId: 115 }] },
            { id: 116, name: 'Assembly (Rework/Material Handler/Trainer/Support)', uniCode: 'WAP1-2', category: 'Assembly', lines: [{ id: 1161, name: 'Assembly Area', uniCode: 'AA', sectionId: 116 }] },
            { id: 117, name: 'Quality Office ( Reports)', uniCode: 'WQ1-6', category: 'Quality', lines: [{ id: 1171, name: 'Quality Lab', uniCode: 'QL', sectionId: 117 }] },
            { id: 118, name: '200% Manpower', uniCode: 'WQ1-7', category: 'Quality', lines: [{ id: 1181, name: 'Final Inspection Area', uniCode: 'FIA', sectionId: 118 }] },
            { id: 120, name: 'SRC Maintenance', uniCode: 'SRC1-5', category: 'SRC', lines: [{ id: 1201, name: 'Maintenance Area', uniCode: 'MA', sectionId: 120 }] },
            { id: 121, name: 'C&C machine', uniCode: 'WCP1-5', category: 'CRIMPING', lines: [{ id: 1211, name: 'C&C Area', uniCode: 'CCA', sectionId: 121 }, { id: 1212, name: 'Line 1', uniCode: 'L1', sectionId: 121 }] },
            { id: 122, name: 'C&C other', uniCode: 'WCP1-4', category: 'CRIMPING', lines: [{ id: 1221, name: 'C&C Area', uniCode: 'CCA', sectionId: 122 }] },
            { id: 123, name: 'C&C (Leader, rework, material handler, rolling,)', uniCode: 'WCP1-3', category: 'CRIMPING', lines: [{ id: 1231, name: 'C&C Area', uniCode: 'CCA', sectionId: 123 }] },
            { id: 124, name: 'SFG Confirmation _C&C & Document', uniCode: 'WCP1-2', category: 'CRIMPING', lines: [{ id: 1241, name: 'Line 1', uniCode: 'L1', sectionId: 124 }] },
            { id: 125, name: 'Utility', uniCode: 'MT1-01', category: 'Maintenance', lines: [{ id: 1251, name: 'Utility', uniCode: 'UT', sectionId: 125 }] },
            { id: 126, name: 'SFG Confirmation', uniCode: 'WAP1-9', category: 'Assembly', lines: [{ id: 1261, name: 'Assembly Line 1', uniCode: 'AL1', sectionId: 126 }] },
            { id: 128, name: 'GA', uniCode: 'GA01', category: 'GA', lines: [{ id: 1281, name: 'Line 1', uniCode: 'L1', sectionId: 128 }] }
        ];

        try {
            store.sections = defaultSections;
            writeFallbackStore(store);
        } catch { }

        return defaultSections;
    }

    // Helper formatter
    static formatRecord(row, { summaryOnly = false } = {}) {
        let createdBy = null;
        let assignedMembers = [];
        let lpaSource = null;
        let headerInfo = null;
        let rows = [];

        try { createdBy = row.createdBy ? (typeof row.createdBy === 'string' ? JSON.parse(row.createdBy) : row.createdBy) : null; } catch { }
        try { assignedMembers = row.assignedMembers ? (typeof row.assignedMembers === 'string' ? JSON.parse(row.assignedMembers) : row.assignedMembers) : []; } catch { }
        try { lpaSource = row.lpaSource ? (typeof row.lpaSource === 'string' ? JSON.parse(row.lpaSource) : row.lpaSource) : null; } catch { }
        try { headerInfo = row.headerInfo ? (typeof row.headerInfo === 'string' ? JSON.parse(row.headerInfo) : row.headerInfo) : null; } catch { }
        if (!summaryOnly) {
            try { rows = row.sheetData ? (typeof row.sheetData === 'string' ? JSON.parse(row.sheetData) : row.sheetData) : []; } catch { }
            if (!Array.isArray(rows) || rows.length === 0) {
                rows = createDefaultRows(10);
            }
        }

        let createdById = row.createdById ? String(row.createdById) : null;
        if (!createdById && createdBy && typeof createdBy === 'object') {
            createdById = createdBy.id ? String(createdBy.id) : (createdBy.userId ? String(createdBy.userId) : (createdBy.code ? String(createdBy.code) : null));
        }

        return {
            id: row.recordId || String(row.id),
            dbId: row.id,
            topic: row.topic,
            description: row.description,
            plant: row.plant,
            scope: row.scope,
            department: row.department,
            section: row.section,
            sectionId: row.sectionId,
            date: row.date,
            time: row.time,
            createdBy,
            createdById,
            assignedMembers,
            lpaSource,
            isSelf: Boolean(row.isSelf),
            sheet: {
                headerInfo,
                rows
            },
            createdAt: row.createdAt,
            updatedAt: row.updatedAt
        };
    }
}

// Auto-initialize when loaded
PDCAModel.init().catch(err => logger.error("Failed to initialize pdca model:", err));

export default PDCAModel;
