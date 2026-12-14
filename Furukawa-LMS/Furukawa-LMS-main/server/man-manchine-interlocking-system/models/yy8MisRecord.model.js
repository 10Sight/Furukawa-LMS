import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";

const STATION_DB_COL_MAP = {
    TORQUE: "torque",
    B: "torque",
    DIMENSION: "dimension",
    C: "dimension",
    ECT: "ect",
    D: "ect",
    HVOLTAGE: "hVoltage",
    L: "hVoltage",
    VISUAL: "visual",
    F: "visual",
};

class Yy8MisRecord {
    static async init() {
        try {
            if (!await migrationHelper.tableExists("mmi_yy8_mis_records")) {
                await executeQuery(`
                    CREATE TABLE mmi_yy8_mis_records (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        recordDate DATETIME NOT NULL,
                        itemName NVARCHAR(100) NULL,
                        [lineNo] NVARCHAR(30) NOT NULL,
                        harnessTag NVARCHAR(150) NOT NULL,
                        binNo NVARCHAR(150) NULL,
                        pkdYn NVARCHAR(255) NULL,
                        routing NVARCHAR(100) NULL,
                        torque NVARCHAR(255) NULL,
                        dimension NVARCHAR(255) NULL,
                        ect NVARCHAR(255) NULL,
                        hVoltage NVARCHAR(255) NULL,
                        visual NVARCHAR(255) NULL,
                        syncedAt DATETIME NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT UQ_mmi_yy8_mis UNIQUE (harnessTag, recordDate, [lineNo])
                    )
                `);
                await migrationHelper.ensureIndexExists(
                    "mmi_yy8_mis_records",
                    "IX_mmi_yy8_mis_date_line",
                    "CREATE INDEX IX_mmi_yy8_mis_date_line ON mmi_yy8_mis_records(recordDate DESC, [lineNo])"
                );
            }
            logger.info("mmi_yy8_mis_records table verified/created in MSSQL.");
        } catch (err) {
            logger.error("Failed to initialize mmi_yy8_mis_records:", err.message);
        }
    }

    static async upsertBatch(rows = []) {
        if (!Array.isArray(rows) || rows.length === 0) return 0;

        const CHUNK_SIZE = 50;
        let upserted = 0;

        for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            const chunk = rows.slice(i, i + CHUNK_SIZE).map((r) => ({
                recordDate: String(r.Date || "").slice(0, 19),
                itemName: r.ITEMNAME ?? null,
                lineNo: String(r.LNO || "").trim(),
                harnessTag: String(r.HarnessTag || "").trim(),
                binNo: r.Bin_No ?? null,
                pkdYn: r.pkd_yn ?? null,
                routing: r.Routing ?? null,
                torque: r.Torque ?? null,
                dimension: r.Dimension ?? null,
                ect: r.ECT ?? null,
                hVoltage: r.HVoltage ?? null,
                visual: r.Visual ?? null,
            })).filter((r) => r.recordDate && r.harnessTag && r.lineNo);

            if (chunk.length === 0) continue;

            const valuePlaceholders = chunk
                .map(() => "(CAST(? AS DATETIME), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
                .join(", ");

            const flatParams = [];
            for (const r of chunk) {
                flatParams.push(
                    r.recordDate,
                    r.itemName,
                    r.lineNo,
                    r.harnessTag,
                    r.binNo,
                    r.pkdYn,
                    r.routing,
                    r.torque,
                    r.dimension,
                    r.ect,
                    r.hVoltage,
                    r.visual
                );
            }

            await executeQuery(
                `
                MERGE mmi_yy8_mis_records AS target
                USING (
                    VALUES ${valuePlaceholders}
                ) AS src (
                    recordDate, itemName, [lineNo], harnessTag, binNo, pkdYn,
                    routing, torque, dimension, ect, hVoltage, visual
                )
                ON target.harnessTag = src.harnessTag
                   AND target.recordDate = src.recordDate
                   AND target.[lineNo] = src.[lineNo]
                WHEN MATCHED THEN
                    UPDATE SET
                        itemName = src.itemName,
                        binNo = src.binNo,
                        pkdYn = src.pkdYn,
                        routing = src.routing,
                        torque = src.torque,
                        dimension = src.dimension,
                        ect = src.ect,
                        hVoltage = src.hVoltage,
                        visual = src.visual,
                        syncedAt = GETDATE()
                WHEN NOT MATCHED THEN
                    INSERT (
                        recordDate, itemName, [lineNo], harnessTag, binNo, pkdYn,
                        routing, torque, dimension, ect, hVoltage, visual, syncedAt
                    )
                    VALUES (
                        src.recordDate, src.itemName, src.[lineNo], src.harnessTag, src.binNo, src.pkdYn,
                        src.routing, src.torque, src.dimension, src.ect, src.hVoltage, src.visual, GETDATE()
                    );
                `,
                flatParams,
                { label: "Yy8MisRecord.upsertBatch" }
            );
            upserted += chunk.length;
        }

        return upserted;
    }

    static async queryRecords({
        dateFrom,
        dateToExclusive,
        station = "VISUAL",
        lineNo = "LK",
        search = "",
        page = 1,
        limit = 50,
    }) {
        const whereClauses = ["recordDate >= CAST(? AS DATETIME)", "recordDate < CAST(? AS DATETIME)"];
        const params = [dateFrom, dateToExclusive];

        if (lineNo && lineNo.toUpperCase() !== "ALL") {
            whereClauses.push("UPPER(LTRIM(RTRIM([lineNo]))) = UPPER(?)");
            params.push(lineNo);
        }

        const stationKey = String(station || "").trim().toUpperCase();
        const dbCol = stationKey && stationKey !== "ALL" ? STATION_DB_COL_MAP[stationKey] : null;
        if (dbCol) {
            whereClauses.push(`${dbCol} IS NOT NULL AND LTRIM(RTRIM(${dbCol})) <> ''`);
        }

        if (search) {
            const like = `%${search}%`;
            whereClauses.push(
                "(itemName LIKE ? OR harnessTag LIKE ? OR binNo LIKE ? OR routing LIKE ? OR dimension LIKE ? OR ect LIKE ? OR hVoltage LIKE ? OR visual LIKE ?)"
            );
            params.push(like, like, like, like, like, like, like, like);
        }

        const whereSql = whereClauses.join(" AND ");
        const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
        const safeLimit = Math.min(200, Math.max(1, Number.parseInt(limit, 10) || 50));
        const offset = (safePage - 1) * safeLimit;

        const [countRows] = await executeQuery(
            `
            WITH Deduplicated AS (
                SELECT
                    id,
                    ROW_NUMBER() OVER (
                        PARTITION BY harnessTag
                        ORDER BY
                            CASE
                                WHEN binNo IS NOT NULL AND LTRIM(RTRIM(binNo)) <> '' THEN 0
                                ELSE 1
                            END,
                            recordDate DESC,
                            id DESC
                    ) AS rn
                FROM mmi_yy8_mis_records
                WHERE ${whereSql}
            )
            SELECT COUNT(*) AS totalCount
            FROM Deduplicated
            WHERE rn = 1
            `,
            params,
            { label: "Yy8MisRecord.count" }
        );

        const [records] = await executeQuery(
            `
            WITH Deduplicated AS (
                SELECT
                    recordDate,
                    itemName,
                    [lineNo],
                    harnessTag,
                    binNo,
                    pkdYn,
                    routing,
                    torque,
                    dimension,
                    ect,
                    hVoltage,
                    visual,
                    ROW_NUMBER() OVER (
                        PARTITION BY harnessTag
                        ORDER BY
                            CASE
                                WHEN binNo IS NOT NULL AND LTRIM(RTRIM(binNo)) <> '' THEN 0
                                ELSE 1
                            END,
                            recordDate DESC,
                            id DESC
                    ) AS rn
                FROM mmi_yy8_mis_records
                WHERE ${whereSql}
            )
            SELECT
                CONVERT(VARCHAR(19), recordDate, 120) AS Date,
                itemName    AS ITEMNAME,
                [lineNo]    AS LNO,
                harnessTag  AS HarnessTag,
                binNo       AS Bin_No,
                pkdYn       AS pkd_yn,
                routing     AS Routing,
                torque      AS Torque,
                dimension   AS Dimension,
                ect         AS ECT,
                hVoltage    AS HVoltage,
                visual      AS Visual
            FROM Deduplicated
            WHERE rn = 1
            ORDER BY recordDate DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            `,
            [...params, offset, safeLimit],
            { label: "Yy8MisRecord.list" }
        );

        const totalRecords = Number(countRows?.[0]?.totalCount || 0);
        const totalPages = Math.max(1, Math.ceil(totalRecords / safeLimit));

        return {
            records: records || [],
            totalRecords,
            page: safePage,
            limit: safeLimit,
            totalPages,
        };
    }
}

export default Yy8MisRecord;
