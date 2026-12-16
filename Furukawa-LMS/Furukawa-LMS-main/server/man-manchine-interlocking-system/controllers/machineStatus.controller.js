import machineStatusRegistry from "../services/machineStatusRegistry.service.js";
import MachineShiftLog from "../models/machineShiftLog.model.js";
import {
    getProductionDayAndShift,
    normalizeMachineId,
} from "../utils/shiftWindow.util.js";

const SSE_KEEPALIVE_MS = 10000;

export const ingestMachineStatus = (req, res) => {
    try {
        machineStatusRegistry.update(req.body || {});
        return res.status(200).json({ ok: true });
    } catch (error) {
        return res.status(400).json({ error: error.message || "Invalid payload" });
    }
};

export const getMachinesSnapshot = (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(machineStatusRegistry.getSnapshot());
};

export const streamMachineStatus = (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    if (typeof res.flushHeaders === "function") {
        res.flushHeaders();
    }

    machineStatusRegistry.subscribe(res);

    const keepalive = setInterval(() => {
        try {
            res.write(": keepalive\n\n");
        } catch {
            clearInterval(keepalive);
            machineStatusRegistry.unsubscribe(res);
        }
    }, SSE_KEEPALIVE_MS);

    req.on("close", () => {
        clearInterval(keepalive);
        machineStatusRegistry.unsubscribe(res);
    });
};

export const getMachineSummary = async (req, res) => {
    try {
        const rawMachineId = String(req.query.machineId || "").trim();
        if (!rawMachineId) {
            return res.status(400).json({ error: "Missing 'machineId' query parameter" });
        }

        const machineId = normalizeMachineId(rawMachineId);
        const { prodDate: defaultProdDate, shiftId: currentShiftId } = getProductionDayAndShift();
        const prodDate = String(req.query.date || defaultProdDate).slice(0, 10);

        const shifts = await MachineShiftLog.getSummaryByDate(machineId, prodDate);
        return res.status(200).json({
            machineId,
            prodDate,
            currentProdDate: defaultProdDate,
            currentShiftId,
            shifts,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load machine summary" });
    }
};

export const updateMachineSummary = async (req, res) => {
    try {
        const {
            machineId: rawMachineId,
            prodDate: rawDate,
            shiftId,
            operatorName,
            inspectorName,
            breakdownMin,
            workingHours,
            targetJph,
        } = req.body || {};

        if (!rawMachineId || !shiftId) {
            return res.status(400).json({ error: "Missing 'machineId' or 'shiftId'" });
        }

        const machineId = normalizeMachineId(rawMachineId);
        const { prodDate: defaultProdDate } = getProductionDayAndShift();
        const prodDate = String(rawDate || defaultProdDate).slice(0, 10);

        await MachineShiftLog.upsertUserFields({
            machineId,
            prodDate,
            shiftId: String(shiftId).toUpperCase(),
            operatorName: String(operatorName ?? ""),
            inspectorName: String(inspectorName ?? ""),
            breakdownMin: Number.parseFloat(breakdownMin) || 0,
            workingHours: Number.parseFloat(workingHours) || 0,
            targetJph: Number.parseFloat(targetJph) || 0,
        });

        const shifts = await MachineShiftLog.getSummaryByDate(machineId, prodDate);
        return res.status(200).json({ ok: true, machineId, prodDate, shifts });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to save machine summary" });
    }
};

export const getCncDailyProduction = async (req, res) => {
    try {
        const { prodDate: defaultProdDate } = getProductionDayAndShift();
        const prodDate = String(req.query.date || defaultProdDate).slice(0, 10);
        const rows = await MachineShiftLog.getDailyProductionByDate(prodDate);

        const byMachine = new Map();
        for (const row of rows) {
            const machineId = normalizeMachineId(row.machineId);
            if (!byMachine.has(machineId)) {
                byMachine.set(machineId, {
                    machineId,
                    shiftA: 0,
                    shiftB: 0,
                    shiftC: 0,
                    totalProduction: 0,
                    totalRuntimeSec: 0,
                });
            }
            const entry = byMachine.get(machineId);
            const prod = Number(row.totalProduction || 0);
            const rt = Number(row.totalRuntimeSec || 0);
            const sid = String(row.shiftId || "").toUpperCase();
            if (sid === "A") entry.shiftA += prod;
            else if (sid === "B") entry.shiftB += prod;
            else if (sid === "C") entry.shiftC += prod;
            entry.totalProduction = entry.shiftA + entry.shiftB + entry.shiftC;
            entry.totalRuntimeSec += rt;
        }

        return res.status(200).json({
            ok: true,
            prodDate,
            currentProdDate: defaultProdDate,
            machines: Array.from(byMachine.values()),
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load CNC daily production" });
    }
};
