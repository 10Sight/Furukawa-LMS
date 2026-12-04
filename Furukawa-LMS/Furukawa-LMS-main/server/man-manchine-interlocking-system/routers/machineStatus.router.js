import { Router } from "express";
import {
    ingestMachineStatus,
    getMachinesSnapshot,
    streamMachineStatus,
    getMachineSummary,
    updateMachineSummary,
} from "../controllers/machineStatus.controller.js";

const router = Router();

router.post("/machine-status", ingestMachineStatus);
router.get("/machines", getMachinesSnapshot);
router.get("/stream", streamMachineStatus);
router.get("/summary", getMachineSummary);
router.put("/summary", updateMachineSummary);

export default router;
