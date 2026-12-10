import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Yy8FerruelRecord, { computeShiftFromTime } from "../models/yy8FerruelRecord.model.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const YY8_UPLOADS_DIR = path.resolve(__dirname, "..", "uploads", "yy8-ferruel");
const MIN_RECORD_DATE = "2026-12-01";

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function sanitizeSegment(val, fallback = "misc") {
    const clean = String(val || "").replace(/[^a-zA-Z0-9._-]/g, "_");
    return clean || fallback;
}

function saveBase64Image(imageObj, dateFolder) {
    if (!imageObj || !imageObj.dataBase64 || !imageObj.filename) return null;
    const safeFolder = sanitizeSegment(dateFolder, "unknown");
    const safeFile = sanitizeSegment(path.basename(imageObj.filename), "image.jpeg");
    const targetDir = path.join(YY8_UPLOADS_DIR, safeFolder);
    ensureDir(targetDir);

    const destPath = path.join(targetDir, safeFile);
    if (!fs.existsSync(destPath)) {
        const buffer = Buffer.from(imageObj.dataBase64, "base64");
        fs.writeFileSync(destPath, buffer);
    }
    return `${safeFolder}/${safeFile}`;
}

function normalizeDateToIso(rawDate) {
    const str = String(rawDate || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const ddmmyyyy = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (ddmmyyyy) {
        return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
    }
    return "";
}

export const ingestYy8Records = async (req, res) => {
    try {
        const items = Array.isArray(req.body?.records) ? req.body.records : [];
        if (items.length === 0) {
            return res.status(200).json({ ok: true, upserted: 0, skippedBeforeCutoff: 0 });
        }

        ensureDir(YY8_UPLOADS_DIR);
        const prepared = [];
        let skippedBeforeCutoff = 0;

        for (const item of items) {
            const recordDate = normalizeDateToIso(item.recordDate || item.date);
            if (!recordDate || recordDate < MIN_RECORD_DATE) {
                skippedBeforeCutoff += 1;
                continue;
            }
            const recordTime = String(item.recordTime || item.time || "").trim();
            if (!recordTime) continue;

            const dateFolder = item.dateFolder || recordDate;
            const check1ImagePath = item.check1Image
                ? saveBase64Image(item.check1Image, dateFolder)
                : item.check1ImagePath || null;
            const check2ImagePath = item.check2Image
                ? saveBase64Image(item.check2Image, dateFolder)
                : item.check2ImagePath || null;

            prepared.push({
                recordDate,
                displayDate: String(item.displayDate || item.date || recordDate).trim(),
                recordTime,
                shift: computeShiftFromTime(recordTime),
                partNumber: String(item.partNumber || "").trim(),
                lotNo: String(item.lotNo || "").trim(),
                circuitNo: String(item.circuitNo || "").trim(),
                wireType: String(item.wireType || "").trim(),
                innerFerruel: String(item.innerFerruel || "").trim(),
                outerFerruel: String(item.outerFerruel || "").trim(),
                innerPresence: String(item.innerPresence || "").trim(),
                outerPresence: String(item.outerPresence || "").trim(),
                crimpHeightMin: String(item.crimpHeightMin || "").trim(),
                crimpHeightMax: String(item.crimpHeightMax || "").trim(),
                crimpHeightObserved: String(item.crimpHeightObserved || "").trim(),
                pullForceMin: String(item.pullForceMin || "").trim(),
                pullForceMax: String(item.pullForceMax || "").trim(),
                pullForceObserve: String(item.pullForceObserve || "").trim(),
                visualCheck1: String(item.visualCheck1 || "").trim(),
                visualCheck2: String(item.visualCheck2 || "").trim(),
                remark: String(item.remark || "").trim(),
                imageLabel: String(item.imageLabel || "").trim(),
                check1ImagePath,
                check2ImagePath,
                sourceFile: item.sourceFile ? String(item.sourceFile).trim() : null,
            });
        }

        const upserted = prepared.length > 0 ? await Yy8FerruelRecord.upsertBatch(prepared) : 0;
        return res.status(200).json({ ok: true, upserted, skippedBeforeCutoff });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to ingest YY8 records" });
    }
};

export const getYy8Records = async (req, res) => {
    try {
        const result = await Yy8FerruelRecord.getPaginated({
            page: req.query.page,
            limit: req.query.limit,
            date: req.query.date,
            month: req.query.month,
            shift: req.query.shift,
            status: req.query.status,
            search: req.query.search,
            partNumber: req.query.partNumber,
            lotNo: req.query.lotNo,
            circuitNo: req.query.circuitNo,
            wireType: req.query.wireType,
            innerPresence: req.query.innerPresence,
            outerPresence: req.query.outerPresence,
            visualCheck1: req.query.visualCheck1,
            visualCheck2: req.query.visualCheck2,
            remark: req.query.remark,
            columnFilters: req.query.columnFilters,
            sortBy: req.query.sortBy,
            sortDir: req.query.sortDir,
        });
        return res.status(200).json(result);
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to fetch YY8 records" });
    }
};

export const getYy8FilterOptions = async (req, res) => {
    try {
        const column = String(req.query.column || "").trim();
        const q = String(req.query.q || "").trim();
        const values = await Yy8FerruelRecord.getDistinctColumnValues({ column, q });
        return res.status(200).json({ column, values });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to fetch filter options" });
    }
};
