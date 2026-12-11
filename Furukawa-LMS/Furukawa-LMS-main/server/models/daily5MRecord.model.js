import { executeQuery } from "../db/mssqlHelper.js";
import migrationHelper from "../db/migrationHelper.js";
import logger from "../logger/winston.logger.js";
import RevisionRecordService from "../services/revisionRecord.service.js";
import { formatLocalDate } from "../utils/istDate.util.js";
import { getRejectedRows, summarizeRowStatuses } from "../../shared/daily5mRowStatus.js";

// Persisted per-row status counts (kept in sync on every save) so the records list can filter by
// row status in SQL, with correct pagination, without parsing recordData per query.
const ROW_COUNT_COLUMNS = Object.freeze({
    approved: "approvedRowCount",
    rejected: "rejectedRowCount",
    pending: "pendingRowCount",
});
const BACKFILL_BATCH_SIZE = 200;

// People's names are stored on each version when it is written (submitterName, approverName,
// savedByName), so a sheet keeps showing them after the user is renamed or permanently deleted.
// The live users join is only the fallback for versions saved before these columns existed.
const SUBMITTER_NAME_SQL = "COALESCE(NULLIF(r.submitterName, ''), u.fullName)";
const APPROVER_NAME_SQL = "COALESCE(NULLIF(r.approverName, ''), au.fullName)";
// Shown when no name is known at all (user deleted before names were stored on the sheet)
export const formerUserName = (userId) => (userId ? `Former user #${userId}` : "—");

class Daily5MRecord {
    constructor(data) {
        this.id = data.id;
        this.departmentId = data.departmentId;
        this.sectionId = data.sectionId;
        this.date = data.date instanceof Date
            ? formatLocalDate(data.date)
            : (data.date || null);
        this.shift = data.shift;
        this.line = data.line;
        this.formType = data.formType || 'standard';
        this.recordData = typeof data.recordData === 'string' ? JSON.parse(data.recordData) : (data.recordData || {});
        this.rejectedRows = getRejectedRows(this.recordData);
        this.rowStatusSummary = summarizeRowStatuses(this.recordData);
        this.submittedBy = data.submittedBy; // User ID
        // Stored name (submitterName), else the live user's name, else "Former user #id"
        this.submittedByName = data.submittedByName || formerUserName(data.submittedBy);
        this.sectionName = data.sectionName;
        this.departmentName = data.departmentName;
        this.sessionId = data.sessionId;
        this.status = data.status || 'PENDING';
        this.approvedBy = data.approvedBy;
        this.approvedByName = data.approvedByName || (data.approvedBy ? formerUserName(data.approvedBy) : null);
        this.savedBy = data.savedBy;
        this.savedByName = data.savedByName || null;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.adminRemarks = data.adminRemarks || "";
        this.adminRemarksHistory = data.adminRemarksHistory || [];
        this.docNo = data.docNo;
        this.revNo = data.revNo;
        this.issueDate = data.issueDate;
        this.revDate = data.revDate;
    }

    static async init() {
        try {
            if (!await migrationHelper.tableExists('daily_5m_records')) {
                await executeQuery(`
                    CREATE TABLE daily_5m_records (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        departmentId NVARCHAR(255) NOT NULL,
                        date DATE NOT NULL,
                        shift NVARCHAR(50),
                        line NVARCHAR(50),
                        formType NVARCHAR(50),
                        recordData NVARCHAR(MAX),
                        submittedBy NVARCHAR(255),
                        sessionId INT,
                        status NVARCHAR(20) DEFAULT 'PENDING',
                        approvedBy INT,
                        createdAt DATETIME2 DEFAULT GETDATE(),
                        updatedAt DATETIME2 DEFAULT GETDATE(),
                        FOREIGN KEY (approvedBy) REFERENCES users(id)
                    )
                `);
            }

            // Migration: Handle column type changes safely by dropping default constraints first
            const columnsToFix = [
                { name: 'createdAt', type: 'DATETIME2', default: 'GETDATE()' },
                { name: 'updatedAt', type: 'DATETIME2', default: 'GETDATE()' }
            ];

            for (const col of columnsToFix) {
                // Check if column is DATETIME (61) instead of DATETIME2
                const checkTypeQuery = `SELECT system_type_id FROM sys.columns WHERE object_id = OBJECT_ID('daily_5m_records') AND name = '${col.name}'`;
                const [typeRows] = await executeQuery(checkTypeQuery);
                
                if (typeRows && typeRows[0] && typeRows[0].system_type_id === 61) {
                    logger.info(`Migrating ${col.name} to DATETIME2 for daily_5m_records...`);
                    
                    // MSSQL: To alter a column with a default constraint, we must find and drop the constraint first
                    const findConstraintQuery = `
                        SELECT df.name 
                        FROM sys.default_constraints df
                        JOIN sys.columns c ON df.parent_column_id = c.column_id AND df.parent_object_id = c.object_id
                        WHERE c.name = '${col.name}' AND c.object_id = OBJECT_ID('daily_5m_records')
                    `;
                    const [constraints] = await executeQuery(findConstraintQuery);
                    
                    if (constraints && constraints[0]) {
                        await executeQuery(`ALTER TABLE daily_5m_records DROP CONSTRAINT ${constraints[0].name}`);
                    }
                    
                    // Now we can alter the column
                    await executeQuery(`ALTER TABLE daily_5m_records ALTER COLUMN ${col.name} ${col.type}`);
                    
                    // Re-add the default constraint
                    await executeQuery(`ALTER TABLE daily_5m_records ADD CONSTRAINT DF_daily5m_${col.name} DEFAULT ${col.default} FOR ${col.name}`);
                    
                    logger.info(`Successfully migrated ${col.name}.`);
                }
            }

            // Ensure new columns exist
            await migrationHelper.ensureColumnExists('daily_5m_records', 'formType', "NVARCHAR(50) DEFAULT 'standard'");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'sessionId', "INT");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'status', "NVARCHAR(20) DEFAULT 'PENDING'");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'approvedBy', "INT");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'sectionId', "NVARCHAR(255)");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'adminRemarks', "NVARCHAR(MAX)");
            // Doc/revision snapshot: frozen on the first row of a session, then carried
            // forward onto every later row of that same session (see upsert() below).
            await migrationHelper.ensureColumnExists('daily_5m_records', 'docNo', "VARCHAR(255) NULL");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'revNo', "VARCHAR(255) NULL");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'issueDate', "VARCHAR(255) NULL");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'revDate', "VARCHAR(255) NULL");
            for (const column of Object.values(ROW_COUNT_COLUMNS)) {
                await migrationHelper.ensureColumnExists('daily_5m_records', column, "INT NULL");
            }
            // Names stored with each version (see SUBMITTER_NAME_SQL)
            await migrationHelper.ensureColumnExists('daily_5m_records', 'submitterName', "NVARCHAR(255) NULL");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'approverName', "NVARCHAR(255) NULL");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'savedBy', "NVARCHAR(255) NULL");
            await migrationHelper.ensureColumnExists('daily_5m_records', 'savedByName', "NVARCHAR(255) NULL");
            this.backfillStoredNames().catch(err => logger.error(`Daily5MRecord name backfill failed: ${err.message}`));
            // Fill counts for rows saved before the columns existed; runs in the background
            this.backfillRowStatusCounts().catch(err => logger.error(`Daily5MRecord row-count backfill failed: ${err.message}`));

            // Remove unique constraints to allow full history (every save = new row)
            const dropConstraintsQuery = `
                IF EXISTS (SELECT * FROM sys.objects WHERE name = 'uc_dept_date_user' AND type = 'UQ')
                BEGIN
                    ALTER TABLE daily_5m_records DROP CONSTRAINT uc_dept_date_user;
                END
                
                IF EXISTS (SELECT * FROM sys.objects WHERE name = 'uc_dept_date_user_shift_line' AND type = 'UQ')
                BEGIN
                    ALTER TABLE daily_5m_records DROP CONSTRAINT uc_dept_date_user_shift_line;
                END

                IF EXISTS (SELECT * FROM sys.objects WHERE name = 'uc_dept_date' AND type = 'UQ')
                BEGIN
                    ALTER TABLE daily_5m_records DROP CONSTRAINT uc_dept_date;
                END
            `;
            await executeQuery(dropConstraintsQuery);

            console.log("Daily5MRecord table verified/created in MSSQL.");
        } catch (error) {
            console.error("Failed to initialize Daily5MRecord table:", error);
        }
    }

    static calculateAggregateStatus(recordData, summary = summarizeRowStatuses(recordData)) {
        if (summary.total === 0) return 'PENDING';
        if (summary.rejected > 0) return 'DECLINED';
        if (summary.approved === summary.total) return 'APPROVED';
        return 'PENDING';
    }

    // One-time fill of the row-count columns for rows saved before they existed. Batched and
    // idempotent (only NULL rows), so a restart mid-way simply resumes.
    static async backfillRowStatusCounts() {
        let updated = 0;
        for (;;) {
            const [rows] = await executeQuery(
                `SELECT TOP ${BACKFILL_BATCH_SIZE} id, recordData FROM daily_5m_records WHERE ${ROW_COUNT_COLUMNS.pending} IS NULL ORDER BY id`
            );
            if (!rows || rows.length === 0) break;
            for (const row of rows) {
                let data = {};
                try {
                    data = typeof row.recordData === 'string' ? JSON.parse(row.recordData) : (row.recordData || {});
                } catch (err) {
                    // Unparseable data counts as no rows, so the loop can't revisit it forever
                    logger.warn(`Daily5MRecord backfill: record ${row.id} has invalid recordData (${err.message})`);
                }
                const summary = summarizeRowStatuses(data);
                await executeQuery(
                    `UPDATE daily_5m_records SET ${ROW_COUNT_COLUMNS.approved} = ?, ${ROW_COUNT_COLUMNS.rejected} = ?, ${ROW_COUNT_COLUMNS.pending} = ? WHERE id = ?`,
                    [summary.approved, summary.rejected, summary.pending, row.id]
                );
            }
            updated += rows.length;
        }
        if (updated > 0) logger.info(`Daily5MRecord: backfilled row status counts for ${updated} records.`);
    }

    // Stores the names of users who still exist on versions saved before the name columns, and
    // spreads a session's known submitter name to its other versions. Idempotent (only empty names).
    // Names of users deleted before that are restored by scripts/backfill5MNames.js.
    static async backfillStoredNames() {
        const [submitters] = await executeQuery(`
            UPDATE r SET r.submitterName = u.fullName
            FROM daily_5m_records r
            JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
            WHERE (r.submitterName IS NULL OR r.submitterName = '') AND u.fullName IS NOT NULL AND u.fullName <> '';
            SELECT @@ROWCOUNT AS n;
        `);
        const [approvers] = await executeQuery(`
            UPDATE r SET r.approverName = u.fullName
            FROM daily_5m_records r
            JOIN users u ON r.approvedBy = u.id
            WHERE (r.approverName IS NULL OR r.approverName = '') AND u.fullName IS NOT NULL AND u.fullName <> '';
            SELECT @@ROWCOUNT AS n;
        `);
        const [spread] = await executeQuery(`
            UPDATE r SET r.submitterName = k.submitterName
            FROM daily_5m_records r
            JOIN (SELECT sessionId, MAX(submitterName) AS submitterName FROM daily_5m_records
                  WHERE submitterName IS NOT NULL AND submitterName <> '' GROUP BY sessionId) k ON k.sessionId = r.sessionId
            WHERE r.submitterName IS NULL OR r.submitterName = '';
            SELECT @@ROWCOUNT AS n;
        `);
        const count = (rows) => Number(rows?.[0]?.n) || 0;
        const total = count(submitters) + count(approvers) + count(spread);
        if (total > 0) logger.info(`Daily5MRecord: stored names on ${total} record versions.`);
    }

    static async upsert(recordData) {
        const { departmentId, sectionId, date, shift, line, formType, recordData: data, submittedBy, sessionId, adminRemarks,
            submitterName = null, savedBy = null, savedByName = null } = recordData;
        const dataJson = JSON.stringify(data);
        const rowSummary = summarizeRowStatuses(data);
        const aggregateStatus = this.calculateAggregateStatus(data, rowSummary);

        // Preserve the original submitter so that a QA Incharge approving rows
        // doesn't overwrite submittedBy with their own ID (which would trigger
        // the self-approval restriction on subsequent loads). Every save inserts a
        // brand-new row (see comment on the dropped unique constraints below), so the
        // doc/rev snapshot is frozen once on the session's first row and carried
        // forward from there onto every later row of the same session — otherwise
        // mid-session edits would silently pick up whatever the Revision Table says
        // at that moment instead of staying consistent for the whole session.
        let finalSubmittedBy = submittedBy;
        // The submitter's name is frozen with the submitter: copied from the session's first version
        let finalSubmitterName = submitterName;
        let docNo = null, revNo = null, issueDate = null, revDate = null;
        if (sessionId) {
            const [originalRows] = await executeQuery(
                `SELECT TOP 1 submittedBy, submitterName, docNo, revNo, issueDate, revDate FROM daily_5m_records WHERE sessionId = ? ORDER BY createdAt ASC`,
                [sessionId]
            );
            if (originalRows && originalRows.length > 0) {
                if (originalRows[0].submittedBy) finalSubmittedBy = originalRows[0].submittedBy;
                // Someone else saving a later version is not the submitter: keep the stored name,
                // or leave it to the backfill when it is not stored yet
                finalSubmitterName = originalRows[0].submitterName
                    || (String(finalSubmittedBy) === String(savedBy ?? submittedBy) ? submitterName : null);
                docNo = originalRows[0].docNo;
                revNo = originalRows[0].revNo;
                issueDate = originalRows[0].issueDate;
                revDate = originalRows[0].revDate;
            }
        } else {
            // departmentId/sectionId are stored as NVARCHAR on this table (unlike
            // revision_records' INT columns), so normalize before the lookup.
            const revisionDeptId = departmentId ? parseInt(departmentId) : null;
            const revisionSectionId = sectionId ? parseInt(sectionId) : null;
            const revision = await RevisionRecordService.getLatestForSheet(
                'daily-5m',
                isNaN(revisionDeptId) ? null : revisionDeptId,
                isNaN(revisionSectionId) ? null : revisionSectionId
            );
            if (revision?.docNo) {
                docNo = revision.docNo;
                revNo = revision.revNo;
                issueDate = revision.issueDate;
                revDate = revision.revDate;
            }
        }

        const query = `
            INSERT INTO daily_5m_records (departmentId, sectionId, date, shift, line, formType, recordData, submittedBy, sessionId, status, adminRemarks, docNo, revNo, issueDate, revDate,
                ${ROW_COUNT_COLUMNS.approved}, ${ROW_COUNT_COLUMNS.rejected}, ${ROW_COUNT_COLUMNS.pending}, submitterName, savedBy, savedByName, createdAt, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE(), GETDATE());
            SELECT SCOPE_IDENTITY() as id;
        `;

        const [rows] = await executeQuery(query, [
            departmentId, sectionId || null, date, shift, line, formType, dataJson, finalSubmittedBy, sessionId || null, aggregateStatus, adminRemarks || null, docNo, revNo, issueDate, revDate,
            rowSummary.approved, rowSummary.rejected, rowSummary.pending,
            finalSubmitterName || null, savedBy != null ? String(savedBy) : null, savedByName || null
        ]);

        const newId = rows[0].id;

        // If sessionId was not provided, update the record to use its own ID as sessionId
        if (!sessionId) {
            await executeQuery("UPDATE daily_5m_records SET sessionId = ? WHERE id = ?", [newId, newId]);
        }

        return this.findById(newId);
    }

    // Builds the parameterized " AND alias.departmentId IN (?,?) AND alias.sectionId IN (?,?)" fragment
    // for a restricted user. `undefined` means "not scoped" (global admin); an empty
    // allowedDepartmentIds array means "scoped to nothing" and is short-circuited by callers.
    static buildScopeClause(alias, allowedDepartmentIds, allowedSectionIds) {
        let sql = "";
        const params = [];
        if (Array.isArray(allowedDepartmentIds) && allowedDepartmentIds.length > 0) {
            sql += ` AND ${alias}departmentId IN (${allowedDepartmentIds.map(() => '?').join(',')})`;
            params.push(...allowedDepartmentIds);
        }
        if (Array.isArray(allowedSectionIds) && allowedSectionIds.length > 0) {
            sql += ` AND ${alias}sectionId IN (${allowedSectionIds.map(() => '?').join(',')})`;
            params.push(...allowedSectionIds);
        }
        return { sql, params };
    }

    // `rowStatus` ('approved' | 'rejected' | 'pending') keeps sheets having at least one row in that
    // state; the column name comes from the ROW_COUNT_COLUMNS whitelist, never from the request.
    // SQL filter for a queue scope from resolveQueueSources (shared/daily5mRouting.js).
    // 'ALL' adds nothing; callers handle 'NONE' themselves.
    static buildApprovalScopeClause(alias, approvalScope) {
        if (!approvalScope || approvalScope.mode === 'ALL') return { sql: "", params: [] };
        const parts = [];
        const params = [];
        const list = (values) => { params.push(...values.map(String)); return values.map(() => '?').join(', '); };
        if (approvalScope.wholeDeptIds?.length) {
            parts.push(`${alias}departmentId IN (${list(approvalScope.wholeDeptIds)})`);
        }
        for (const { deptId, sectionIds } of approvalScope.deptExclusions || []) {
            params.push(String(deptId));
            parts.push(`(${alias}departmentId = ? AND (${alias}sectionId IS NULL OR ${alias}sectionId = '' OR ${alias}sectionId NOT IN (${list(sectionIds)})))`);
        }
        for (const { deptId, sectionIds } of approvalScope.deptInclusions || []) {
            params.push(String(deptId));
            parts.push(`(${alias}departmentId = ? AND ${alias}sectionId IN (${list(sectionIds)}))`);
        }
        if (parts.length === 0) return { sql: " AND 1 = 0", params: [] };
        return { sql: ` AND (${parts.join(' OR ')})`, params };
    }

    // Sheet-level state of the approval queue tabs, judged on each session's latest version.
    // The three are mutually exclusive; a sheet with no active rows is in none of them.
    static APPROVAL_TAB_SQL = Object.freeze({
        pending: `(COALESCE(pendingRowCount, 0) > 0 AND COALESCE(status, '') <> 'APPROVED')`,
        approved: `(status = 'APPROVED' OR (COALESCE(pendingRowCount, 0) = 0 AND COALESCE(rejectedRowCount, 0) = 0 AND COALESCE(approvedRowCount, 0) > 0))`,
        rejected: `(COALESCE(status, '') <> 'APPROVED' AND COALESCE(pendingRowCount, 0) = 0 AND COALESCE(rejectedRowCount, 0) > 0)`,
    });

    // Approval queue: the latest version of every sheet inside `approvalScope`, excluding the
    // sheets `excludeSubmittedBy` submitted when it is given (the actionable-only list; the full
    // list keeps them and the caller marks them view-only), filtered to one tab and paged.
    // Also returns how many sheets each tab holds under the same filters, and per source
    // department + section (countsBySource) under every filter except the department/section
    // ones, so the dropdowns' numbers don't change when a department or section is picked.
    static async findApprovalQueue({ approvalScope, excludeSubmittedBy, tab = 'pending', departmentId, sectionId, startDate, endDate, search, limit = 20, offset = 0 }) {
        const empty = { records: [], totalCount: 0, counts: { pending: 0, approved: 0, rejected: 0 }, countsBySource: [] };
        if (!approvalScope || approvalScope.mode === 'NONE') return empty;
        const tabSql = this.APPROVAL_TAB_SQL[tab];
        if (!tabSql) throw new Error(`Unknown approval queue tab: ${tab}`);

        const scopeClause = this.buildApprovalScopeClause("r.", approvalScope);
        let filterWhere = "";
        const filterParams = [];
        if (departmentId) { filterWhere += " AND r.departmentId = ?"; filterParams.push(String(departmentId)); }
        if (sectionId) { filterWhere += " AND r.sectionId = ?"; filterParams.push(String(sectionId)); }

        // Date range, self-submission and search are judged on each session's latest version
        let latestWhere = " WHERE rn = 1";
        const latestParams = [];
        if (excludeSubmittedBy !== null && excludeSubmittedBy !== undefined) {
            latestWhere += " AND (submittedBy IS NULL OR submittedBy <> ?)";
            latestParams.push(String(excludeSubmittedBy));
        }
        if (startDate) { latestWhere += " AND date >= ?"; latestParams.push(startDate); }
        if (endDate) { latestWhere += " AND date <= ?"; latestParams.push(endDate); }
        if (search) {
            latestWhere += " AND (line LIKE ? OR sectionName LIKE ? OR departmentName LIKE ? OR CAST(id AS NVARCHAR) LIKE ? OR submittedByName LIKE ?)";
            const term = `%${search}%`;
            latestParams.push(term, term, term, term, term);
        }

        const buildCte = (where) => `
            WITH LatestSessions AS (
                SELECT r.*, ${SUBMITTER_NAME_SQL} as submittedByName, s.name as sectionName, d.name as departmentName,
                       ROW_NUMBER() OVER (PARTITION BY COALESCE(r.sessionId, -r.id) ORDER BY r.createdAt DESC, r.id DESC) as rn
                FROM daily_5m_records r
                LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
                LEFT JOIN [sections] s ON r.sectionId = CAST(s.id AS NVARCHAR(255))
                LEFT JOIN departments d ON r.departmentId = CAST(d.id AS NVARCHAR(255))
                WHERE 1 = 1${where}
            ),
            Scoped AS (SELECT * FROM LatestSessions${latestWhere})
        `;
        const cte = buildCte(scopeClause.sql + filterWhere);
        const params = [...scopeClause.params, ...filterParams, ...latestParams];
        const unfilteredCte = buildCte(scopeClause.sql);
        const unfilteredParams = [...scopeClause.params, ...latestParams];
        const tabs = this.APPROVAL_TAB_SQL;
        const [[countRows], [rows], [deptRows]] = await Promise.all([
            executeQuery(`${cte}
                SELECT SUM(CASE WHEN ${tabs.pending} THEN 1 ELSE 0 END) as pending,
                       SUM(CASE WHEN ${tabs.approved} THEN 1 ELSE 0 END) as approved,
                       SUM(CASE WHEN ${tabs.rejected} THEN 1 ELSE 0 END) as rejected
                FROM Scoped`, params),
            executeQuery(`${cte}
                SELECT *, COUNT(*) OVER() as totalCount FROM Scoped WHERE ${tabSql}
                ORDER BY date DESC, createdAt DESC, id DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`, [...params, offset, limit]),
            executeQuery(`${unfilteredCte}
                SELECT departmentId, NULLIF(sectionId, '') as sectionId,
                       SUM(CASE WHEN ${tabs.pending} THEN 1 ELSE 0 END) as pending,
                       SUM(CASE WHEN ${tabs.approved} THEN 1 ELSE 0 END) as approved,
                       SUM(CASE WHEN ${tabs.rejected} THEN 1 ELSE 0 END) as rejected
                FROM Scoped GROUP BY departmentId, NULLIF(sectionId, '')`, unfilteredParams)
        ]);
        const counts = countRows?.[0] || {};
        return {
            records: rows.map(row => new Daily5MRecord(row)),
            totalCount: rows.length > 0 ? rows[0].totalCount : 0,
            counts: { pending: counts.pending || 0, approved: counts.approved || 0, rejected: counts.rejected || 0 },
            countsBySource: (deptRows || []).map(row => ({
                departmentId: row.departmentId == null ? null : String(row.departmentId),
                sectionId: row.sectionId == null ? null : String(row.sectionId),
                pending: Number(row.pending) || 0,
                approved: Number(row.approved) || 0,
                rejected: Number(row.rejected) || 0
            }))
        };
    }

    static async findAll({ departmentId, sectionId, startDate, endDate, formType, limit = 50, offset = 0, submittedBy, groupBySession = false, search = "", rowStatus, allowedDepartmentIds, allowedSectionIds }) {
        if (Array.isArray(allowedDepartmentIds) && allowedDepartmentIds.length === 0) {
            return { records: [], totalCount: 0 };
        }

        let sql = "";
        let params = [];
        const scopeClause = this.buildScopeClause("r.", allowedDepartmentIds, allowedSectionIds);
        const rowStatusColumn = ROW_COUNT_COLUMNS[rowStatus];

        if (groupBySession) {
            // Pick only the latest record for each sessionId
            sql = `
                WITH LatestSessions AS (
                    SELECT r.*, ${SUBMITTER_NAME_SQL} as submittedByName, ${APPROVER_NAME_SQL} as approvedByName,
                           s.name as sectionName, d.name as departmentName,
                           ROW_NUMBER() OVER (PARTITION BY r.sessionId ORDER BY r.createdAt DESC) as rn
                    FROM daily_5m_records r
                    LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
                    LEFT JOIN users au ON r.approvedBy = au.id
                    LEFT JOIN [sections] s ON r.sectionId = CAST(s.id AS NVARCHAR(255))
                    LEFT JOIN departments d ON r.departmentId = CAST(d.id AS NVARCHAR(255))
                    WHERE (r.departmentId = ? OR ? = 'all')
            `;
            params.push(departmentId || 'all', departmentId || 'all');
            sql += scopeClause.sql;
            params.push(...scopeClause.params);

            if (sectionId && sectionId !== 'all') {
                sql += " AND r.sectionId = ?";
                params.push(sectionId);
            }

            if (submittedBy) {
                sql += " AND r.submittedBy = ?";
                params.push(submittedBy);
            }
            if (formType) {
                sql += " AND r.formType = ?";
                params.push(formType);
            }
            if (search) {
                sql += ` AND (
                    r.line LIKE ? OR
                    s.name LIKE ? OR
                    d.name LIKE ? OR
                    CAST(r.id AS NVARCHAR) LIKE ? OR
                    ${SUBMITTER_NAME_SQL} LIKE ?
                )`;
                const searchParam = `%${search}%`;
                params.push(searchParam, searchParam, searchParam, searchParam, searchParam);
            }

            // The date range is applied to each session's latest row (rn = 1), not to the
            // raw rows: a session whose date was edited keeps its older rows under the old
            // date, and filtering those first would list the session under both dates.
            let dateClause = "";
            if (startDate) {
                dateClause += " AND date >= ?";
                params.push(startDate);
            }
            if (endDate) {
                dateClause += " AND date <= ?";
                params.push(endDate);
            }
            // Like the date range, row status is judged on each session's latest row
            if (rowStatusColumn) {
                dateClause += ` AND ${rowStatusColumn} > 0`;
            }

            sql += `
                ),
                FinalSessions AS (
                    SELECT *, COUNT(*) OVER() as totalCount FROM LatestSessions WHERE rn = 1${dateClause}
                )
                SELECT * FROM FinalSessions
            `;
        } else {
            sql = `
                SELECT r.*, ${SUBMITTER_NAME_SQL} as submittedByName, ${APPROVER_NAME_SQL} as approvedByName,
                       s.name as sectionName, d.name as departmentName,
                       COUNT(*) OVER() as totalCount
                FROM daily_5m_records r
                LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
                LEFT JOIN users au ON r.approvedBy = au.id
                LEFT JOIN [sections] s ON r.sectionId = CAST(s.id AS NVARCHAR(255))
                LEFT JOIN departments d ON r.departmentId = CAST(d.id AS NVARCHAR(255))
                WHERE (r.departmentId = ? OR ? = 'all')
            `;
            params.push(departmentId || 'all', departmentId || 'all');
            sql += scopeClause.sql;
            params.push(...scopeClause.params);

            if (sectionId && sectionId !== 'all') {
                sql += " AND r.sectionId = ?";
                params.push(sectionId);
            }

            if (submittedBy) {
                sql += " AND r.submittedBy = ?";
                params.push(submittedBy);
            }

            if (formType) {
                sql += " AND r.formType = ?";
                params.push(formType);
            }

            if (startDate) {
                sql += " AND r.date >= ?";
                params.push(startDate);
            }
            if (endDate) {
                sql += " AND r.date <= ?";
                params.push(endDate);
            }
            if (rowStatusColumn) {
                sql += ` AND r.${rowStatusColumn} > 0`;
            }
            if (search) {
                sql += ` AND (
                    r.line LIKE ? OR 
                    s.name LIKE ? OR 
                    d.name LIKE ? OR 
                    CAST(r.id AS NVARCHAR) LIKE ? OR
                    ${SUBMITTER_NAME_SQL} LIKE ?
                )`;
                const searchParam = `%${search}%`;
                params.push(searchParam, searchParam, searchParam, searchParam, searchParam);
            }
        }

        sql += " ORDER BY date DESC, createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY";
        params.push(offset, limit);

        const [rows] = await executeQuery(sql, params);
        const totalCount = rows.length > 0 ? rows[0].totalCount : 0;
        const records = rows.map(row => new Daily5MRecord(row));

        if (groupBySession && records.length > 0) {
            const sessionIds = records.map(r => r.sessionId).filter(Boolean);
            if (sessionIds.length > 0) {
                const placeholders = sessionIds.map(() => '?').join(',');
                const historyQuery = `
                    SELECT r.sessionId, r.adminRemarks, r.createdAt, COALESCE(NULLIF(r.savedByName, ''), u.fullName) as adminName
                    FROM daily_5m_records r
                    LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
                    WHERE r.sessionId IN (${placeholders})
                      AND r.adminRemarks IS NOT NULL
                      AND r.adminRemarks != ''
                    ORDER BY r.sessionId, r.createdAt DESC
                `;
                const [historyRows] = await executeQuery(historyQuery, sessionIds);
                const historyMap = {};
                historyRows.forEach(row => {
                    if (!historyMap[row.sessionId]) historyMap[row.sessionId] = [];
                    historyMap[row.sessionId].push({
                        remark: row.adminRemarks,
                        createdAt: row.createdAt,
                        adminName: row.adminName || "Admin"
                    });
                });
                records.forEach(record => {
                    record.adminRemarksHistory = historyMap[record.sessionId] || [];
                });
            }
        }

        return { records, totalCount };
    }

    // Row fields that hold a person's employee code, by the role they play on that row.
    static PERSON_CODE_FIELDS = Object.freeze({
        OperatorId: "Operator",   // crimping form
        OpCode: "Operator",       // standard / SRC forms
        EmpCode: "Deputed",       // crimping form
        DeputedCode: "Deputed",   // standard / SRC forms
    });

    // Latest version of every 5M form (one per session) that names this employee code as an
    // operator or deputed person on any row. A LIKE on the code narrows the scan in SQL;
    // the rows are then checked field by field so a code inside free text doesn't count.
    static async findSessionsByEmployeeCode(empCode, { allowedDepartmentIds, allowedSectionIds } = {}) {
        const code = String(empCode || "").trim();
        if (!code) return [];
        if (Array.isArray(allowedDepartmentIds) && allowedDepartmentIds.length === 0) return [];

        const scopeClause = this.buildScopeClause("r.", allowedDepartmentIds, allowedSectionIds);
        // "!" is the LIKE escape character, so LIKE wildcards in the code match literally.
        const likeCode = code.replace(/[!%_[]/g, (ch) => `!${ch}`);
        const sql = `
            WITH LatestSessions AS (
                SELECT r.*, ${SUBMITTER_NAME_SQL} as submittedByName,
                       s.name as sectionName, d.name as departmentName,
                       ROW_NUMBER() OVER (PARTITION BY COALESCE(r.sessionId, -r.id) ORDER BY r.createdAt DESC) as rn
                FROM daily_5m_records r
                LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
                LEFT JOIN [sections] s ON r.sectionId = CAST(s.id AS NVARCHAR(255))
                LEFT JOIN departments d ON r.departmentId = CAST(d.id AS NVARCHAR(255))
                WHERE 1 = 1${scopeClause.sql}
            )
            SELECT * FROM LatestSessions
            WHERE rn = 1 AND recordData LIKE ? ESCAPE '!'
            ORDER BY date DESC, createdAt DESC
        `;
        const [rows] = await executeQuery(sql, [...scopeClause.params, `%${likeCode}%`]);

        const target = code.toLowerCase();
        return rows.flatMap((row) => {
            const record = new Daily5MRecord(row);
            const roles = new Set();
            const rowNumbers = new Set();
            for (const [key, value] of Object.entries(record.recordData || {})) {
                const match = /^rec_(\d+)_(\w+)$/.exec(key);
                const role = match && Daily5MRecord.PERSON_CODE_FIELDS[match[2]];
                if (role && String(value ?? "").trim().toLowerCase() === target) {
                    roles.add(role);
                    rowNumbers.add(Number(match[1]) + 1);
                }
            }
            if (roles.size === 0) return [];
            // recordData is dropped: the list only needs the summary, the form loads by id.
            const { recordData, rejectedRows, adminRemarksHistory, ...summary } = record;
            return [{ ...summary, roles: [...roles], rowNumbers: [...rowNumbers].sort((a, b) => a - b) }];
        });
    }

    static async findById(id) {
        const query = `
            SELECT r.*, ${SUBMITTER_NAME_SQL} as submittedByName, ${APPROVER_NAME_SQL} as approvedByName
            FROM daily_5m_records r
            LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
            LEFT JOIN users au ON r.approvedBy = au.id
            WHERE r.id = ?
        `;
        const [rows] = await executeQuery(query, [id]);
        if (rows.length === 0) return null;
        return new Daily5MRecord(rows[0]);
    }

    // Rewrites the data of an existing version in place (used to stamp Dimension Check locks when the
    // latest version is submitted). Row decisions are not changed here, so the row-count columns stay valid.
    static async updateRecordData(id, recordData) {
        await executeQuery(
            `UPDATE daily_5m_records SET recordData = ?, updatedAt = GETDATE() WHERE id = ?`,
            [JSON.stringify(recordData), id]
        );
        return true;
    }

    // `userName` is stored with the version, so the approver stays named after the user is removed
    static async updateStatus(id, status, userId, userName = null) {
        const query = `
            UPDATE daily_5m_records 
            SET status = ?, approvedBy = ?, approverName = ?, updatedAt = GETDATE() 
            WHERE id = ?
        `;
        await executeQuery(query, [status, userId, userName || null, id]);
        return true;
    }

    static async findByDateDeptAndUser(departmentId, date, userId, sectionId) {
        let query = `
            SELECT r.*, ${SUBMITTER_NAME_SQL} as submittedByName
            FROM daily_5m_records r
            LEFT JOIN users u ON r.submittedBy = CAST(u.id AS NVARCHAR(255))
            WHERE r.departmentId = ? AND r.date = ?
              AND NOT EXISTS (
                  SELECT 1 FROM daily_5m_records n
                  WHERE n.sessionId = r.sessionId AND n.createdAt > r.createdAt
              )
        `;
        const params = [departmentId, date];

        if (userId) {
            query += " AND r.submittedBy = ?";
            params.push(userId);
        }

        if (sectionId) {
            query += " AND r.sectionId = ?";
            params.push(sectionId);
        }

        query += " ORDER BY r.createdAt DESC";
        const [rows] = await executeQuery(query, params);
        if (rows.length === 0) return null;
        return new Daily5MRecord(rows[0]);
    }

    // Every save adds a new version row to the session, and lists show the newest one, so deleting a
    // record removes the whole session; otherwise its previous version would show up in its place.
    // Legacy rows without a sessionId are deleted on their own.
    static async delete(id, sessionId) {
        let targetSessionId = sessionId;
        if (targetSessionId === undefined) {
            const record = await this.findById(id);
            if (!record) return { deleted: false, deletedCount: 0, sessionId: null };
            targetSessionId = record.sessionId;
        }
        const hasSession = targetSessionId !== null && targetSessionId !== undefined && targetSessionId !== "";
        const [, metadata] = hasSession
            ? await executeQuery("DELETE FROM daily_5m_records WHERE sessionId = ? OR id = ?", [targetSessionId, id])
            : await executeQuery("DELETE FROM daily_5m_records WHERE id = ?", [id]);
        const deletedCount = metadata?.affectedRows || 0;
        return { deleted: deletedCount > 0, deletedCount, sessionId: hasSession ? targetSessionId : null };
    }

    static async getStats({ departmentId, sectionId, startDate, endDate, formType, allowedDepartmentIds, allowedSectionIds }) {
        if (Array.isArray(allowedDepartmentIds) && allowedDepartmentIds.length === 0) return [];

        // Use CTE to pick only the latest row per session so repeated saves/edits
        // don't inflate the count — each unique sheet is counted exactly once.
        let whereClauses = "WHERE 1=1";
        let params = [];

        const scopeClause = this.buildScopeClause("", allowedDepartmentIds, allowedSectionIds);
        whereClauses += scopeClause.sql;
        params.push(...scopeClause.params);

        if (departmentId && departmentId !== 'all') {
            if (departmentId.includes(',')) {
                const ids = departmentId.split(',');
                whereClauses += ` AND departmentId IN (${ids.map(() => '?').join(',')})`;
                params.push(...ids);
            } else {
                whereClauses += " AND departmentId = ?";
                params.push(departmentId);
            }
        }

        if (sectionId && sectionId !== 'all') {
            whereClauses += " AND sectionId = ?";
            params.push(sectionId);
        }
        if (formType) {
            whereClauses += " AND formType = ?";
            params.push(formType);
        }
        // Date range is applied after picking each session's latest row (see findAll)
        let dateClause = "";
        if (startDate) {
            dateClause += " AND date >= ?";
            params.push(startDate);
        }
        if (endDate) {
            dateClause += " AND date <= ?";
            params.push(endDate);
        }

        const sql = `
            WITH LatestSessions AS (
                SELECT date, status, recordData, sessionId,
                       ROW_NUMBER() OVER (PARTITION BY sessionId ORDER BY createdAt DESC) AS rn
                FROM daily_5m_records
                ${whereClauses}
            )
            SELECT date, status, recordData
            FROM LatestSessions
            WHERE rn = 1${dateClause}
            ORDER BY date ASC
        `;

        const [records] = await executeQuery(sql, params);
        
        // Aggregate by date
        const dailyStatsMap = {};

        records.forEach(record => {
            // Ensure date is in YYYY-MM-DD format for grouping
            let dateStr = record.date;
            if (record.date instanceof Date) {
                dateStr = formatLocalDate(record.date);
            } else if (typeof record.date === 'string' && record.date.includes('T')) {
                dateStr = record.date.split('T')[0];
            }
            
            if (!dailyStatsMap[dateStr]) {
                dailyStatsMap[dateStr] = {
                    date: dateStr,
                    total: 0,
                    approved: 0,
                    rejected: 0,
                    pending: 0
                };
            }

            // Count filled rows by status
            let summary = summarizeRowStatuses(null);
            if (record.recordData) {
                try {
                    const data = typeof record.recordData === 'string' ? JSON.parse(record.recordData) : record.recordData;
                    summary = summarizeRowStatuses(data);
                } catch (e) {
                    console.error("Error parsing recordData for stats:", e);
                }
            }

            dailyStatsMap[dateStr].total += summary.total;
            dailyStatsMap[dateStr].approved += summary.approved;
            dailyStatsMap[dateStr].rejected += summary.rejected;
            dailyStatsMap[dateStr].pending += summary.pending;
        });

        return Object.values(dailyStatsMap).sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    static async getRowStats({ departmentId, sectionId, startDate, endDate, allowedDepartmentIds, allowedSectionIds }) {
        if (Array.isArray(allowedDepartmentIds) && allowedDepartmentIds.length === 0) {
            return { overallStats: { approved: 0, pending: 0, rejected: 0, total: 0 }, departmentStats: [] };
        }

        // Use CTE to pick only the latest row per session before counting row statuses
        // so reopening/editing a sheet doesn't double-count its filled rows.
        let whereClauses = "WHERE 1=1";
        let params = [];

        const scopeClause = this.buildScopeClause("r.", allowedDepartmentIds, allowedSectionIds);
        whereClauses += scopeClause.sql;
        params.push(...scopeClause.params);

        if (departmentId && departmentId !== 'all') {
            if (departmentId.includes(',')) {
                const ids = departmentId.split(',');
                whereClauses += ` AND r.departmentId IN (${ids.map(() => '?').join(',')})`;
                params.push(...ids);
            } else {
                whereClauses += " AND r.departmentId = ?";
                params.push(departmentId);
            }
        }

        if (sectionId && sectionId !== 'all') {
            whereClauses += " AND r.sectionId = ?";
            params.push(sectionId);
        }
        // Date range is applied after picking each session's latest row (see findAll)
        let dateClause = "";
        if (startDate) {
            dateClause += " AND ls.date >= ?";
            params.push(startDate);
        }
        if (endDate) {
            dateClause += " AND ls.date <= ?";
            params.push(endDate);
        }

        const sql = `
            WITH LatestSessions AS (
                SELECT r.departmentId, r.recordData, r.sessionId, r.date,
                       ROW_NUMBER() OVER (PARTITION BY r.sessionId ORDER BY r.createdAt DESC) AS rn
                FROM daily_5m_records r
                ${whereClauses}
            )
            SELECT ls.departmentId, d.name AS departmentName, ls.recordData
            FROM LatestSessions ls
            LEFT JOIN departments d ON ls.departmentId = CAST(d.id AS NVARCHAR(255))
            WHERE ls.rn = 1${dateClause}
        `;

        const [records] = await executeQuery(sql, params);

        let overall = { approved: 0, pending: 0, rejected: 0, total: 0 };
        let departmentMap = {};

        records.forEach(record => {
            const data = typeof record.recordData === 'string' ? JSON.parse(record.recordData) : (record.recordData || {});
            const deptName = record.departmentName || "Unknown";
            const deptId = record.departmentId;

            if (!departmentMap[deptId]) {
                departmentMap[deptId] = { 
                    departmentId: deptId, 
                    departmentName: deptName, 
                    approved: 0, 
                    pending: 0, 
                    rejected: 0, 
                    total: 0 
                };
            }

            const summary = summarizeRowStatuses(data);
            for (const bucket of [overall, departmentMap[deptId]]) {
                bucket.total += summary.total;
                bucket.approved += summary.approved;
                bucket.rejected += summary.rejected;
                bucket.pending += summary.pending;
            }
        });

        return {
            overallStats: overall,
            departmentStats: Object.values(departmentMap)
        };
    }
}

// Initialize table
Daily5MRecord.init().catch(err => console.error("Failed to initialize daily_5m_records table:", err));

export default Daily5MRecord;
