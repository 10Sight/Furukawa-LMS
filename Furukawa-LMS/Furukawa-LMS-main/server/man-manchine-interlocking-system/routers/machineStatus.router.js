import { Router } from "express";
import { ingestMachineStatus, getMachinesSnapshot, streamMachineStatus } from "../controllers/machineStatus.controller.js";

const router = Router();

router.post("/machine-status", ingestMachineStatus);
router.get("/machines", getMachinesSnapshot);
router.get("/stream", streamMachineStatus);

export default router;