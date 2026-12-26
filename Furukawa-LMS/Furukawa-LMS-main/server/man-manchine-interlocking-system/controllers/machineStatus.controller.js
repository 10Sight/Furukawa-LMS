import machineStatusRegistry from "../services/machineStatusRegistry.service.js";
import MachineShiftLog from "../models/machineShiftLog.model.js";
import MachineSettings, { DEFAULT_MACHINE_SETTINGS } from "../models/machineSettings.model.js";
import MachineHourlyLog from "../models/machineHourlyLog.model.js";
import {
    getProductionDayAndShift,
    normalizeMachineId,
    SHIFT_DEFINITIONS,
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
            cfmErrorR,
            cfmErrorF,
            totalProduction,
            totalRuntimeSec,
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
            cfmErrorR,
            cfmErrorF,
            totalProduction,
            totalRuntimeSec,
        });

        if (prodDate === defaultProdDate) {
            await machineStatusRegistry.hydrateProdDayTotals();
        }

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
        const [rows, settingsMap] = await Promise.all([
            MachineShiftLog.getDailyProductionByDate(prodDate),
            MachineSettings.getAllEffectiveByDate(prodDate),
        ]);

        const defaultTargetJph = DEFAULT_MACHINE_SETTINGS.targetJph;
        const defaultTargets = {
            A: Math.round(defaultTargetJph * DEFAULT_MACHINE_SETTINGS.workingHoursA),
            B: Math.round(defaultTargetJph * DEFAULT_MACHINE_SETTINGS.workingHoursB),
            C: Math.round(defaultTargetJph * DEFAULT_MACHINE_SETTINGS.workingHoursC),
        };
        defaultTargets.total = defaultTargets.A + defaultTargets.B + defaultTargets.C;

        const byMachine = new Map();
        const ensureEntry = (machineId) => {
            if (!byMachine.has(machineId)) {
                const eff = settingsMap.get(machineId);
                const fallbackJph = eff?.targetJph || defaultTargetJph;
                const jphA = eff?.targetJphA || fallbackJph;
                const jphB = eff?.targetJphB || fallbackJph;
                const jphC = eff?.targetJphC || fallbackJph;
                const tA = Math.round(jphA * (eff?.workingHoursA || DEFAULT_MACHINE_SETTINGS.workingHoursA));
                const tB = Math.round(jphB * (eff?.workingHoursB || DEFAULT_MACHINE_SETTINGS.workingHoursB));
                const tC = Math.round(jphC * (eff?.workingHoursC || DEFAULT_MACHINE_SETTINGS.workingHoursC));
                byMachine.set(machineId, {
                    machineId,
                    shiftA: 0,
                    shiftB: 0,
                    shiftC: 0,
                    targetJphA: jphA,
                    targetJphB: jphB,
                    targetJphC: jphC,
                    targetA: tA,
                    targetB: tB,
                    targetC: tC,
                    targetTotal: tA + tB + tC,
                    totalProduction: 0,
                    totalRuntimeSec: 0,
                    cfmRA: 0,
                    cfmFA: 0,
                    cfmRB: 0,
                    cfmFB: 0,
                    cfmRC: 0,
                    cfmFC: 0,
                    cfmErrorR: 0,
                    cfmErrorF: 0,
                    cfmTotal: 0,
                });
            }
            return byMachine.get(machineId);
        };

        for (const machineId of settingsMap.keys()) {
            ensureEntry(machineId);
        }

        for (const row of rows) {
            const machineId = normalizeMachineId(row.machineId);
            const entry = ensureEntry(machineId);
            const prod = Number(row.totalProduction || 0);
            const rt = Number(row.totalRuntimeSec || 0);
            const cfmR = Number(row.cfmErrorR || 0);
            const cfmF = Number(row.cfmErrorF || 0);
            const sid = String(row.shiftId || "").toUpperCase();

            if (sid === "A") {
                entry.shiftA += prod;
                entry.cfmRA += cfmR;
                entry.cfmFA += cfmF;
            } else if (sid === "B") {
                entry.shiftB += prod;
                entry.cfmRB += cfmR;
                entry.cfmFB += cfmF;
            } else if (sid === "C") {
                entry.shiftC += prod;
                entry.cfmRC += cfmR;
                entry.cfmFC += cfmF;
            }
            entry.totalProduction = entry.shiftA + entry.shiftB + entry.shiftC;
            entry.totalRuntimeSec += rt;
            entry.cfmErrorR = entry.cfmRA + entry.cfmRB + entry.cfmRC;
            entry.cfmErrorF = entry.cfmFA + entry.cfmFB + entry.cfmFC;
            entry.cfmTotal = entry.cfmErrorR + entry.cfmErrorF;
        }

        return res.status(200).json({
            ok: true,
            prodDate,
            currentProdDate: defaultProdDate,
            defaultTargets,
            machines: Array.from(byMachine.values()),
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load CNC daily production" });
    }
};

export const getMachineSettings = async (req, res) => {
    try {
        const { prodDate: defaultProdDate } = getProductionDayAndShift();
        const prodDate = String(req.query.date || defaultProdDate).slice(0, 10);
        const [settingsMap, globalShiftConfig] = await Promise.all([
            MachineSettings.getAllEffectiveByDate(prodDate),
            MachineSettings.getEffectiveGlobalShiftConfig(prodDate),
        ]);
        const filtered = Array.from(settingsMap.values()).filter(
            (s) => s.machineId !== "__GLOBAL__"
        );
        return res.status(200).json({
            ok: true,
            prodDate,
            currentProdDate: defaultProdDate,
            defaults: DEFAULT_MACHINE_SETTINGS,
            globalShiftConfig,
            settings: filtered,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load machine settings" });
    }
};

export const updateMachineSettings = async (req, res) => {
    try {
        const { prodDate: defaultProdDate } = getProductionDayAndShift();
        const body = req.body || {};
        const effectiveFrom = String(body.effectiveFrom || body.prodDate || defaultProdDate).slice(0, 10);

        let savedGlobal = null;
        if (body.globalShiftConfig && typeof body.globalShiftConfig === "object") {
            savedGlobal = await MachineSettings.upsertGlobalShiftConfig({
                effectiveFrom,
                workingHoursA: Number.parseFloat(body.globalShiftConfig.workingHoursA),
                workingHoursB: Number.parseFloat(body.globalShiftConfig.workingHoursB),
                workingHoursC: Number.parseFloat(body.globalShiftConfig.workingHoursC),
                shiftBreakup: body.globalShiftConfig.shiftBreakup,
            });
        } else {
            savedGlobal = await MachineSettings.getEffectiveGlobalShiftConfig(effectiveFrom);
        }

        const items = Array.isArray(body.items) ? body.items : (body.machineId ? [body] : []);
        const updated = [];
        for (const item of items) {
            const rawMachineId = String(item?.machineId || "").trim();
            if (!rawMachineId) continue;
            const saved = await MachineSettings.upsertSetting({
                machineId: rawMachineId,
                effectiveFrom,
                targetJph: Number.parseFloat(item.targetJph),
                targetJphA: Number.parseFloat(item.targetJphA),
                targetJphB: Number.parseFloat(item.targetJphB),
                targetJphC: Number.parseFloat(item.targetJphC),
                workingHoursA: savedGlobal.workingHoursA,
                workingHoursB: savedGlobal.workingHoursB,
                workingHoursC: savedGlobal.workingHoursC,
            });
            updated.push(saved);
        }

        return res.status(200).json({
            ok: true,
            effectiveFrom,
            globalShiftConfig: savedGlobal,
            settings: updated,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to save machine settings" });
    }
};

export const getCcProcessSummary = async (req, res) => {
    try {
        const rawMachineId = String(req.query.machineId || "").trim();
        if (!rawMachineId) {
            return res.status(400).json({ error: "Missing 'machineId' query parameter" });
        }

        const machineId = normalizeMachineId(rawMachineId);
        const { prodDate: defaultProdDate, shiftId: currentShiftId } = getProductionDayAndShift();
        const prodDate = String(req.query.date || defaultProdDate).slice(0, 10);
        const shiftId = String(req.query.shiftId || currentShiftId || "A").toUpperCase();
        const shiftDef = SHIFT_DEFINITIONS.find((s) => s.id === shiftId) || SHIFT_DEFINITIONS[0];

        const [shiftsSummary, hourly] = await Promise.all([
            MachineShiftLog.getSummaryByDate(machineId, prodDate),
            MachineHourlyLog.getHourlyByShift(machineId, prodDate, shiftId),
        ]);

        const shiftRow = shiftsSummary.find((s) => s.shiftId === shiftId) || shiftsSummary[0];
        const workingHours = Number(shiftRow?.workingHours ?? shiftDef.defaultWorkingHours);
        const targetJph = Number(shiftRow?.targetJph || DEFAULT_MACHINE_SETTINGS.targetJph);
        const plan = Math.round(targetJph * workingHours);
        const totalRuntimeSec = Number(shiftRow?.totalRuntimeSec || 0);
        const hourMeter = Number((totalRuntimeSec / 3600).toFixed(2));
        const shiftTotalProduction = Number(shiftRow?.totalProduction || 0);

        // Reconcile hourly buckets so sum(h1..h8) always matches shiftTotalProduction
        const hourKeys = ["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8"];
        const hourlySum = hourKeys.reduce((sum, k) => sum + Number(hourly?.[k] || 0), 0);
        let reconciledHours = { ...hourly };
        if (shiftTotalProduction >= 0 && hourlySum !== shiftTotalProduction) {
            if (hourlySum > 0) {
                const ratio = shiftTotalProduction / hourlySum;
                let running = 0;
                let lastNonZeroIdx = -1;
                hourKeys.forEach((k, idx) => {
                    if (Number(hourly?.[k] || 0) > 0) lastNonZeroIdx = idx;
                });
                reconciledHours = {};
                hourKeys.forEach((k, idx) => {
                    const rawVal = Number(hourly?.[k] || 0);
                    if (rawVal <= 0) {
                        reconciledHours[k] = 0;
                    } else if (idx === lastNonZeroIdx) {
                        reconciledHours[k] = Math.max(0, shiftTotalProduction - running);
                    } else {
                        const scaled = Math.round(rawVal * ratio);
                        const clamped = Math.min(scaled, Math.max(0, shiftTotalProduction - running));
                        reconciledHours[k] = clamped;
                        running += clamped;
                    }
                });
            } else if (shiftTotalProduction > 0) {
                reconciledHours = {
                    h1: shiftTotalProduction,
                    h2: 0, h3: 0, h4: 0, h5: 0, h6: 0, h7: 0, h8: 0,
                };
            }
        }

        const shiftTotalCfm = Number(shiftRow?.cfmErrorTotal || 0);
        const prodHourSum = hourKeys.reduce((sum, k) => sum + Number(reconciledHours?.[k] || 0), 0);
        const cfmHours = { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0, h7: 0, h8: 0 };
        if (shiftTotalCfm > 0) {
            if (prodHourSum > 0) {
                let runningCfm = 0;
                let lastProdIdx = -1;
                hourKeys.forEach((k, idx) => {
                    if (Number(reconciledHours?.[k] || 0) > 0) lastProdIdx = idx;
                });
                hourKeys.forEach((k, idx) => {
                    const pVal = Number(reconciledHours?.[k] || 0);
                    if (pVal <= 0) {
                        cfmHours[k] = 0;
                    } else if (idx === lastProdIdx) {
                        cfmHours[k] = Math.max(0, shiftTotalCfm - runningCfm);
                    } else {
                        const part = Math.round((pVal / prodHourSum) * shiftTotalCfm);
                        const clamped = Math.min(part, Math.max(0, shiftTotalCfm - runningCfm));
                        cfmHours[k] = clamped;
                        runningCfm += clamped;
                    }
                });
            } else {
                cfmHours.h1 = shiftTotalCfm;
            }
        }

        return res.status(200).json({
            ok: true,
            machineId,
            prodDate,
            shiftId,
            startTime: shiftDef.startTime,
            finishTime: shiftDef.finishTime,
            workingHours,
            targetJph,
            plan,
            hourMeter,
            totalRuntimeSec,
            shiftTotalProduction,
            shiftTotalCfm,
            operatorName: shiftRow?.operatorName || "",
            inspectorName: shiftRow?.inspectorName || "",
            hours: reconciledHours,
            cfmHours,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load C&C process summary" });
    }
};

export const getCncHourlyProduction = async (req, res) => {
    try {
        const { prodDate: defaultProdDate, shiftId: currentShiftId } = getProductionDayAndShift();
        const prodDate = String(req.query.date || defaultProdDate).slice(0, 10);
        const [rows, globalShiftConfig] = await Promise.all([
            MachineHourlyLog.getAllHourlyByDate(prodDate),
            MachineSettings.getEffectiveGlobalShiftConfig(prodDate),
        ]);
        return res.status(200).json({
            ok: true,
            prodDate,
            currentProdDate: defaultProdDate,
            currentShiftId,
            globalShiftConfig,
            rows,
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || "Failed to load CNC hourly production" });
    }
};
