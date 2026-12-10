import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";

const MIN_RECORD_DATE = "2026-12-01";

const FILTERABLE_COL_MAP = {
    recordDate: "CONVERT(VARCHAR(10), recordDate, 23)",
    shift: "shift",
    recordTime: "recordTime",
    partNumber: "partNumber",
    lotNo: "lotNo",
    circuitNo: "circuitNo",
    wireType: "wireType",
    innerFerruel: "innerFerruel",
    outerFerruel: "outerFerruel",
    innerPresence: "innerPresence",
    outerPresence: "outerPresence",
    crimpHeightMin: "crimpHeightMin",
    crimpHeightMax: "crimpHeightMax",
    crimpHeightObserved: "crimpHeightObserved",
    pullForceMin: "pullForceMin",
    pullForceMax: "pullForceMax",
    pullForceObserve: "pullForceObserve",
    visualCheck1: "visualCheck1",
    visualCheck2: "visualCheck2",
    remark: "remark",
};

export function computeShiftFromTime(timeStr) {
    if (!timeStr) return "";
    const parts = String(timeStr).trim().split(":");
    const hh = Number.parseInt(parts[0], 10);
    const mm = Number.parseInt(parts[1] || "0", 10);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "";
    const mins = hh * 60 + mm;
    if (mins >= 360 && mins < 870) return "A";
    if (mins >= 870 && mins < 1380) return "B";
    return "C";
}

class Yy8FerruelRecord {
    static async init() {
        try {
            if (!(await migrationHelper.tableExists("mmi_yy8_ferruel_records"))) {
                await executeQuery(`
                    CREATE TABLE mmi_yy8_ferruel_records (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        recordDate DATE NOT NULL,
                        displayDate NVARCHAR(20) NOT NULL,
                        recordTime NVARCHAR(20) NOT NULL,
                        shift NVARCHAR(10) NOT NULL,
                        partNumber NVARCHAR(100) NOT NULL DEFAULT '',
                        lotNo NVARCHAR(100) NOT NULL DEFAULT '',
                        circuitNo NVARCHAR(100) NOT NULL DEFAULT '',
                        wireType NVARCHAR(100) NOT NULL DEFAULT '',
                        innerFerruel NVARCHAR(100) NOT NULL DEFAULT '',
                        outerFerruel NVARCHAR(100) NOT NULL DEFAULT '',
                        innerPresence NVARCHAR(20) NOT NULL DEFAULT '',
                        outerPresence NVARCHAR(20) NOT NULL DEFAULT '',
                        crimpHeightMin NVARCHAR(30) NOT NULL DEFAULT '',
                        crimpHeightMax NVARCHAR(30) NOT NULL DEFAULT '',
                        crimpHeightObserved NVARCHAR(30) NOT NULL DEFAULT '',
                        pullForceMin NVARCHAR(30) NOT NULL DEFAULT '',
                        pullForceMax NVARCHAR(30) NOT NULL DEFAULT '',
                        pullForceObserve NVARCHAR(30) NOT NULL DEFAULT '',
                        visualCheck1 NVARCHAR(20) NOT NULL DEFAULT '',
                        visualCheck2 NVARCHAR(20) NOT NULL DEFAULT '',
                        remark NVARCHAR(255) NOT NULL DEFAULT '',
                        imageLabel NVARCHAR(255) NOT NULL DEFAULT '',
                        check1ImagePath NVARCHAR(500) NULL,
                        check2ImagePath NVARCHAR(500) NULL,
                        sourceFile NVARCHAR(255) NULL,
                        createdAt DATETIME DEFAULT GETDATE(),
                        CONSTRAINT UQ_mmi_yy8_ferruel_row UNIQUE (recordDate, recordTime, partNumber, lotNo, circuitNo)
                    )
                `);
            }
            await migrationHelper.ensureIndexExists(
                "mmi_yy8_ferruel_records",
                "IX_mmi_yy8_date_time",
                "CREATE INDEX IX_mmi_yy8_date_time ON mmi_yy8_ferruel_records(recordDate DESC, recordTime DESC)"
            );
            await migrationHelper.ensureIndexExists(
                "mmi_yy8_ferruel_records",
                "IX_mmi_yy8_shift_date",
                "CREATE INDEX IX_mmi_yy8_shift_date ON mmi_yy8_ferruel_records(shift, recordDate DESC)"
            );
            logger.info("mmi_yy8_ferruel_records table verified/created in MSSQL.");
        } catch (err) {
            logger.error("Failed to initialize mmi_yy8_ferruel_records:", err.message);
        }
    }

    static async upsertBatch(records = []) {
        let upserted = 0;
        const mergeSql = `
            MERGE mmi_yy8_ferruel_records AS target
            USING (
                SELECT
                    CAST(? AS DATE) AS recordDate,
                    ? AS recordTime,
                    ? AS partNumber,
                    ? AS lotNo,
                    ? AS circuitNo
            ) AS src
            ON target.recordDate = src.recordDate
               AND target.recordTime = src.recordTime
               AND target.partNumber = src.partNumber
               AND target.lotNo = src.lotNo
               AND target.circuitNo = src.circuitNo
            WHEN MATCHED THEN
                UPDATE SET
                    displayDate = ?,
                    shift = ?,
                    wireType = ?,
                    innerFerruel = ?,
                    outerFerruel = ?,
                    innerPresence = ?,
                    outerPresence = ?,
                    crimpHeightMin = ?,
                    crimpHeightMax = ?,
                    crimpHeightObserved = ?,
                    pullForceMin = ?,
                    pullForceMax = ?,
                    pullForceObserve = ?,
                    visualCheck1 = ?,
                    visualCheck2 = ?,
                    remark = ?,
                    imageLabel = ?,
                    check1ImagePath = COALESCE(?, target.check1ImagePath),
                    check2ImagePath = COALESCE(?, target.check2ImagePath),
                    sourceFile = COALESCE(?, target.sourceFile)
            WHEN NOT MATCHED THEN
                INSERT (
                    recordDate, displayDate, recordTime, shift,
                    partNumber, lotNo, circuitNo, wireType,
                    innerFerruel, outerFerruel, innerPresence, outerPresence,
                    crimpHeightMin, crimpHeightMax, crimpHeightObserved,
                    pullForceMin, pullForceMax, pullForceObserve,
                    visualCheck1, visualCheck2, remark, imageLabel,
                    check1ImagePath, check2ImagePath, sourceFile
                )
                VALUES (
                    src.recordDate, ?, src.recordTime, ?,
                    src.partNumber, src.lotNo, src.circuitNo, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?
                );
        `;

        for (const rec of records) {
            if (!rec.recordDate || rec.recordDate < MIN_RECORD_DATE) continue;
            const shift = computeShiftFromTime(rec.recordTime) || rec.shift || "";
            await executeQuery(mergeSql, [
                rec.recordDate,
                rec.recordTime,
                rec.partNumber,
                rec.lotNo,
                rec.circuitNo,
                // UPDATE
                rec.displayDate,
                shift,
                rec.wireType,
                rec.innerFerruel,
                rec.outerFerruel,
                rec.innerPresence,
                rec.outerPresence,
                rec.crimpHeightMin,
                rec.crimpHeightMax,
                rec.crimpHeightObserved,
                rec.pullForceMin,
                rec.pullForceMax,
                rec.pullForceObserve,
                rec.visualCheck1,
                rec.visualCheck2,
                rec.remark,
                rec.imageLabel,
                rec.check1ImagePath || null,
                rec.check2ImagePath || null,
                rec.sourceFile || null,
                // INSERT
                rec.displayDate,
                shift,
                rec.wireType,
                rec.innerFerruel,
                rec.outerFerruel,
                rec.innerPresence,
                rec.outerPresence,
                rec.crimpHeightMin,
                rec.crimpHeightMax,
                rec.crimpHeightObserved,
                rec.pullForceMin,
                rec.pullForceMax,
                rec.pullForceObserve,
                rec.visualCheck1,
                rec.visualCheck2,
                rec.remark,
                rec.imageLabel,
                rec.check1ImagePath || null,
                rec.check2ImagePath || null,
                rec.sourceFile || null,
            ]);
            upserted += 1;
        }
        return upserted;
    }

    static async getPaginated({
        page = 1,
        limit = 20,
        date = "",
        month = "",
        shift = "",
        status = "",
        search = "",
        partNumber = "",
        lotNo = "",
        circuitNo = "",
        wireType = "",
        innerPresence = "",
        outerPresence = "",
        visualCheck1 = "",
        visualCheck2 = "",
        remark = "",
        columnFilters = null,
        sortBy = "",
        sortDir = "DESC",
    } = {}) {
        const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
        const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
        const offset = (safePage - 1) * safeLimit;

        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
            now.getDate()
        ).padStart(2, "0")}`;

        const whereParts = ["recordDate >= CAST(? AS DATE)"];
        const params = [MIN_RECORD_DATE];

        if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
            whereParts.push("recordDate = CAST(? AS DATE)");
            params.push(date);
        } else if (month && /^\d{4}-\d{2}$/.test(month)) {
            const [mYr, mMo] = month.split("-").map((n) => Number.parseInt(n, 10));
            whereParts.push("YEAR(recordDate) = ? AND MONTH(recordDate) = ?");
            params.push(mYr, mMo);
        }
        if (shift && ["A", "B", "C"].includes(shift.toUpperCase())) {
            whereParts.push("shift = ?");
            params.push(shift.toUpperCase());
        }
        if (status && status.toUpperCase() === "NG") {
            whereParts.push("(visualCheck1 = 'NG' OR visualCheck2 = 'NG')");
        } else if (status && status.toUpperCase() === "OK") {
            whereParts.push("(visualCheck1 = 'OK' AND (visualCheck2 = 'OK' OR visualCheck2 = ''))");
        }
        if (partNumber && partNumber.trim()) {
            whereParts.push("partNumber LIKE ?");
            params.push(`%${partNumber.trim()}%`);
        }
        if (lotNo && lotNo.trim()) {
            whereParts.push("lotNo LIKE ?");
            params.push(`%${lotNo.trim()}%`);
        }
        if (circuitNo && circuitNo.trim()) {
            whereParts.push("circuitNo LIKE ?");
            params.push(`%${circuitNo.trim()}%`);
        }
        if (wireType && wireType.trim()) {
            whereParts.push("wireType LIKE ?");
            params.push(`%${wireType.trim()}%`);
        }
        if (innerPresence && ["OK", "NG"].includes(innerPresence.toUpperCase())) {
            whereParts.push("innerPresence = ?");
            params.push(innerPresence.toUpperCase());
        }
        if (outerPresence && ["OK", "NG"].includes(outerPresence.toUpperCase())) {
            whereParts.push("outerPresence = ?");
            params.push(outerPresence.toUpperCase());
        }
        if (visualCheck1 && ["OK", "NG"].includes(visualCheck1.toUpperCase())) {
            whereParts.push("visualCheck1 = ?");
            params.push(visualCheck1.toUpperCase());
        }
        if (visualCheck2 && ["OK", "NG"].includes(visualCheck2.toUpperCase())) {
            whereParts.push("visualCheck2 = ?");
            params.push(visualCheck2.toUpperCase());
        }
        if (remark && remark.trim()) {
            whereParts.push("remark LIKE ?");
            params.push(`%${remark.trim()}%`);
        }
        if (search && search.trim()) {
            const like = `%${search.trim()}%`;
            whereParts.push("(partNumber LIKE ? OR lotNo LIKE ? OR circuitNo LIKE ? OR remark LIKE ?)");
            params.push(like, like, like, like);
        }

        // Excel-style multi-select column filters
        let parsedColFilters = columnFilters;
        if (typeof columnFilters === "string" && columnFilters.trim()) {
            try {
                parsedColFilters = JSON.parse(columnFilters);
            } catch {
                parsedColFilters = null;
            }
        }
        if (parsedColFilters && typeof parsedColFilters === "object") {
            for (const [colKey, values] of Object.entries(parsedColFilters)) {
                const colExpr = FILTERABLE_COL_MAP[colKey];
                if (!colExpr || !Array.isArray(values) || values.length === 0) continue;
                const cleaned = values.map((v) => String(v ?? ""));
                const placeholders = cleaned.map(() => "?").join(",");
                whereParts.push(`${colExpr} IN (${placeholders})`);
                params.push(...cleaned);
            }
        }

        const whereSql = whereParts.join(" AND ");

        const sortColExpr = FILTERABLE_COL_MAP[sortBy];
        const safeSortDir = String(sortDir || "").toUpperCase() === "ASC" ? "ASC" : "DESC";
        const orderBySql = sortColExpr
            ? `${sortColExpr} ${safeSortDir}, id DESC`
            : `recordDate DESC, recordTime DESC, id DESC`;

        const [countRows] = await executeQuery(
            `SELECT COUNT(*) AS total FROM mmi_yy8_ferruel_records WHERE ${whereSql}`,
            params
        );
        const total = Number(countRows?.[0]?.total || 0);

        const [todayRows] = await executeQuery(
            `SELECT COUNT(*) AS todayCount FROM mmi_yy8_ferruel_records WHERE recordDate = CAST(? AS DATE)`,
            [todayIso]
        );
        const todayCount = Number(todayRows?.[0]?.todayCount || 0);

        const summaryMonth =
            month && /^\d{4}-\d{2}$/.test(month)
                ? month
                : date && /^\d{4}-\d{2}-\d{2}$/.test(date)
                  ? date.slice(0, 7)
                  : todayIso.slice(0, 7);
        const [yrStr, moStr] = summaryMonth.split("-");
        const targetYearNum = Number.parseInt(yrStr, 10);
        const targetMonthNum = Number.parseInt(moStr, 10);
        const daysInMonth = new Date(targetYearNum, targetMonthNum, 0).getDate();

        const [monthRows] = await executeQuery(
            `SELECT
                CONVERT(VARCHAR(10), recordDate, 23) AS dayIso,
                COUNT(*) AS totalCount,
                SUM(CASE WHEN (visualCheck1 = 'OK' AND (visualCheck2 = 'OK' OR visualCheck2 = '')) THEN 1 ELSE 0 END) AS okCount,
                SUM(CASE WHEN (visualCheck1 = 'NG' OR visualCheck2 = 'NG') THEN 1 ELSE 0 END) AS ngCount
             FROM mmi_yy8_ferruel_records
             WHERE YEAR(recordDate) = ? AND MONTH(recordDate) = ?
             GROUP BY CONVERT(VARCHAR(10), recordDate, 23)
             ORDER BY dayIso ASC`,
            [targetYearNum, targetMonthNum]
        );

        const byDay = new Map();
        for (const r of monthRows || []) {
            byDay.set(String(r.dayIso), {
                total: Number(r.totalCount || 0),
                ok: Number(r.okCount || 0),
                ng: Number(r.ngCount || 0),
            });
        }

        const monthlyDailySeries = [];
        let monthTotal = 0;
        let monthOk = 0;
        let monthNg = 0;
        for (let d = 1; d <= daysInMonth; d++) {
            const dayStr = String(d).padStart(2, "0");
            const dayIso = `${yrStr}-${moStr}-${dayStr}`;
            const stats = byDay.get(dayIso) || { total: 0, ok: 0, ng: 0 };
            monthTotal += stats.total;
            monthOk += stats.ok;
            monthNg += stats.ng;
            monthlyDailySeries.push({
                date: dayIso,
                label: dayStr,
                total: stats.total,
                ok: stats.ok,
                ng: stats.ng,
            });
        }

        const dailySummary = {
            month: `${yrStr}-${moStr}`,
            total: monthTotal,
            ok: monthOk,
            ng: monthNg,
        };

        const [rows] = await executeQuery(
            `SELECT
                id,
                CONVERT(VARCHAR(10), recordDate, 23) AS recordDate,
                displayDate,
                recordTime,
                shift,
                partNumber,
                lotNo,
                circuitNo,
                wireType,
                innerFerruel,
                outerFerruel,
                innerPresence,
                outerPresence,
                crimpHeightMin,
                crimpHeightMax,
                crimpHeightObserved,
                pullForceMin,
                pullForceMax,
                pullForceObserve,
                visualCheck1,
                visualCheck2,
                remark,
                imageLabel,
                check1ImagePath,
                check2ImagePath,
                sourceFile
             FROM mmi_yy8_ferruel_records
             WHERE ${whereSql}
             ORDER BY ${orderBySql}
             OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`,
            [...params, offset, safeLimit]
        );

        return {
            records: rows || [],
            total,
            todayCount,
            dailySummary,
            monthlyDailySeries,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        };
    }

    static async getDistinctColumnValues({ column, q = "" }) {
        const colExpr = FILTERABLE_COL_MAP[column];
        if (!colExpr) return [];

        const whereParts = ["recordDate >= CAST(? AS DATE)"];
        const params = [MIN_RECORD_DATE];

        if (q && q.trim()) {
            whereParts.push(`CAST(${colExpr} AS NVARCHAR(255)) LIKE ?`);
            params.push(`%${q.trim()}%`);
        }

        const [rows] = await executeQuery(
            `SELECT DISTINCT TOP 200 ${colExpr} AS val
             FROM mmi_yy8_ferruel_records
             WHERE ${whereParts.join(" AND ")}
             ORDER BY ${colExpr} ASC`,
            params
        );
        return (rows || []).map((r) => (r.val === null || r.val === undefined ? "" : String(r.val)));
    }
}

export default Yy8FerruelRecord;
