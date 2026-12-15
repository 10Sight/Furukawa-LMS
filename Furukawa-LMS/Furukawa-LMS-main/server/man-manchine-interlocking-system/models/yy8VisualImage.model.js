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
     * Monotonic (order-preserving) minimum-cost alignment between sorted `imgs` and sorted `misList`.
     * Uses dynamic programming (banded when n*m is large) so chronological 1-to-1 matching
     * is ALWAYS preserved regardless of batch size, without falling back to greedy matching.
     *
     * @param imgs sorted by captureMs ASC
     * @param misList sorted by tsMs ASC
     * @param minDeltaMs minimum allowed (captureMs - tsMs), e.g. -90_000
     * @param maxDeltaMs maximum allowed (captureMs - tsMs), e.g. +600_000
     * @param targetOffsetMs expected (captureMs - tsMs) offset for cost scoring
     */
    static _alignMonotonic(imgs, misList, minDeltaMs, maxDeltaMs, targetOffsetMs = 0) {
        const n = imgs.length;
        const m = misList.length;
        if (n === 0 || m === 0) return [];

        const rangeSpan = Math.max(Math.abs(maxDeltaMs - minDeltaMs), 180000);
        const SKIP_COST = rangeSpan * 2 + 1000;

        // Full DP for up to ~1,000 x 1,000; for larger days, use a sliding window of +/- 120 indices around proportional position
        const useFull = n * m <= 1_000_000;
        const BAND = 120;

        if (useFull) {
            const cols = m + 1;
            const dp = new Float64Array((n + 1) * cols);
            // choice: 0 = skip img, 1 = skip mis, 2 = match (i-1, j-1)
            const choice = new Uint8Array((n + 1) * cols);

            for (let i = 1; i <= n; i++) {
                dp[i * cols] = i * SKIP_COST;
                choice[i * cols] = 0;
            }
            for (let j = 1; j <= m; j++) {
                dp[j] = j * SKIP_COST;
                choice[j] = 1;
            }

            for (let i = 1; i <= n; i++) {
                const img = imgs[i - 1];
                for (let j = 1; j <= m; j++) {
                    const mis = misList[j - 1];
                    const idx = i * cols + j;

                    let bestCost = dp[(i - 1) * cols + j] + SKIP_COST;
                    let bestChoice = 0;

                    const skipMisCost = dp[i * cols + (j - 1)] + SKIP_COST;
                    if (skipMisCost < bestCost) {
                        bestCost = skipMisCost;
                        bestChoice = 1;
                    }

                    const deltaMs = img.captureMs - mis.tsMs;
                    if (deltaMs >= minDeltaMs && deltaMs <= maxDeltaMs) {
                        const err = Math.abs(deltaMs - targetOffsetMs);
                        const matchCost = dp[(i - 1) * cols + (j - 1)] + err;
                        if (matchCost < bestCost) {
                            bestCost = matchCost;
                            bestChoice = 2;
                        }
                    }

                    dp[idx] = bestCost;
                    choice[idx] = bestChoice;
                }
            }

            const out = [];
            let i = n;
            let j = m;
            while (i > 0 && j > 0) {
                const c = choice[i * cols + j];
                if (c === 2) {
                    const img = imgs[i - 1];
                    const mis = misList[j - 1];
                    out.push({
                        imageId: img.id,
                        misRecordId: mis.id,
                        harnessTag: mis.harnessTag,
                        deltaSec: Math.round((img.captureMs - mis.tsMs) / 1000),
                    });
                    i -= 1;
                    j -= 1;
                } else if (c === 0) {
                    i -= 1;
                } else {
                    j -= 1;
                }
            }
            out.reverse();
            return out;
        }

        // Sparse/banded chronological DP for very large days (> 1000 records)
        const prevMap = new Map();
        prevMap.set(0, 0);
        const back = Array.from({ length: n + 1 }, () => new Map());

        for (let i = 1; i <= n; i++) {
            const img = imgs[i - 1];
            const centerJ = Math.round((i * m) / n);
            const jMin = Math.max(0, centerJ - BAND);
            const jMax = Math.min(m, centerJ + BAND);
            const currMap = new Map();

            for (let j = jMin; j <= jMax; j++) {
                let bestCost = Infinity;
                let bestChoice = 0;

                if (prevMap.has(j)) {
                    const c0 = prevMap.get(j) + SKIP_COST;
                    if (c0 < bestCost) {
                        bestCost = c0;
                        bestChoice = 0;
                    }
                }
                if (currMap.has(j - 1)) {
                    const c1 = currMap.get(j - 1) + SKIP_COST;
                    if (c1 < bestCost) {
                        bestCost = c1;
                        bestChoice = 1;
                    }
                }
                if (j > 0 && prevMap.has(j - 1)) {
                    const mis = misList[j - 1];
                    const deltaMs = img.captureMs - mis.tsMs;
                    if (deltaMs >= minDeltaMs && deltaMs <= maxDeltaMs) {
                        const c2 = prevMap.get(j - 1) + Math.abs(deltaMs - targetOffsetMs);
                        if (c2 < bestCost) {
                            bestCost = c2;
                            bestChoice = 2;
                        }
                    }
                }
                if (bestCost < Infinity) {
                    currMap.set(j, bestCost);
                    back[i].set(j, bestChoice);
                }
            }
            prevMap.clear();
            for (const [k, v] of currMap.entries()) prevMap.set(k, v);
        }

        let bestEndJ = 0;
        let bestEndCost = Infinity;
        for (const [j, cost] of prevMap.entries()) {
            const total = cost + (m - j) * SKIP_COST;
            if (total < bestEndCost) {
                bestEndCost = total;
                bestEndJ = j;
            }
        }

        const out = [];
        let i = n;
        let j = bestEndJ;
        while (i > 0 && j > 0) {
            const c = back[i].get(j);
            if (c === 2) {
                const img = imgs[i - 1];
                const mis = misList[j - 1];
                out.push({
                    imageId: img.id,
                    misRecordId: mis.id,
                    harnessTag: mis.harnessTag,
                    deltaSec: Math.round((img.captureMs - mis.tsMs) / 1000),
                });
                i -= 1;
                j -= 1;
            } else if (c === 0) {
                i -= 1;
            } else {
                j -= 1;
            }
        }
        out.reverse();
        return out;
    }

    /**
     * Estimates typical (captureMs - misTsMs) offset for a day using nearest-neighbor pairs
     * within [minDeltaMs, maxDeltaMs], so clock skew or batching lag adapts automatically.
     */
    static _estimateTargetOffsetMs(imgs, misList, minDeltaMs, maxDeltaMs) {
        if (imgs.length < 3 || misList.length < 3) return 0;
        const deltas = [];
        for (const img of imgs) {
            let bestAbs = Infinity;
            let bestDelta = null;
            for (const mis of misList) {
                const d = img.captureMs - mis.tsMs;
                if (d >= minDeltaMs && d <= maxDeltaMs && Math.abs(d) < bestAbs) {
                    bestAbs = Math.abs(d);
                    bestDelta = d;
                }
            }
            if (bestDelta !== null) deltas.push(bestDelta);
        }
        if (deltas.length < 3) return 0;
        deltas.sort((a, b) => a - b);
        return deltas[Math.floor(deltas.length / 2)];
    }

    /**
     * Re-aligns visual images on a given date (YYYY-MM-DD) against mmi_yy8_mis_records
     * using the parsed dt_F (visual) timestamp and full-day monotonic chronological alignment.
     * Only writes rows whose assignment changed, keeping polling fast and self-healing.
     */
    static async matchImagesForDate(ymd, { rematch: _rematch = false } = {}) {
        await this.ensureTable();
        if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return { matched: 0 };

        const minDeltaSec = Number.parseInt(process.env.YY8_VISUAL_MIN_DELTA_SEC ?? "-90", 10) || -90;
        const maxDeltaSec = Number.parseInt(process.env.YY8_VISUAL_MAX_DELTA_SEC ?? "600", 10) || 600;
        const minDeltaMs = minDeltaSec * 1000;
        const maxDeltaMs = maxDeltaSec * 1000;

        // 1. Load deduplicated MIS records for the date (including +/- 2h across midnight)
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
                WHERE recordDate >= DATEADD(hour, -2, CAST(? AS DATETIME))
                  AND recordDate < DATEADD(hour, 26, CAST(? AS DATETIME))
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
        parsedMis.sort((a, b) => a.tsMs - b.tsMs || a.id - b.id);

        // 2. Load ALL images for the date so out-of-order arrivals self-heal cleanly
        const [imgRows] = await executeQuery(
            `
            SELECT
                id,
                programNo,
                CONVERT(VARCHAR(19), captureTime, 120) AS captureTimeStr,
                totalStatus,
                misRecordId,
                harnessTag,
                matchedDeltaSec
            FROM dbo.mmi_yy8_visual_images
            WHERE captureDate = CAST(? AS DATE)
            ORDER BY captureTime ASC, id ASC
            `,
            [ymd],
            { label: "Yy8VisualImage.loadAllImagesForDate" }
        );

        if (!imgRows || imgRows.length === 0) return { matched: 0 };

        const okByProg = new Map();
        const ngByProg = new Map();
        const currentStateById = new Map();

        for (const img of imgRows) {
            const captureMs = parseSqlDateTimeMs(img.captureTimeStr);
            if (captureMs === null) continue;
            currentStateById.set(img.id, {
                misRecordId: img.misRecordId ?? null,
                harnessTag: img.harnessTag ?? null,
                matchedDeltaSec: img.matchedDeltaSec ?? null,
            });
            const item = {
                id: img.id,
                programNo: img.programNo,
                totalStatus: String(img.totalStatus || "").toUpperCase(),
                captureMs,
            };
            if (item.totalStatus === "OK") {
                if (!okByProg.has(item.programNo)) okByProg.set(item.programNo, []);
                okByProg.get(item.programNo).push(item);
            } else {
                if (!ngByProg.has(item.programNo)) ngByProg.set(item.programNo, []);
                ngByProg.get(item.programNo).push(item);
            }
        }

        const desiredById = new Map();
        const misById = new Map(parsedMis.map((m) => [m.id, m]));

        // 3. Align OK images per program monotonically, with auto-estimated offset
        for (const [prog, imgs] of okByProg.entries()) {
            imgs.sort((a, b) => a.captureMs - b.captureMs || a.id - b.id);
            const targetOffsetMs = this._estimateTargetOffsetMs(imgs, parsedMis, minDeltaMs, maxDeltaMs);
            const aligned = this._alignMonotonic(imgs, parsedMis, minDeltaMs, maxDeltaMs, targetOffsetMs);

            const matchedOkTimeline = [];
            for (const u of aligned) {
                desiredById.set(u.imageId, u);
                const imgObj = imgs.find((x) => x.id === u.imageId);
                if (imgObj) {
                    matchedOkTimeline.push({
                        captureMs: imgObj.captureMs,
                        misRecordId: u.misRecordId,
                        harnessTag: u.harnessTag,
                    });
                }
            }
            matchedOkTimeline.sort((a, b) => a.captureMs - b.captureMs);

            // 4. Attach NG retries for this program to the following OK harness (within 10 min)
            const ngs = ngByProg.get(prog) || [];
            for (const ng of ngs) {
                const nextOk = matchedOkTimeline.find(
                    (ok) => ok.captureMs >= ng.captureMs && ok.captureMs - ng.captureMs <= maxDeltaMs
                );
                if (nextOk) {
                    const mis = misById.get(nextOk.misRecordId);
                    desiredById.set(ng.id, {
                        imageId: ng.id,
                        misRecordId: nextOk.misRecordId,
                        harnessTag: nextOk.harnessTag,
                        deltaSec: mis ? Math.round((ng.captureMs - mis.tsMs) / 1000) : 0,
                    });
                } else {
                    // Fallback: nearest MIS record within [minDeltaMs, maxDeltaMs]
                    let best = null;
                    for (const mis of parsedMis) {
                        const d = ng.captureMs - mis.tsMs;
                        if (d >= minDeltaMs && d <= maxDeltaMs && (!best || Math.abs(d - targetOffsetMs) < best.err)) {
                            best = { mis, err: Math.abs(d - targetOffsetMs), deltaSec: Math.round(d / 1000) };
                        }
                    }
                    if (best) {
                        desiredById.set(ng.id, {
                            imageId: ng.id,
                            misRecordId: best.mis.id,
                            harnessTag: best.mis.harnessTag,
                            deltaSec: best.deltaSec,
                        });
                    }
                }
            }
        }

        // Also handle programs that only had NG images (no OK images yet)
        for (const [prog, ngs] of ngByProg.entries()) {
            if (okByProg.has(prog)) continue;
            for (const ng of ngs) {
                let best = null;
                for (const mis of parsedMis) {
                    const d = ng.captureMs - mis.tsMs;
                    if (d >= minDeltaMs && d <= maxDeltaMs && (!best || Math.abs(d) < best.absD)) {
                        best = { mis, absD: Math.abs(d), deltaSec: Math.round(d / 1000) };
                    }
                }
                if (best) {
                    desiredById.set(ng.id, {
                        imageId: ng.id,
                        misRecordId: best.mis.id,
                        harnessTag: best.mis.harnessTag,
                        deltaSec: best.deltaSec,
                    });
                }
            }
        }

        // 5. Diff against current DB state and update only changed rows in batches
        const changedUpdates = [];
        for (const [imgId, cur] of currentStateById.entries()) {
            const des = desiredById.get(imgId);
            const nextMisId = des ? des.misRecordId : null;
            const nextTag = des ? des.harnessTag : null;
            const nextDelta = des ? des.deltaSec : null;
            if (
                cur.misRecordId !== nextMisId ||
                cur.harnessTag !== nextTag ||
                cur.matchedDeltaSec !== nextDelta
            ) {
                changedUpdates.push({
                    imageId: imgId,
                    misRecordId: nextMisId,
                    harnessTag: nextTag,
                    deltaSec: nextDelta,
                });
            }
        }

        const CHUNK = 50;
        for (let idx = 0; idx < changedUpdates.length; idx += CHUNK) {
            const slice = changedUpdates.slice(idx, idx + CHUNK);
            const sqlParts = [];
            const params = [];
            for (const u of slice) {
                sqlParts.push("UPDATE dbo.mmi_yy8_visual_images SET misRecordId = ?, harnessTag = ?, matchedDeltaSec = ? WHERE id = ?;");
                params.push(u.misRecordId, u.harnessTag, u.deltaSec, u.imageId);
            }
            await executeQuery(sqlParts.join("\n"), params, { label: "Yy8VisualImage.batchAssign" });
        }

        return { matched: desiredById.size, updated: changedUpdates.length };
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
