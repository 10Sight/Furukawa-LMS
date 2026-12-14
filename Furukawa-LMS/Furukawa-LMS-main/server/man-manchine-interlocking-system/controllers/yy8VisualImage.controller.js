import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Yy8VisualImage from "../models/yy8VisualImage.model.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const YY8_VISUAL_UPLOADS_DIR = path.resolve(__dirname, "..", "uploads", "yy8-visual");

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function sanitizeSegment(val, fallback = "misc") {
    const clean = String(val || "").replace(/[^a-zA-Z0-9._-]/g, "_");
    return clean || fallback;
}

function saveBase64VisualImage(imageObj, dateFolder, programNo, batchFolder) {
    if (!imageObj || !imageObj.dataBase64 || !imageObj.filename) return null;
    const safeDate = sanitizeSegment(dateFolder, "unknown");
    const safeProg = sanitizeSegment(programNo, "P000");
    const safeBatch = sanitizeSegment(batchFolder, "IV00000");
    const safeFile = sanitizeSegment(path.basename(imageObj.filename), "image.jpeg");

    const targetDir = path.join(YY8_VISUAL_UPLOADS_DIR, safeDate);
    ensureDir(targetDir);

    const storedName = `${safeProg}_${safeBatch}_${safeFile}`;
    const destPath = path.join(targetDir, storedName);
    if (!fs.existsSync(destPath)) {
        const buffer = Buffer.from(imageObj.dataBase64, "base64");
        fs.writeFileSync(destPath, buffer);
    }
    return `${safeDate}/${storedName}`;
}

export const ingestYy8VisualImages = async (req, res) => {
    try {
        const items = Array.isArray(req.body?.images) ? req.body.images : [];
        if (items.length === 0) {
            return res.status(200).json({ ok: true, inserted: 0, matched: 0 });
        }

        ensureDir(YY8_VISUAL_UPLOADS_DIR);
        const prepared = [];

        for (const item of items) {
            const captureTime = String(item.captureTime || "").trim();
            const programNo = String(item.programNo || "").trim();
            if (!captureTime || !programNo) continue;

            const captureDate = String(item.captureDate || captureTime.slice(0, 10)).trim();
            const dateFolder = item.dateFolder || captureDate;
            const batchFolder = item.batchFolder || "IV00000";

            const imagePath = item.image
                ? saveBase64VisualImage(item.image, dateFolder, programNo, batchFolder)
                : item.imagePath || null;
            if (!imagePath) continue;

            prepared.push({
                programNo,
                triggerNo: item.triggerNo || null,
                captureTime,
                captureDate,
                totalStatus: String(item.totalStatus || "OK").toUpperCase(),
                inspectionMs: item.inspectionMs ?? null,
                imagePath,
            });
        }

        const { inserted, affectedDates } = await Yy8VisualImage.upsertBatch(prepared);
        let matched = 0;
        for (const ymd of affectedDates) {
            const m = await Yy8VisualImage.matchImagesForDate(ymd);
            matched += m.matched || 0;
        }

        return res.status(200).json({
            ok: true,
            received: items.length,
            inserted,
            matched,
        });
    } catch (error) {
        console.error("[YY8 Visual Image] Ingest error:", error);
        return res.status(500).json({
            ok: false,
            error: error?.message || "Failed to ingest YY8 visual inspection images",
        });
    }
};

export const rematchYy8VisualImages = async (req, res) => {
    try {
        const ymd = String(req.body?.date || req.query?.date || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
            return res.status(400).json({ ok: false, error: "Valid date (YYYY-MM-DD) is required" });
        }
        const result = await Yy8VisualImage.matchImagesForDate(ymd, { rematch: true });
        return res.status(200).json({ ok: true, date: ymd, ...result });
    } catch (error) {
        console.error("[YY8 Visual Image] Rematch error:", error);
        return res.status(500).json({ ok: false, error: error?.message || "Failed to rematch" });
    }
};
