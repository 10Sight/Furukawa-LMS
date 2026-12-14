import { executeMisQuery, getMisConnectionMeta } from "../services/misRemoteDb.service.js";
import Yy8MisRecord from "../models/yy8MisRecord.model.js";
import Yy8VisualImage from "../models/yy8VisualImage.model.js";

const DEFAULT_STATIONS = [
    { code: "B", label: "Torque" },
    { code: "C", label: "Dimension" },
    { code: "D", label: "ECT" },
    { code: "L", label: "HVoltage" },
    { code: "F", label: "Visual" },
];

function getTodayYmdLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function addOneDayYmd(ymd) {
    const [y, m, d] = ymd.split("-").map(Number);
    const dt = new Date(y, m - 1, d + 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function normalizeYmd(raw, fallback) {
    const s = String(raw || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    return fallback;
}

export const getYy8VisualInspectionOptions = async (_req, res) => {
    try {
        const lineRows = await executeMisQuery(
            `SELECT DISTINCT LTRIM(RTRIM(LINE_NO)) AS lineNo
             FROM dbo.dpol
             WHERE Date >= DATEADD(day, -30, GETDATE())
               AND LINE_NO IS NOT NULL
               AND LTRIM(RTRIM(LINE_NO)) <> ''
             ORDER BY lineNo ASC`
        );

        const lines = (lineRows || [])
            .map((r) => r.lineNo)
            .filter(Boolean);

        return res.status(200).json({
            ok: true,
            stations: DEFAULT_STATIONS,
            lines,
            source: getMisConnectionMeta(),
        });
    } catch (error) {
        const meta = getMisConnectionMeta();
        return res.status(503).json({
            ok: false,
            error: `Failed to connect to MIS SQL Server (${meta.host}/${meta.database}): ${error.message}`,
            stations: DEFAULT_STATIONS,
            lines: ["LK"],
            source: meta,
        });
    }
};

export const getYy8VisualInspectionRecords = async (req, res) => {
    const today = getTodayYmdLocal();
    const dateFrom = normalizeYmd(req.query.dateFrom, today);
    const dateTo = normalizeYmd(req.query.dateTo, today);
    const dateToExclusive = addOneDayYmd(dateTo);

    const rawStation = String(req.query.station ?? "VISUAL").trim().toUpperCase();
    const rawLine = String(req.query.lineNo ?? "LK").trim();
    const lineNo = rawLine && rawLine.toUpperCase() !== "ALL" ? rawLine : "ALL";
    const search = String(req.query.search || "").trim();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));

    let syncError = null;
    try {
        // Sync rows for the requested date range (+ optional line) from remote MIS into local mmi_yy8_mis_records
        const remoteParams = [dateFrom, dateToExclusive];
        const remoteWhere = ["d.Date >= @p0", "d.Date < @p1"];
        if (lineNo !== "ALL") {
            remoteWhere.push(`UPPER(LTRIM(RTRIM(d.LINE_NO))) = UPPER(@p${remoteParams.length})`);
            remoteParams.push(lineNo);
        }

        const remoteRows = await executeMisQuery(
            `
            WITH RankedMis AS (
                SELECT
                    CONVERT(VARCHAR(19), d.Date, 120) AS Date,
                    LTRIM(RTRIM(d.i_code))   AS ITEMNAME,
                    LTRIM(RTRIM(d.LINE_NO))  AS LNO,
                    LTRIM(RTRIM(d.bat_no))   AS HarnessTag,
                    LTRIM(RTRIM(d.bin_no))   AS Bin_No,
                    d.pkd_yn,
                    LTRIM(RTRIM(d.r_code))   AS Routing,
                    d.dt_B                   AS Torque,
                    d.dt_C                   AS Dimension,
                    d.dt_D                   AS ECT,
                    d.dt_l                   AS HVoltage,
                    d.dt_F                   AS Visual,
                    ROW_NUMBER() OVER (
                        PARTITION BY LTRIM(RTRIM(d.bat_no))
                        ORDER BY
                            CASE
                                WHEN d.bin_no IS NOT NULL AND LTRIM(RTRIM(d.bin_no)) <> '' THEN 0
                                ELSE 1
                            END,
                            d.Date DESC
                    ) AS rn
                FROM dbo.dpol d
                WHERE ${remoteWhere.join(" AND ")}
                  AND d.bat_no IS NOT NULL
                  AND LTRIM(RTRIM(d.bat_no)) <> ''
            )
            SELECT
                Date, ITEMNAME, LNO, HarnessTag, Bin_No, pkd_yn,
                Routing, Torque, Dimension, ECT, HVoltage, Visual
            FROM RankedMis
            WHERE rn = 1
            `,
            remoteParams
        );

        await Yy8MisRecord.upsertBatch(remoteRows);
        if (remoteRows && remoteRows.length > 0) {
            const syncedDates = Array.from(
                new Set(remoteRows.map((r) => String(r.Date || "").slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
            );
            for (const ymd of syncedDates) {
                await Yy8VisualImage.matchImagesForDate(ymd).catch(() => {});
            }
        }
    } catch (error) {
        syncError = error?.message || "Remote MIS sync failed";
    }

    try {
        const result = await Yy8MisRecord.queryRecords({
            dateFrom,
            dateToExclusive,
            station: rawStation,
            lineNo,
            search,
            page,
            limit,
        });

        if ((rawStation === "VISUAL" || rawStation === "F") && Array.isArray(result.records) && result.records.length > 0) {
            try {
                const imgMap = await Yy8VisualImage.getImagesMapForRecords(result.records);
                result.records = result.records.map((rec) => ({
                    ...rec,
                    visualImages: imgMap.get(rec.HarnessTag) || [],
                }));
            } catch (imgErr) {
                console.warn("[YY8 Visual Inspection] Failed to attach visual images:", imgErr?.message);
            }
        }

        return res.status(200).json({
            ok: true,
            ...result,
            filters: {
                dateFrom,
                dateTo,
                station: rawStation || "ALL",
                lineNo,
            },
            syncWarning: syncError,
            source: getMisConnectionMeta(),
            fetchedAt: new Date().toISOString(),
        });
    } catch (dbErr) {
        const meta = getMisConnectionMeta();
        return res.status(503).json({
            ok: false,
            error: syncError || dbErr?.message || `Failed to fetch data from ${meta.host}/${meta.database}`,
            records: [],
            totalRecords: 0,
            page: 1,
            limit,
            totalPages: 1,
            source: meta,
        });
    }
};
