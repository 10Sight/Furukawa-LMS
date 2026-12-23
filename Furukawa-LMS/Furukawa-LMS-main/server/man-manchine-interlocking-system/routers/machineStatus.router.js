import fs from "fs";
import express, { Router } from "express";
import {
    ingestMachineStatus,
    getMachinesSnapshot,
    streamMachineStatus,
    getMachineSummary,
    updateMachineSummary,
    getCncDailyProduction,
    getMachineSettings,
    updateMachineSettings,
    getCcProcessSummary,
    getCncHourlyProduction,
} from "../controllers/machineStatus.controller.js";
import {
    ingestYy8Records,
    getYy8Records,
    getYy8FilterOptions,
    YY8_UPLOADS_DIR,
} from "../controllers/yy8Ferruel.controller.js";
import {
    getYy8VisualInspectionOptions,
    getYy8VisualInspectionRecords,
} from "../controllers/yy8VisualInspection.controller.js";
import {
    ingestYy8VisualImages,
    rematchYy8VisualImages,
    YY8_VISUAL_UPLOADS_DIR,
} from "../controllers/yy8VisualImage.controller.js";

if (!fs.existsSync(YY8_UPLOADS_DIR)) {
    fs.mkdirSync(YY8_UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(YY8_VISUAL_UPLOADS_DIR)) {
    fs.mkdirSync(YY8_VISUAL_UPLOADS_DIR, { recursive: true });
}

const router = Router();

router.post("/machine-status", ingestMachineStatus);
router.get("/machines", getMachinesSnapshot);
router.get("/stream", streamMachineStatus);
router.get("/summary", getMachineSummary);
router.put("/summary", updateMachineSummary);
router.get("/cnc-daily-production", getCncDailyProduction);
router.get("/cnc-hourly-production", getCncHourlyProduction);
router.get("/machine-settings", getMachineSettings);
router.put("/machine-settings", updateMachineSettings);
router.get("/cc-process-summary", getCcProcessSummary);

router.post("/yy8/ingest", ingestYy8Records);
router.get("/yy8/records", getYy8Records);
router.get("/yy8/filter-options", getYy8FilterOptions);
router.get("/yy8/visual-inspection/options", getYy8VisualInspectionOptions);
router.get("/yy8/visual-inspection", getYy8VisualInspectionRecords);
router.post("/yy8/visual-inspection/ingest-images", ingestYy8VisualImages);
router.post("/yy8/visual-inspection/rematch-images", rematchYy8VisualImages);
router.use("/yy8/uploads", express.static(YY8_UPLOADS_DIR, { maxAge: "7d" }));
router.use("/yy8/visual-uploads", express.static(YY8_VISUAL_UPLOADS_DIR, { maxAge: "7d" }));

export default router;
