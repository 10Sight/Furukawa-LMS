import { executeQuery } from "../../db/mssqlHelper.js";

const MONTHS = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/**
 * Parses timestamps found in dbo.dpol.dt_F (Visual column), e.g.:
 *   "ROSHNI; 14-Dec-26 14:18:09 ; 14-Dec-2026 14:18:11"
 *   "POOJA ; 27-Nov-26 11:40:59 ; 27-Nov-2026 11:41:41"
 * Returns epoch milliseconds of the end timestamp (or start timestamp if only one), or null.
 */
export function parseDtFTimestampMs(dtFValue) {
    if (!dtFValue) return null;
    const str = String(dtFValue);
    const re = /(\d{1,2})-([A-Za-z]{3})-(\d{2,4})\s+(\d{1,2}):(\d{2}):(\d{2})/g;
    const matches = [];
    let m;
    while ((m = re.exec(str)) !== null) {
        const day = Number.parseInt(m[1], 10);
        const month = MONTHS[m[2].toLowerCase()];
        let year = Number.parseInt(m[3], 10);
        if (year < 100) year += 2000;
        const hour = Number.parseInt(m[4], 10);
        const min = Number.parseInt(m[5], 10);
        const sec = Number.parseInt(m[6], 10);
        if (month === undefined) continue;
        // Treat timestamps consistently in local/server wall-clock time
        const dt = new Date(year, month, day, hour, min, sec, 0);
        if (!Number.isNaN(dt.getTime())) {
            matches.push(dt.getTime());
        }
    }
    if (matches.length === 0) return null;
    // Use end timestamp (last match) as the completion of visual inspection
    return matches[matches.length - 1];
}

/**
 * Parses an ISO/SQL datetime string ("2026-12-14 14:19:50" or Date) into local wall-clock epoch ms.
 */
function parseSqlDateTimeMs(val) {
    if (!val) return null;
    if (val instanceof Date) return val.getTime();
    const s = String(val).trim().replace("T", " ").slice(0, 19);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    const dt = new Date(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        Number(m[4]),
        Number(m[5]),
        Number(m[6]),
        0
    );
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

let tableEnsured = false;

class Yy8VisualImage {
    static async ensureTable() {
        if (tableEnsured) return;
        await executeQuery(
            `
            IF OBJECT_ID('dbo.mmi_yy8_visual_images', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.mmi_yy8_visual_images (
                    id INT IDENTITY(1,1) PRIMARY KEY,
                    misRecordId INT NULL,
                    harnessTag NVARCHAR(120) NULL,
                    programNo NVARCHAR(20) NOT NULL,
                    triggerNo NVARCHAR(20) NULL,
                    captureTime DATETIME NOT NULL,
                    captureDate DATE NOT NULL,
                    totalStatus NVARCHAR(10) NOT NULL,
                    inspectionMs INT NULL,
                    imagePath NVARCHAR(500) NOT NULL,
                    matchedDeltaSec INT NULL,
                    createdAt DATETIME NOT NULL DEFAULT GETDATE(),
                    CONSTRAINT UQ_mmi_yy8_visual_images_path UNIQUE (imagePath)
                );
                CREATE INDEX IX_mmi_yy8_visual_images_date ON dbo.mmi_yy8_visual_images (captureDate, misRecordId);
                CREATE INDEX IX_mmi_yy8_visual_images_misId ON dbo.mmi_yy8_visual_images (misRecordId);
                CREATE INDEX IX_mmi_yy8_visual_images_tag ON dbo.mmi_yy8_visual_images (harnessTag);
            END
            `,
            [],
            { label: "Yy8VisualImage.ensureTable" }
        );
        tableEnsured = true;
    }

    static async upsertBatch(items = []) {
        await this.ensureTable();
        if (!Array.isArray(items) || items.length === 0) return { inserted: 0, affectedDates: [] };

        let inserted = 0;
        const affectedDates = new Set();

        for (const item of items) {
            if (!item?.imagePath || !item?.captureTime || !item?.programNo) continue;
            const captureDate = String(item.captureDate || item.captureTime.slice(0, 10));
            affectedDates.add(captureDate);

            const [rows] = await executeQuery(
                `
                MERGE dbo.mmi_yy8_visual_images AS target
                USING (SELECT ? AS imagePath) AS src
                ON target.imagePath = src.imagePath
                WHEN NOT MATCHED THEN
                    INSERT (
                        programNo, triggerNo, captureTime, captureDate,
                        totalStatus, inspectionMs, imagePath
                    )
                    VALUES (
                        ?, ?, CAST(? AS DATETIME), CAST(? AS DATE),
                        ?, ?, ?
                    );
                `,
                [
                    item.imagePath,
                    String(item.programNo).slice(0, 20),
                    item.triggerNo ? String(item.triggerNo).slice(0, 20) : null,
                    item.captureTime,
                    captureDate,
                    String(item.totalStatus || "OK").toUpperCase().slice(0, 10),
                    Number.isFinite(Number(item.inspectionMs)) ? Number(item.inspectionMs) : null,
                    item.imagePath,
                ],
                { label: "Yy8VisualImage.upsert" }
            );
            if (rows) inserted += 1;
        }

        return { inserted, affectedDates: Array.from(affectedDates) };
    }

    /**
     * Matches unmatched visual images on a given date (YYYY-MM-DD) against mmi_yy8_mis_records
     * using the parsed dt_F (visual) timestamp.
     *
     * Strategy:
     * 1. Each Program No. (e.g. P006, P007) has its OK images matched 1-to-1 by nearest timestamp
     *    within +/- windowSec (after applying clockOffsetSec) to deduplicated MIS records.
     * 2. Remaining unmatched NG images are linked to the nearest MIS record within windowSec
     *    so operator NG retries are preserved alongside final OK images.
     */
    static async matchImagesForDate(ymd) {
        await this.ensureTable();
        if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return { matched: 0 };

        const clockOffsetSec = Number.parseInt(process.env.YY8_VISUAL_CLOCK_OFFSET_SEC || "0", 10) || 0;
        const windowSec = Math.max(15, Number.parseInt(process.env.YY8_VISUAL_MATCH_WINDOW_SEC || "120", 10) || 120);
        const windowMs = windowSec * 1000;
        const offsetMs = clockOffsetSec * 1000;

        // 1. Load deduplicated MIS records for the date that have a visual (dt_F) timestamp
        const [misRows] = await executeQuery(
            `
            WITH Ranked AS (
                SELECT
                    id,
                    harnessTag,
                    visual,
                    recordDate,
                    ROW_NUMBER() OVER (
                        PARTITION BY harnessTag
                        ORDER BY
                            CASE WHEN binNo IS NOT NULL AND LTRIM(RTRIM(binNo)) <> '' THEN 0 ELSE 1 END,
                            recordDate DESC,
                            id DESC
                    ) AS rn
                FROM mmi_yy8_mis_records
                WHERE recordDate >= CAST(? AS DATETIME)
                  AND recordDate < DATEADD(day, 1, CAST(? AS DATETIME))
                  AND visual IS NOT NULL
                  AND LTRIM(RTRIM(visual)) <> ''
            )
            SELECT id, harnessTag, visual, CONVERT(VARCHAR(19), recordDate, 120) AS recordDateStr
            FROM Ranked
            WHERE rn = 1
            `,
            [ymd, ymd],
            { label: "Yy8VisualImage.loadMisForMatch" }
        );

        if (!misRows || misRows.length === 0) return { matched: 0 };

        const parsedMis = [];
        for (const r of misRows) {
            const tsMs = parseDtFTimestampMs(r.visual) ?? parseSqlDateTimeMs(r.recordDateStr);
            if (tsMs !== null) {
                parsedMis.push({
                    id: r.id,
                    harnessTag: r.harnessTag,
                    tsMs,
                });
            }
        }
        if (parsedMis.length === 0) return { matched: 0 };

        // 2. Load unmatched images for the date
        const [imgRows] = await executeQuery(
            `
            SELECT
                id,
                programNo,
                CONVERT(VARCHAR(19), captureTime, 120) AS captureTimeStr,
                totalStatus
            FROM dbo.mmi_yy8_visual_images
            WHERE captureDate = CAST(? AS DATE)
              AND misRecordId IS NULL
            ORDER BY captureTime ASC, id ASC
            `,
            [ymd],
            { label: "Yy8VisualImage.loadUnmatchedImages" }
        );

        if (!imgRows || imgRows.length === 0) return { matched: 0 };

        // Also check which (misRecordId, programNo) already have an OK image so we don't double-assign OKs
        const [existingOkRows] = await executeQuery(
            `
            SELECT misRecordId, programNo
            FROM dbo.mmi_yy8_visual_images
            WHERE captureDate = CAST(? AS DATE)
              AND misRecordId IS NOT NULL
              AND totalStatus = 'OK'
            `,
            [ymd],
            { label: "Yy8VisualImage.loadExistingOk" }
        );
        const alreadyAssignedOk = new Set(
            (existingOkRows || []).map((r) => `${r.misRecordId}::${r.programNo}`)
        );

        // Group OK images by programNo for 1-to-1 nearest-timestamp assignment
        const okByProg = new Map();
        const ngImages = [];

        for (const img of imgRows) {
            const imgMs = parseSqlDateTimeMs(img.captureTimeStr);
            if (imgMs === null) continue;
            const adjustedMs = imgMs + offsetMs;
            const item = {
                id: img.id,
                programNo: img.programNo,
                totalStatus: String(img.totalStatus || "").toUpperCase(),
                adjustedMs,
            };
            if (item.totalStatus === "OK") {
                if (!okByProg.has(item.programNo)) okByProg.set(item.programNo, []);
                okByProg.get(item.programNo).push(item);
            } else {
                ngImages.push(item);
            }
        }

        const updates = [];

        // Greedy global nearest-pair matching per program for OK images
        for (const [prog, imgs] of okByProg.entries()) {
            const candidates = [];
            for (const img of imgs) {
                for (const mis of parsedMis) {
                    if (alreadyAssignedOk.has(`${mis.id}::${prog}`)) continue;
                    const deltaMs = img.adjustedMs - mis.tsMs;
                    const absDelta = Math.abs(deltaMs);
                    if (absDelta <= windowMs) {
                        candidates.push({ img, mis, absDelta, deltaSec: Math.round(deltaMs / 1000) });
                    }
                }
            }
            candidates.sort((a, b) => a.absDelta - b.absDelta);

            const usedImgs = new Set();
            const usedMis = new Set();
            for (const c of candidates) {
                if (usedImgs.has(c.img.id) || usedMis.has(c.mis.id)) continue;
                usedImgs.add(c.img.id);
                usedMis.add(c.mis.id);
                alreadyAssignedOk.add(`${c.mis.id}::${prog}`);
                updates.push({
                    imageId: c.img.id,
                    misRecordId: c.mis.id,
                    harnessTag: c.mis.harnessTag,
                    deltaSec: c.deltaSec,
                });
            }
        }

        // Attach NG retries to nearest MIS record within windowMs
        for (const img of ngImages) {
            let best = null;
            for (const mis of parsedMis) {
                const deltaMs = img.adjustedMs - mis.tsMs;
                const absDelta = Math.abs(deltaMs);
                if (absDelta <= windowMs && (!best || absDelta < best.absDelta)) {
                    best = { mis, absDelta, deltaSec: Math.round(deltaMs / 1000) };
                }
            }
            if (best) {
                updates.push({
                    imageId: img.id,
                    misRecordId: best.mis.id,
                    harnessTag: best.mis.harnessTag,
                    deltaSec: best.deltaSec,
                });
            }
        }

        for (const u of updates) {
            await executeQuery(
                `
                UPDATE dbo.mmi_yy8_visual_images
                SET misRecordId = ?, harnessTag = ?, matchedDeltaSec = ?
                WHERE id = ?
                `,
                [u.misRecordId, u.harnessTag, u.deltaSec, u.imageId],
                { label: "Yy8VisualImage.assignMatch" }
            );
        }

        return { matched: updates.length };
    }

    /**
     * Fetches matched images keyed by harnessTag (and misRecordId) for a list of records.
     */
    static async getImagesMapForRecords(records = []) {
        await this.ensureTable();
        const tags = Array.from(new Set(records.map((r) => r.HarnessTag).filter(Boolean)));
        if (tags.length === 0) return new Map();

        const placeholders = tags.map(() => "?").join(", ");
        const [rows] = await executeQuery(
            `
            SELECT
                id,
                misRecordId,
                harnessTag,
                programNo,
                triggerNo,
                CONVERT(VARCHAR(19), captureTime, 120) AS captureTime,
                totalStatus,
                inspectionMs,
                imagePath,
                matchedDeltaSec
            FROM dbo.mmi_yy8_visual_images
            WHERE harnessTag IN (${placeholders})
            ORDER BY captureTime ASC, programNo ASC, id ASC
            `,
            tags,
            { label: "Yy8VisualImage.getByTags" }
        );

        const map = new Map();
        for (const row of rows || []) {
            if (!row.harnessTag) continue;
            if (!map.has(row.harnessTag)) map.set(row.harnessTag, []);
            map.get(row.harnessTag).push({
                id: row.id,
                programNo: row.programNo,
                triggerNo: row.triggerNo,
                captureTime: row.captureTime,
                totalStatus: row.totalStatus,
                inspectionMs: row.inspectionMs,
                imagePath: row.imagePath,
                matchedDeltaSec: row.matchedDeltaSec,
            });
        }
        return map;
    }
}

export default Yy8VisualImage;
