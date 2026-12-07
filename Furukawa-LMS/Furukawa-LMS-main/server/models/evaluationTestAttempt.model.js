import { executeQuery } from "../db/mssqlHelper.js";
import logger from "../logger/winston.logger.js";
import migrationHelper from "../db/migrationHelper.js";
import { formatLocalDate } from "../utils/istDate.util.js";
import {
    EVALUATION_TEST_SHEET_KEY,
    LEGACY_EVAL_DOC_CONTROL,
    SNAPSHOT_COLUMN,
} from "../utils/evaluationTestDocControl.constants.js";
import {
    resolveEvaluationTestDocControl,
    resolveAttemptDocControl,
    toAttemptSnapshot,
} from "../utils/evaluationTestDocControl.util.js";

const DOC_SNAPSHOT_COLUMNS = Object.values(SNAPSHOT_COLUMN);

// Fields findById selects only to resolve docControl; removed before the row is returned.
const DOC_RESOLVE_ONLY_FIELDS = [
    ...DOC_SNAPSHOT_COLUMNS,
    "testHasOwnDocControl", "testDocNo", "testRevNo", "testIssueDate", "testRevDate",
];

// The trainee's department/section as create() resolves it: their own, or the target
// department/section while they are still temporary.
const traineeScope = (u) => ({
    departmentId: u ? (u.departmentId || (u.isTemporary ? u.targetDeptId : null)) : null,
    sectionId: u ? (u.sectionId || (u.isTemporary ? u.targetSectionId : null)) : null,
});

// Mirrors normalizeContentStructure from EvaluationTestAttemptPage.jsx
const normalizeContentStructure = (structure, fallbackTitle) => {
    if (!Array.isArray(structure) || structure.length === 0) {
        return [{ id: "mt-auto", title: fallbackTitle || "Main Title Section", contentSections: [] }];
    }
    const isNewFormat = structure.every(item => item && Array.isArray(item.contentSections));
    if (isNewFormat) {
        return structure.map(block => ({
            id: block.id || "mt-auto",
            title: block.title || "Main Title Section",
            contentSections: Array.isArray(block.contentSections) ? block.contentSections : []
        }));
    }
    return [{ id: "mt-auto-generated", title: fallbackTitle || "Main Title Section", contentSections: structure }];
};

// Mirrors getDynamicPerformDateCount from EvaluationTestAttemptPage.jsx
const getDynamicPerformDateCount = (attemptDataObj, performDatesArr, baseCount) => {
    let lastEvaluatedColIdx = -1;
    for (let colIdx = 0; colIdx < 100; colIdx++) {
        const hasDate = !!(performDatesArr && performDatesArr[colIdx]);
        let hasGrade = false;
        for (const qId of Object.keys(attemptDataObj || {})) {
            if (qId.startsWith("_")) continue;
            const score = attemptDataObj[qId]?.results?.[colIdx];
            if (score && score !== "") { hasGrade = true; break; }
        }
        if (hasDate || hasGrade) lastEvaluatedColIdx = colIdx;
    }
    let count = Math.max(baseCount || 4, lastEvaluatedColIdx + 1);
    while (count < 100) {
        const lastColIdx = count - 1;
        const hasFailure = Object.keys(attemptDataObj || {}).some(qId => {
            if (qId.startsWith("_")) return false;
            return attemptDataObj[qId]?.results?.[lastColIdx] === "X";
        });
        if (hasFailure) count++;
        else break;
    }
    return count;
};

class EvaluationTestAttempt {
    constructor(data) {
        this.id = data.id;
        this.testId = data.testId;
        this.traineeName = data.traineeName;
        this.employeeNo = data.employeeNo;
        this.educatorName = data.educatorName;
        this.userId = data.userId;

        // JSON mapping qId -> { results: ["", "", ...], comment: "" }
        this.attemptData = typeof data.attemptData === 'string'
            ? JSON.parse(data.attemptData)
            : (data.attemptData || {});

        this.createdBy = data.createdBy;
        this.createdAt = data.createdAt;
        this.isHandoverEligible = data.isHandoverEligible;
        this.passedDate = data.passedDate instanceof Date
            ? formatLocalDate(data.passedDate)
            : (data.passedDate || null);

        this.studentIsTemporary = data.studentIsTemporary;
        this.studentDeptId = data.studentDeptId;
        this.studentSectionId = data.studentSectionId;
        this.studentLineId = data.studentLineId;
        this.studentSubSectionId = data.studentSubSectionId;
    }

    static async init() {
        try {
            if (!await migrationHelper.tableExists('evaluation_test_attempts')) {
                await executeQuery(`
                    CREATE TABLE evaluation_test_attempts (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        testId INT NOT NULL,
                        traineeName NVARCHAR(255),
                        employeeNo NVARCHAR(255),
                        educatorName NVARCHAR(255),
                        attemptData NVARCHAR(MAX),
                        createdBy NVARCHAR(255),
                        createdAt DATETIME DEFAULT GETDATE(),
                        userId INT NULL,
                        isHandoverEligible BIT DEFAULT 0,
                        passedDate DATE NULL,
                        CONSTRAINT fk_evaluation_test FOREIGN KEY (testId) REFERENCES evaluation_tests(id) ON DELETE CASCADE
                    )
                `);
            } else {
                await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'userId', 'INT NULL');
                await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'isHandoverEligible', 'BIT DEFAULT 0');
                await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'passedDate', 'DATE NULL');
            }
            logger.info("MSSQL evaluation_test_attempts table initialized successfully.");

            // Snapshot of trainee status/hierarchy at attempt time, so the record survives
            // promotion (isTemporary flips to 0) or permanent user deletion.
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'studentIsTemporary', 'BIT DEFAULT 0');
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'studentDeptId', 'INT NULL');
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'studentSectionId', 'INT NULL');
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'studentLineId', 'INT NULL');
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'studentSubSectionId', 'INT NULL');

            // Snapshot of the test's form (structure + base perform-date count) at attempt time, so
            // later edits to the test in the builder never rewrite how a graded attempt reads.
            // NULL on attempts created before this column existed — those fall back to the live test.
            // Named snapshot* so `a.*` never collides with the joined t.contentStructure/performDateCount.
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'snapshotContentStructure', 'NVARCHAR(MAX) NULL');
            await migrationHelper.ensureColumnExists('evaluation_test_attempts', 'snapshotPerformDateCount', 'INT NULL');

            // Snapshot of the document control (Doc. No. / Rev. No. / Issue Date / Rev. Date) the
            // attempt was created with, so later edits to the test or the Revision Table never
            // rewrite a graded sheet. New attempts store "" for a blank field, so all-NULL means
            // "no snapshot yet" (attempts created before these columns existed).
            for (const col of DOC_SNAPSHOT_COLUMNS) {
                await migrationHelper.ensureColumnExists('evaluation_test_attempts', col, 'NVARCHAR(255) NULL');
            }

            // Prior to these indexes the only fast lookup was the PK, so every eligibility check
            // in getHandoverSheet/buildDojoHandoverPassedClause (`userId = ? AND isHandoverEligible = 1
            // AND testId IN (...)`, or the reverse `testId IN (...)` scan for interview prefill) had
            // to scan the full table.
            await migrationHelper.ensureIndexExists(
                'evaluation_test_attempts',
                'idx_eval_test_attempts_user',
                'CREATE INDEX idx_eval_test_attempts_user ON evaluation_test_attempts(userId, isHandoverEligible) INCLUDE (testId, passedDate)',
                { longRunning: true }
            );
            await migrationHelper.ensureIndexExists(
                'evaluation_test_attempts',
                'idx_eval_test_attempts_test',
                'CREATE INDEX idx_eval_test_attempts_test ON evaluation_test_attempts(testId, isHandoverEligible) INCLUDE (userId, passedDate)',
                { longRunning: true }
            );

            // 1. Backfill for attempts with non-null userId (uses Primary Key index seek)
            await executeQuery(`
                UPDATE a SET
                    studentIsTemporary = COALESCE(u.isTemporary, 0),
                    studentDeptId = COALESCE(u.departmentId, CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END),
                    studentSectionId = COALESCE(u.sectionId, CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END),
                    studentLineId = COALESCE(u.lineId, CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END),
                    studentSubSectionId = COALESCE(u.subSectionId, CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END)
                FROM evaluation_test_attempts a
                JOIN users u ON a.userId = u.id
                WHERE a.studentDeptId IS NULL AND a.studentSectionId IS NULL
                  AND a.studentLineId IS NULL AND a.studentSubSectionId IS NULL
                  AND a.userId IS NOT NULL
            `);

            // 2. Backfill for attempts without userId (uses empId index seek)
            await executeQuery(`
                UPDATE a SET
                    studentIsTemporary = COALESCE(u.isTemporary, 0),
                    studentDeptId = COALESCE(u.departmentId, CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END),
                    studentSectionId = COALESCE(u.sectionId, CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END),
                    studentLineId = COALESCE(u.lineId, CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END),
                    studentSubSectionId = COALESCE(u.subSectionId, CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END)
                FROM evaluation_test_attempts a
                JOIN users u ON a.employeeNo = u.empId
                WHERE a.studentDeptId IS NULL AND a.studentSectionId IS NULL
                  AND a.studentLineId IS NULL AND a.studentSubSectionId IS NULL
                  AND a.userId IS NULL
                  AND a.employeeNo IS NOT NULL
            `);

            await EvaluationTestAttempt.backfillDocSnapshots();
        } catch (error) {
            logger.error("Failed to initialize evaluation_test_attempts table", error);
            throw error;
        }
    }

    // Freezes the document control every pre-snapshot attempt currently displays. Before
    // snapshots existed, a saved attempt read the Revision Table live for the department/section
    // findById reports (live user first, then the attempt's stored trainee scope), with each
    // empty field falling back to the legacy value — this reproduces exactly that, so no
    // historical sheet changes when the snapshot takes over.
    //
    // Runs on every boot but only touches rows with no snapshot (all four columns NULL); new
    // attempts always store "" for blank fields, so once a row is stamped it is never matched
    // again and a failed run is simply retried next boot. The user is picked with TOP 1 per
    // attempt so a duplicated empId can't make the update nondeterministic. A failure here is
    // logged, not thrown: un-stamped rows still resolve live in findById.
    static async backfillDocSnapshots() {
        try {
            const [, meta] = await executeQuery(`
                UPDATE a SET
                    snapshotDocNo    = COALESCE(NULLIF(rr.docNo, ''), ?),
                    snapshotRevNo     = COALESCE(NULLIF(rr.revNo, ''), ?),
                    snapshotIssueDate = COALESCE(NULLIF(rr.issueDate, ''), ?),
                    snapshotRevDate   = COALESCE(NULLIF(rr.revDate, ''), ?)
                FROM evaluation_test_attempts a
                -- Two separate lookups (by userId, else by empId) so each can seek; a single
                -- OR'd lookup scans users per attempt and is ~40x slower.
                OUTER APPLY (
                    SELECT TOP 1 u.departmentId, u.sectionId, u.isTemporary, u.targetDeptId, u.targetSectionId
                    FROM users u WHERE u.id = a.userId
                ) ub
                OUTER APPLY (
                    SELECT TOP 1 u.departmentId, u.sectionId, u.isTemporary, u.targetDeptId, u.targetSectionId
                    FROM users u
                    WHERE a.userId IS NULL AND a.employeeNo <> '' AND u.empId = a.employeeNo
                    ORDER BY u.id
                ) ue
                CROSS APPLY (
                    SELECT
                        CASE WHEN a.userId IS NOT NULL THEN ub.departmentId ELSE ue.departmentId END AS departmentId,
                        CASE WHEN a.userId IS NOT NULL THEN ub.sectionId ELSE ue.sectionId END AS sectionId,
                        CASE WHEN a.userId IS NOT NULL THEN ub.isTemporary ELSE ue.isTemporary END AS isTemporary,
                        CASE WHEN a.userId IS NOT NULL THEN ub.targetDeptId ELSE ue.targetDeptId END AS targetDeptId,
                        CASE WHEN a.userId IS NOT NULL THEN ub.targetSectionId ELSE ue.targetSectionId END AS targetSectionId
                ) u
                CROSS APPLY (
                    SELECT
                        COALESCE(u.departmentId, CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END, a.studentDeptId) AS deptId,
                        COALESCE(u.sectionId, CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END, a.studentSectionId) AS secId
                ) scope
                OUTER APPLY (
                    SELECT TOP 1 r.docNo, r.revNo, r.issueDate, r.revDate
                    FROM [revision_records] r
                    WHERE r.sheetKey = ?
                      AND (
                        (r.departmentId = scope.deptId AND r.sectionId = scope.secId) OR
                        (r.departmentId = scope.deptId AND r.sectionId IS NULL) OR
                        (r.departmentId IS NULL AND r.sectionId IS NULL)
                      )
                    ORDER BY r.sectionId DESC, r.departmentId DESC
                ) rr
                WHERE a.snapshotDocNo IS NULL AND a.snapshotRevNo IS NULL
                  AND a.snapshotIssueDate IS NULL AND a.snapshotRevDate IS NULL
            `, [
                LEGACY_EVAL_DOC_CONTROL.docNo,
                LEGACY_EVAL_DOC_CONTROL.revNo,
                LEGACY_EVAL_DOC_CONTROL.issueDate,
                LEGACY_EVAL_DOC_CONTROL.revDate,
                EVALUATION_TEST_SHEET_KEY,
            ]);
            const affected = meta?.affectedRows;
            if (affected) {
                logger.info(`Migration: froze document control on ${affected} existing evaluation test attempt(s)`);
            }
        } catch (error) {
            logger.error("Failed to backfill evaluation test attempt document control snapshots", error);
        }
    }

    // The test's current form: { contentStructure (parsed), performDateCount }, or null.
    // Also carries the test's department and document control (departmentId, hasOwnDocControl,
    // docNo, revNo, issueDate, revDate) so create() can snapshot the header without a second
    // query. create() serialises only contentStructure/performDateCount from it — keep it that way.
    static async getTestForm(testId) {
        const [testRows] = await executeQuery(
            `SELECT performDateCount, contentStructure, departmentId,
                    hasOwnDocControl, docNo, revNo, issueDate, revDate
             FROM evaluation_tests WHERE id = ?`,
            [testId]
        );
        if (!testRows || testRows.length === 0) return null;
        let contentStructure;
        try {
            contentStructure = typeof testRows[0].contentStructure === "string"
                ? JSON.parse(testRows[0].contentStructure)
                : (testRows[0].contentStructure || []);
        } catch {
            contentStructure = [];
        }
        const t = testRows[0];
        return {
            contentStructure,
            performDateCount: t.performDateCount,
            departmentId: t.departmentId ?? null,
            hasOwnDocControl: !!t.hasOwnDocControl,
            docNo: t.docNo ?? null,
            revNo: t.revNo ?? null,
            issueDate: t.issueDate ?? null,
            revDate: t.revDate ?? null,
        };
    }

    // Determines if a given attemptData qualifies for handover eligibility.
    // Called from the controller (which already has testId available). `form` is the
    // attempt's own snapshot ({ contentStructure, performDateCount }); without it the
    // test's live form is used (attempts created before snapshots existed).
    static async computeHandoverEligibility(testId, attemptData, form = null) {
        try {
            if (attemptData._approvedStatus !== "APPROVED" || attemptData._confirmedStatus !== "APPROVED") {
                return { isHandoverEligible: false, passedDate: null };
            }

            const effectiveForm = form || await EvaluationTestAttempt.getTestForm(testId);
            if (!effectiveForm) {
                return { isHandoverEligible: false, passedDate: null };
            }

            const baseCount = effectiveForm.performDateCount || 4;
            const contentStructure = Array.isArray(effectiveForm.contentStructure) ? effectiveForm.contentStructure : [];

            const normalized = normalizeContentStructure(contentStructure);
            const allQIds = [];
            normalized.forEach(block => {
                (block.contentSections || []).forEach(content => {
                    (content.categories || []).forEach(cat => {
                        (cat.questions || []).forEach(q => allQIds.push(q.id));
                    });
                });
            });

            if (allQIds.length === 0) {
                return { isHandoverEligible: false, passedDate: null };
            }

            const performDates = attemptData._performDates || [];
            const count = getDynamicPerformDateCount(attemptData, performDates, baseCount);
            const lastColIdx = count - 1;

            const allPassed = allQIds.every(qId => {
                return attemptData[qId]?.results?.[lastColIdx] === "✓";
            });

            if (!allPassed) {
                return { isHandoverEligible: false, passedDate: null };
            }

            const passedDate = performDates[lastColIdx] || null;
            return { isHandoverEligible: true, passedDate };
        } catch (error) {
            logger.error("computeHandoverEligibility error", error);
            return { isHandoverEligible: false, passedDate: null };
        }
    }

    static async create(data) {
        let resolvedUserId = null;
        let studentIsTemporary = 0;
        let studentDeptId = null;
        let studentSectionId = null;
        let studentLineId = null;
        let studentSubSectionId = null;
        if (data.employeeNo) {
            try {
                const [userRows] = await executeQuery(
                    `SELECT id, isTemporary, departmentId, sectionId, lineId, subSectionId,
                            targetDeptId, targetSectionId, targetLineId, targetSubSectionId
                     FROM users WHERE empId = ? OR userName = ?`,
                    [data.employeeNo, data.employeeNo.toLowerCase()]
                );
                if (userRows && userRows.length > 0) {
                    const u = userRows[0];
                    resolvedUserId = u.id;
                    studentIsTemporary = u.isTemporary ? 1 : 0;
                    studentDeptId = u.departmentId || (u.isTemporary ? u.targetDeptId : null);
                    studentSectionId = u.sectionId || (u.isTemporary ? u.targetSectionId : null);
                    studentLineId = u.lineId || (u.isTemporary ? u.targetLineId : null);
                    studentSubSectionId = u.subSectionId || (u.isTemporary ? u.targetSubSectionId : null);
                }
            } catch (e) {
                logger.error("Failed to resolve trainee userId in EvaluationTestAttempt.create", e);
            }
        }

        // Freeze the document control this attempt prints with. `formSnapshot` (getTestForm)
        // carries the test's department and doc-control mode; an unregistered trainee has no
        // department of their own, so the test's department is used — the same header that
        // was shown while the attempt was being graded.
        const docSnapshot = toAttemptSnapshot(
            await resolveEvaluationTestDocControl(data.formSnapshot, {
                departmentId: studentDeptId,
                sectionId: studentSectionId,
            })
        );

        const query = `
            INSERT INTO evaluation_test_attempts (
                testId, traineeName, employeeNo, educatorName, attemptData, createdBy, userId, isHandoverEligible, passedDate,
                studentIsTemporary, studentDeptId, studentSectionId, studentLineId, studentSubSectionId,
                snapshotContentStructure, snapshotPerformDateCount,
                snapshotDocNo, snapshotRevNo, snapshotIssueDate, snapshotRevDate
            )
            OUTPUT INSERTED.*
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const attemptDataStr = JSON.stringify(data.attemptData || {});
        const [rows] = await executeQuery(query, [
            data.testId,
            data.traineeName || "",
            data.employeeNo || "",
            data.educatorName || "",
            attemptDataStr,
            data.createdBy,
            resolvedUserId,
            data.isHandoverEligible ? 1 : 0,
            data.passedDate || null,
            studentIsTemporary,
            studentDeptId,
            studentSectionId,
            studentLineId,
            studentSubSectionId,
            data.formSnapshot ? JSON.stringify(data.formSnapshot.contentStructure || []) : null,
            data.formSnapshot ? (data.formSnapshot.performDateCount ?? null) : null,
            docSnapshot.snapshotDocNo,
            docSnapshot.snapshotRevNo,
            docSnapshot.snapshotIssueDate,
            docSnapshot.snapshotRevDate
        ]);
        return new EvaluationTestAttempt(rows[0]);
    }

    static async findById(id) {
        const query = `
            SELECT a.*, t.title as testTitle, t.processType, t.departmentId as testDepartmentId,
                   t.hasOwnDocControl as testHasOwnDocControl, t.docNo as testDocNo, t.revNo as testRevNo,
                   t.issueDate as testIssueDate, t.revDate as testRevDate,
                   COALESCE(a.snapshotPerformDateCount, t.performDateCount) as performDateCount,
                   COALESCE(a.snapshotContentStructure, t.contentStructure) as contentStructure,
                   CASE WHEN a.snapshotContentStructure IS NULL THEN 0 ELSE 1 END as hasFormSnapshot,
                   COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), a.studentDeptId) as departmentId,
                   COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), a.studentSectionId) as sectionId,
                   dept.name as departmentName, sec.name as sectionName,
                   u.userName, CASE WHEN a.studentIsTemporary = 1 OR u.isTemporary = 1 THEN 1 ELSE 0 END as isTemporary
            FROM evaluation_test_attempts a
            JOIN evaluation_tests t ON a.testId = t.id
            LEFT JOIN users u ON a.userId = u.id OR (a.userId IS NULL AND a.employeeNo = u.empId)
            LEFT JOIN departments dept ON COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), a.studentDeptId) = dept.id
            LEFT JOIN [sections] sec ON COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), a.studentSectionId) = sec.id
            WHERE a.id = ?
        `;
        const [rows] = await executeQuery(query, [id]);
        if (rows.length === 0) return null;

        const row = rows[0];
        if (typeof row.attemptData === "string") {
            try {
                row.attemptData = JSON.parse(row.attemptData);
            } catch (e) {
                row.attemptData = {};
            }
        }
        if (typeof row.contentStructure === "string") {
            try {
                row.contentStructure = JSON.parse(row.contentStructure);
            } catch (e) {
                row.contentStructure = [];
            }
        }
        // Already folded into contentStructure / performDateCount above.
        delete row.snapshotContentStructure;
        delete row.snapshotPerformDateCount;

        // The four document-control values the sheet prints: the attempt's own snapshot, or
        // (attempts the backfill hasn't stamped) resolved live for the same scope shown above.
        row.docControl = await resolveAttemptDocControl(
            row,
            {
                hasOwnDocControl: !!row.testHasOwnDocControl,
                docNo: row.testDocNo,
                revNo: row.testRevNo,
                issueDate: row.testIssueDate,
                revDate: row.testRevDate,
                departmentId: row.testDepartmentId,
            },
            { departmentId: row.departmentId, sectionId: row.sectionId }
        );
        for (const f of DOC_RESOLVE_ONLY_FIELDS) delete row[f];
        return row;
    }

    static async findByTestId(testId) {
        const query = `
            SELECT * FROM evaluation_test_attempts
            WHERE testId = ?
            ORDER BY createdAt DESC
        `;
        const [rows] = await executeQuery(query, [testId]);
        return rows.map(row => new EvaluationTestAttempt(row));
    }

    static async findAll() {
        const query = `
            SELECT a.*, t.title as testTitle, COALESCE(a.snapshotPerformDateCount, t.performDateCount) as performDateCount, t.departmentId as testDepartmentId,
                   COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), a.studentDeptId) as departmentId,
                   COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), a.studentSectionId) as sectionId,
                   COALESCE(u.lineId, (CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END), a.studentLineId) as lineId,
                   COALESCE(u.subSectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END), a.studentSubSectionId) as subSectionId,
                   CASE WHEN a.studentIsTemporary = 1 OR u.isTemporary = 1 THEN 1 ELSE 0 END as isTemporary, u.userName,
                   dept.name as departmentName, sec.name as sectionName,
                   l.name as lineName, ss.name as subSectionName
            FROM evaluation_test_attempts a
            JOIN evaluation_tests t ON a.testId = t.id
            LEFT JOIN users u ON a.userId = u.id OR (a.userId IS NULL AND a.employeeNo = u.empId)
            LEFT JOIN departments dept ON COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), a.studentDeptId) = dept.id
            LEFT JOIN [sections] sec ON COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), a.studentSectionId) = sec.id
            LEFT JOIN [lines] l ON COALESCE(u.lineId, (CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END), a.studentLineId) = l.id
            LEFT JOIN sub_sections ss ON COALESCE(u.subSectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END), a.studentSubSectionId) = ss.id
            ORDER BY a.createdAt DESC
        `;
        const [rows] = await executeQuery(query);
        return rows.map(row => {
            if (typeof row.attemptData === "string") {
                try {
                    row.attemptData = JSON.parse(row.attemptData);
                } catch (e) {
                    row.attemptData = {};
                }
            }
            delete row.snapshotContentStructure;
            delete row.snapshotPerformDateCount;
            for (const col of DOC_SNAPSHOT_COLUMNS) delete row[col];
            return row;
        });
    }

    /**
     * Resolve a student reference to { userId, empCode }. The route param may
     * be a numeric users.id, an employee code (users.empId, e.g. 'M00977'),
     * or a userName (lowercased empId, e.g. 'm00977') — the same keys
     * create() resolves trainees by. All-digit values are tried as users.id
     * first and then as an employee code, because empIds can be numeric too.
     * Comparisons are type-safe: never bind a string against an INT column.
     */
    static async resolveStudent(studentId) {
        const ref = String(studentId ?? "").trim();
        if (!ref) return { userId: null, empCode: null };

        if (/^\d+$/.test(ref)) {
            const [byId] = await executeQuery(
                "SELECT TOP 1 id, empId FROM users WHERE id = ?",
                [parseInt(ref, 10)]
            );
            if (byId.length > 0) return { userId: byId[0].id, empCode: byId[0].empId || null };
        }

        const [byCode] = await executeQuery(
            "SELECT TOP 1 id, empId FROM users WHERE empId = ? OR userName = ? ORDER BY CASE WHEN empId = ? THEN 0 ELSE 1 END, id",
            [ref, ref.toLowerCase(), ref]
        );
        if (byCode.length > 0) return { userId: byCode[0].id, empCode: byCode[0].empId || ref };

        // Not a registered user: attempts may still be stored by employeeNo only.
        return { userId: null, empCode: ref };
    }

    static async findByStudentId(studentId) {
        const { userId, empCode } = await EvaluationTestAttempt.resolveStudent(studentId);
        if (userId === null && !empCode) return [];

        const conditions = [];
        const params = [];
        if (userId !== null) {
            conditions.push("a.userId = ?");
            params.push(userId);
        }
        if (empCode) {
            conditions.push("(a.userId IS NULL AND a.employeeNo = ?)");
            params.push(String(empCode));
        }

        const query = `
            SELECT a.*, t.title as testTitle, COALESCE(a.snapshotPerformDateCount, t.performDateCount) as performDateCount, t.departmentId as testDepartmentId,
                   COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), a.studentDeptId) as departmentId,
                   COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), a.studentSectionId) as sectionId,
                   COALESCE(u.lineId, (CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END), a.studentLineId) as lineId,
                   COALESCE(u.subSectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END), a.studentSubSectionId) as subSectionId,
                   CASE WHEN a.studentIsTemporary = 1 OR u.isTemporary = 1 THEN 1 ELSE 0 END as isTemporary, u.userName,
                   dept.name as departmentName, sec.name as sectionName,
                   l.name as lineName, ss.name as subSectionName
            FROM evaluation_test_attempts a
            JOIN evaluation_tests t ON a.testId = t.id
            LEFT JOIN users u ON a.userId = u.id
            LEFT JOIN departments dept ON COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), a.studentDeptId) = dept.id
            LEFT JOIN [sections] sec ON COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), a.studentSectionId) = sec.id
            LEFT JOIN [lines] l ON COALESCE(u.lineId, (CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END), a.studentLineId) = l.id
            LEFT JOIN sub_sections ss ON COALESCE(u.subSectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END), a.studentSubSectionId) = ss.id
            WHERE ${conditions.join(" OR ")}
            ORDER BY a.createdAt DESC
        `;
        const [rows] = await executeQuery(query, params);
        return rows.map(row => {
            if (typeof row.attemptData === "string") {
                try { row.attemptData = JSON.parse(row.attemptData); } catch (e) { row.attemptData = {}; }
            }
            delete row.snapshotContentStructure;
            delete row.snapshotPerformDateCount;
            for (const col of DOC_SNAPSHOT_COLUMNS) delete row[col];
            return row;
        });
    }

    static async delete(id) {
        await executeQuery("DELETE FROM evaluation_test_attempts WHERE id = ?", [id]);
        return true;
    }

    // Snapshot columns to write when an attempt's employeeNo changes to a different trainee,
    // or {} when it is unchanged (compared trimmed, case-insensitive) or the attempt is gone.
    static async docSnapshotForTraineeChange(id, newEmployeeNo, resolvedUser) {
        const [rows] = await executeQuery(
            `SELECT a.employeeNo, t.departmentId, t.hasOwnDocControl, t.docNo, t.revNo, t.issueDate, t.revDate
             FROM evaluation_test_attempts a
             JOIN evaluation_tests t ON t.id = a.testId
             WHERE a.id = ?`,
            [id]
        );
        if (!rows || rows.length === 0) return {};
        const norm = (v) => String(v ?? "").trim().toLowerCase();
        if (norm(rows[0].employeeNo) === norm(newEmployeeNo)) return {};
        const resolved = await resolveEvaluationTestDocControl(rows[0], traineeScope(resolvedUser));
        return toAttemptSnapshot(resolved);
    }

    static async update(id, data) {
        const fields = [];
        const values = [];

        if (data.attemptData !== undefined) {
            fields.push("attemptData = ?");
            values.push(JSON.stringify(data.attemptData));
        }
        if (data.traineeName !== undefined) {
            fields.push("traineeName = ?");
            values.push(data.traineeName);
        }
        if (data.employeeNo !== undefined) {
            fields.push("employeeNo = ?");
            values.push(data.employeeNo);

            // Also update resolved userId
            let resolvedUserId = null;
            let resolvedUser = null;
            if (data.employeeNo) {
                try {
                    const [userRows] = await executeQuery(
                        `SELECT id, isTemporary, departmentId, sectionId, targetDeptId, targetSectionId
                         FROM users WHERE empId = ? OR userName = ?`,
                        [data.employeeNo, data.employeeNo.toLowerCase()]
                    );
                    if (userRows && userRows.length > 0) {
                        resolvedUser = userRows[0];
                        resolvedUserId = resolvedUser.id;
                    }
                } catch (e) {
                    logger.error("Failed to resolve trainee userId in EvaluationTestAttempt.update", e);
                }
            }
            fields.push("userId = ?");
            values.push(resolvedUserId);

            // The attempt was reassigned to a different trainee: re-issue its document control
            // for the new trainee's department/section. Edits that keep the same trainee (the
            // edit form always resends employeeNo) leave the frozen snapshot alone.
            try {
                const docFields = await EvaluationTestAttempt.docSnapshotForTraineeChange(id, data.employeeNo, resolvedUser);
                for (const [col, val] of Object.entries(docFields)) {
                    fields.push(`${col} = ?`);
                    values.push(val);
                }
            } catch (e) {
                logger.error("Failed to re-snapshot document control in EvaluationTestAttempt.update", e);
            }
        }
        if (data.educatorName !== undefined) {
            fields.push("educatorName = ?");
            values.push(data.educatorName);
        }
        if (data.createdBy !== undefined) {
            fields.push("createdBy = ?");
            values.push(data.createdBy);
        }
        if (data.isHandoverEligible !== undefined) {
            fields.push("isHandoverEligible = ?");
            values.push(data.isHandoverEligible ? 1 : 0);
        }
        if (data.passedDate !== undefined) {
            fields.push("passedDate = ?");
            values.push(data.passedDate || null);
        }

        if (fields.length === 0) return await this.findById(id);

        const query = `
            UPDATE evaluation_test_attempts
            SET ${fields.join(",")}
            WHERE id = ?
        `;
        values.push(id);

        await executeQuery(query, values);
        return await this.findById(id);
    }
}

export default EvaluationTestAttempt;
