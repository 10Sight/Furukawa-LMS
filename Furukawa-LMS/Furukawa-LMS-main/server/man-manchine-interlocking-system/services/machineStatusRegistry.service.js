import MachineShiftLog from "../models/machineShiftLog.model.js";
import MachineHourlyLog from "../models/machineHourlyLog.model.js";
import MachineSettings from "../models/machineSettings.model.js";
import logger from "../../logger/winston.logger.js";
import {
    formatYmd,
    getProductionDayAndShift,
    getShiftHourSlot,
    normalizeMachineId,
} from "../utils/shiftWindow.util.js";

const OFFLINE_TIMEOUT_MS = 6000;
const WATCHDOG_INTERVAL_MS = 1000;
const SHIFT_ORDER = { A: 1, B: 2, C: 3 };

class MachineStatusRegistry {
    constructor(offlineTimeoutMs = OFFLINE_TIMEOUT_MS) {
        this._machines = new Map();
        this._baselines = new Map();
        this._prodDayTotals = new Map(); // key: `${machineId}|${prodDate}` -> number
        this._shiftCfmCache = new Map(); // key: `${machineId}|${prodDate}` -> { A: {r,f}, B: {r,f}, C: {r,f} }
        this._hourlyShiftCache = new Map(); // key: `${machineId}|${prodDate}|${shiftId}` -> number
        this._shiftBreakupCache = new Map(); // prodDate -> { fetchedAt, shiftBreakup }
        this._writeQueues = new Map(); // machineId -> Promise
        this._hydrationPromise = Promise.resolve();
        this._subscribers = new Set();
        this._offlineTimeoutMs = offlineTimeoutMs;
        this._watchdogTimer = null;
        this._bootTimeMs = Date.now();
    }

    setHydrationPromise(promise) {
        this._hydrationPromise = Promise.resolve(promise).catch(() => {});
    }

    _enqueueDbWrite(machineId, fn) {
        const prev = this._writeQueues.get(machineId) || Promise.resolve();
        const next = prev
            .then(() => this._hydrationPromise)
            .then(fn)
            .catch((err) => {
                logger.error(`MMI DB write failed for ${machineId}: ${err?.message || err}`);
            });
        this._writeQueues.set(machineId, next);
    }

    async _getShiftSlots(prodDate, shiftId) {
        const nowMs = Date.now();
        const cached = this._shiftBreakupCache.get(prodDate);
        if (cached && nowMs - cached.fetchedAt < 15000) {
            return cached.shiftBreakup?.[shiftId] || null;
        }
        try {
            const cfg = await MachineSettings.getEffectiveGlobalShiftConfig(prodDate);
            const breakup = cfg?.shiftBreakup || null;
            this._shiftBreakupCache.set(prodDate, { fetchedAt: nowMs, shiftBreakup: breakup });
            return breakup?.[shiftId] || null;
        } catch {
            return cached?.shiftBreakup?.[shiftId] || null;
        }
    }

    async hydrateProdDayTotals(now = new Date()) {
        try {
            const { prodDate } = getProductionDayAndShift(now);
            const totalsMap = await MachineShiftLog.getAllProdDayTotals(prodDate);
            for (const [machineId, totals] of totalsMap.entries()) {
                this._prodDayTotals.set(`${machineId}|${prodDate}`, totals.totalProd);
                this._shiftCfmCache.set(`${machineId}|${prodDate}`, totals.shiftsCfm);
            }
        } catch {
            // DB may not be ready yet during early startup; will hydrate lazily
        }
    }

    /**
     * Update machine state from a PC agent payload and broadcast to SSE clients.
     */
    update(payload = {}) {
        const rawId = String(payload.machine_id ?? "").trim();
        if (!rawId) {
            throw new Error("Missing 'machine_id'");
        }
        const machineId = normalizeMachineId(rawId);

        const now = new Date();
        const nowMs = now.getTime();
        const nowIso = now.toISOString();
        const status = payload.status || "POWER_OFF";
        const calendarDate = formatYmd(now);
        const serverWindow = getProductionDayAndShift(now);
        const payloadProdDate =
            typeof payload.prod_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.prod_date)
                ? payload.prod_date
                : null;
        const prodDate = payloadProdDate || serverWindow.prodDate;
        const shiftId = serverWindow.shiftId;

        const rawProdToday = Number.parseInt(payload.production_count_today, 10) || 0;
        const rawRuntimeToday = Number.parseFloat(payload.runtime_seconds_today) || 0;
        const rawCfmR = Number.parseInt(payload.cfm_r?.error_count, 10) || 0;
        const rawCfmF = Number.parseInt(payload.cfm_f?.error_count, 10) || 0;

        const prevBase = this._baselines.get(machineId);
        let deltaProduction = 0;
        let deltaRuntimeSec = 0;
        let deltaCfmR = 0;
        let deltaCfmF = 0;

        if (prevBase && prevBase.calendarDate === calendarDate) {
            deltaProduction = rawProdToday >= prevBase.prodToday ? rawProdToday - prevBase.prodToday : rawProdToday;
            deltaRuntimeSec = rawRuntimeToday >= prevBase.runtimeToday ? rawRuntimeToday - prevBase.runtimeToday : rawRuntimeToday;
            deltaCfmR = rawCfmR >= prevBase.cfmR ? rawCfmR - prevBase.cfmR : rawCfmR;
            deltaCfmF = rawCfmF >= prevBase.cfmF ? rawCfmF - prevBase.cfmF : rawCfmF;
        } else if (prevBase && prevBase.calendarDate !== calendarDate) {
            // Calendar midnight rollover (inside Shift C): treat new day's positive counts as fresh deltas
            deltaProduction = rawProdToday;
            deltaRuntimeSec = rawRuntimeToday;
            deltaCfmR = rawCfmR;
            deltaCfmF = rawCfmF;
        } else {
            const key = `${machineId}|${prodDate}`;
            if (!this._prodDayTotals.has(key)) {
                deltaProduction = rawProdToday;
                deltaRuntimeSec = rawRuntimeToday;
            }
        }

        this._baselines.set(machineId, {
            calendarDate,
            prodToday: rawProdToday,
            runtimeToday: rawRuntimeToday,
            cfmR: rawCfmR,
            cfmF: rawCfmF,
        });

        const totalKey = `${machineId}|${prodDate}`;
        const hasShiftBreakdown =
            payload.shifts &&
            typeof payload.shifts === "object" &&
            ("A" in payload.shifts || "B" in payload.shifts || "C" in payload.shifts);

        let nextTotal;
        if (hasShiftBreakdown) {
            const isCurrentProdDay = prodDate === serverWindow.prodDate;
            const maxShiftOrder = isCurrentProdDay ? (SHIFT_ORDER[shiftId] || 3) : 3;
            const allowedShifts = ["A", "B", "C"].filter((sid) => SHIFT_ORDER[sid] <= maxShiftOrder);

            nextTotal = allowedShifts.reduce((sum, sid) => {
                const s = payload.shifts[sid];
                return sum + (Number.parseInt(s?.production_count, 10) || 0);
            }, 0);
            this._prodDayTotals.set(totalKey, nextTotal);

            this._enqueueDbWrite(machineId, async () => {
                const activeShiftObj = payload.shifts[shiftId];
                const activeShiftProd = Number.parseInt(activeShiftObj?.production_count, 10) || 0;
                const hKey = `${machineId}|${prodDate}|${shiftId}`;
                let prevHourlyProd = this._hourlyShiftCache.get(hKey);
                if (prevHourlyProd === undefined) {
                    const existingH = await MachineHourlyLog.getHourlyByShift(machineId, prodDate, shiftId);
                    prevHourlyProd = Object.values(existingH).reduce((sum, v) => sum + Number(v || 0), 0);
                }
                const hourlyDelta = activeShiftProd > prevHourlyProd ? activeShiftProd - prevHourlyProd : 0;
                if (hourlyDelta > 0) {
                    const customSlots = await this._getShiftSlots(prodDate, shiftId);
                    const hourKey = getShiftHourSlot(shiftId, now, customSlots);
                    await MachineHourlyLog.accumulateHourDelta({
                        machineId,
                        prodDate,
                        shiftId,
                        hourKey,
                        deltaProduction: hourlyDelta,
                    });
                    this._hourlyShiftCache.set(hKey, prevHourlyProd + hourlyDelta);
                } else {
                    this._hourlyShiftCache.set(hKey, prevHourlyProd);
                }

                // Also flush any final pieces from the just-ended shift into its last hour slot
                const prevSid = shiftId === "B" ? "A" : shiftId === "C" ? "B" : null;
                if (prevSid && payload.shifts[prevSid]) {
                    const prevShiftProd = Number.parseInt(payload.shifts[prevSid]?.production_count, 10) || 0;
                    const prevHKey = `${machineId}|${prodDate}|${prevSid}`;
                    let prevShiftHourly = this._hourlyShiftCache.get(prevHKey);
                    if (prevShiftHourly === undefined) {
                        const existingPrevH = await MachineHourlyLog.getHourlyByShift(machineId, prodDate, prevSid);
                        prevShiftHourly = Object.values(existingPrevH).reduce((sum, v) => sum + Number(v || 0), 0);
                    }
                    const prevDelta = prevShiftProd > prevShiftHourly ? prevShiftProd - prevShiftHourly : 0;
                    if (prevDelta > 0) {
                        await MachineHourlyLog.accumulateHourDelta({
                            machineId,
                            prodDate,
                            shiftId: prevSid,
                            hourKey: "h8",
                            deltaProduction: prevDelta,
                        });
                        this._hourlyShiftCache.set(prevHKey, prevShiftHourly + prevDelta);
                    } else {
                        this._hourlyShiftCache.set(prevHKey, prevShiftHourly);
                    }
                }

                const hasShiftCfm = allowedShifts.some(
                    (id) =>
                        payload.shifts[id] &&
                        typeof payload.shifts[id].cfm_error_r === "number" &&
                        typeof payload.shifts[id].cfm_error_f === "number"
                );

                if (hasShiftCfm) {
                    const shiftCfm = {
                        A: { r: Number.parseInt(payload.shifts.A?.cfm_error_r, 10) || 0, f: Number.parseInt(payload.shifts.A?.cfm_error_f, 10) || 0 },
                        B: { r: Number.parseInt(payload.shifts.B?.cfm_error_r, 10) || 0, f: Number.parseInt(payload.shifts.B?.cfm_error_f, 10) || 0 },
                        C: { r: Number.parseInt(payload.shifts.C?.cfm_error_r, 10) || 0, f: Number.parseInt(payload.shifts.C?.cfm_error_f, 10) || 0 },
                    };
                    this._shiftCfmCache.set(totalKey, shiftCfm);

                    for (const sid of allowedShifts) {
                        const s = payload.shifts[sid];
                        if (!s) continue;
                        const sProd = Number.parseInt(s.production_count, 10) || 0;
                        const sRun = Number.parseFloat(s.runtime_seconds) || 0;
                        const sCfmR = shiftCfm[sid].r;
                        const sCfmF = shiftCfm[sid].f;
                        if (sProd > 0 || sRun > 0 || sCfmR > 0 || sCfmF > 0) {
                            await MachineShiftLog.setShiftMetrics({
                                machineId,
                                prodDate,
                                shiftId: sid,
                                totalProduction: sProd,
                                totalRuntimeSec: sRun,
                                cfmErrorR: sCfmR,
                                cfmErrorF: sCfmF,
                            });
                        }
                    }
                    return;
                }

                const shiftCfm = this._shiftCfmCache.get(totalKey) || {
                    A: { r: 0, f: 0 },
                    B: { r: 0, f: 0 },
                    C: { r: 0, f: 0 },
                };
                const otherR = ["A", "B", "C"]
                    .filter((id) => id !== shiftId)
                    .reduce((sum, id) => sum + (shiftCfm[id]?.r || 0), 0);
                const otherF = ["A", "B", "C"]
                    .filter((id) => id !== shiftId)
                    .reduce((sum, id) => sum + (shiftCfm[id]?.f || 0), 0);
                const targetCfmR = Math.max(0, rawCfmR - otherR);
                const targetCfmF = Math.max(0, rawCfmF - otherF);
                shiftCfm[shiftId] = { r: targetCfmR, f: targetCfmF };
                this._shiftCfmCache.set(totalKey, shiftCfm);

                for (const sid of ["A", "B", "C"]) {
                    const s = payload.shifts[sid];
                    if (!s) continue;
                    const sProd = Number.parseInt(s.production_count, 10) || 0;
                    const sRun = Number.parseFloat(s.runtime_seconds) || 0;
                    const isActiveShift = sid === shiftId;
                    if (sProd > 0 || sRun > 0 || (isActiveShift && (targetCfmR > 0 || targetCfmF > 0))) {
                        await MachineShiftLog.setShiftMetrics({
                            machineId,
                            prodDate,
                            shiftId: sid,
                            totalProduction: sProd,
                            totalRuntimeSec: sRun,
                            cfmErrorR: isActiveShift ? targetCfmR : null,
                            cfmErrorF: isActiveShift ? targetCfmF : null,
                        });
                    }
                }
            });
        } else {
            const prevTotal = this._prodDayTotals.get(totalKey) || 0;
            nextTotal = prevTotal + deltaProduction;
            this._prodDayTotals.set(totalKey, nextTotal);

            if (deltaProduction > 0 || deltaRuntimeSec > 0 || deltaCfmR > 0 || deltaCfmF > 0) {
                this._enqueueDbWrite(machineId, async () => {
                    await MachineShiftLog.accumulateShiftDelta({
                        machineId,
                        prodDate,
                        shiftId,
                        deltaProduction,
                        deltaRuntimeSec,
                        deltaCfmR,
                        deltaCfmF,
                    });
                    if (deltaProduction > 0) {
                        const customSlots = await this._getShiftSlots(prodDate, shiftId);
                        const hourKey = getShiftHourSlot(shiftId, now, customSlots);
                        await MachineHourlyLog.accumulateHourDelta({
                            machineId,
                            prodDate,
                            shiftId,
                            hourKey,
                            deltaProduction,
                        });
                    }
                });
            }
        }

        const prevRecForStatus = this._machines.get(machineId);
        const statusChangedAtMs =
            !prevRecForStatus || prevRecForStatus.status !== status
                ? nowMs
                : (prevRecForStatus._statusChangedAtMs || nowMs);

        const record = {
            machine_id: machineId,
            machine_name: payload.machine_name || machineId,
            status,
            state_code: payload.state_code ?? null,
            state_name: payload.state_name || "Unknown",
            pcs_per_hr: status === "POWER_OFF" ? 0 : (Number.parseInt(payload.pcs_per_hr, 10) || 0),
            production_count_today: rawProdToday,
            production_count_prod_day: nextTotal,
            runtime_seconds_today: rawRuntimeToday,
            runtime_formatted_today: payload.runtime_formatted_today || "00:00:00",
            cfm_f: payload.cfm_f || null,
            cfm_r: payload.cfm_r || null,
            cfm_error_total_today: rawCfmR + rawCfmF,
            prod_date: prodDate,
            shift_id: shiftId,
            process_running: Boolean(payload.process_running),
            cfm_connected: Boolean(payload.cfm_connected),
            last_crimp_at: payload.last_crimp_at ?? null,
            last_heartbeat_at: payload.last_heartbeat_at ?? null,
            last_event: payload.last_event ?? null,
            log_file: payload.log_file ?? null,
            agent_timestamp: payload.timestamp ?? null,
            server_received_at: nowIso,
            status_changed_at: new Date(statusChangedAtMs).toISOString(),
            _statusChangedAtMs: statusChangedAtMs,
            _lastSeenMs: nowMs,
        };

        this._machines.set(machineId, record);
        const snapshot = this.getSnapshot();
        this._broadcast(snapshot);
        return snapshot;
    }

    /**
     * Mark stale machines as POWER_OFF and broadcast if any changed.
     */
    checkTimeouts() {
        const nowMs = Date.now();
        let changed = false;

        for (const rec of this._machines.values()) {
            const ageMs = nowMs - rec._lastSeenMs;
            if (ageMs > this._offlineTimeoutMs && rec.status !== "POWER_OFF") {
                rec.status = "POWER_OFF";
                rec.state_name = "ConnectionLost";
                rec.cfm_connected = false;
                rec.pcs_per_hr = 0;
                rec._statusChangedAtMs = nowMs;
                rec.status_changed_at = new Date(nowMs).toISOString();
                changed = true;
            }
        }

        if (changed) {
            this._broadcast(this.getSnapshot());
        }
    }

    /**
     * Build sorted snapshot of all registered machines.
     */
    getSnapshot() {
        const now = new Date();
        const nowMs = now.getTime();
        const { prodDate } = getProductionDayAndShift(now);
        const ids = new Set(this._machines.keys());

        for (const key of this._prodDayTotals.keys()) {
            const [mId, pDate] = key.split("|");
            if (pDate === prodDate) {
                ids.add(mId);
            }
        }

        return Array.from(ids)
            .sort()
            .map((id) => {
                const rec = this._machines.get(id);
                const prodDayTotal = this._prodDayTotals.get(`${id}|${prodDate}`) || 0;

                if (!rec) {
                    return {
                        machine_id: id,
                        machine_name: id,
                        status: "POWER_OFF",
                        state_code: null,
                        state_name: "Offline",
                        pcs_per_hr: 0,
                        production_count_today: 0,
                        production_count_prod_day: prodDayTotal,
                        prod_date: prodDate,
                        seconds_since_update: null,
                        status_changed_at: new Date(this._bootTimeMs).toISOString(),
                        status_duration_sec: Math.max(0, Math.floor((nowMs - this._bootTimeMs) / 1000)),
                        server_uptime_sec: Math.max(0, Math.floor((nowMs - this._bootTimeMs) / 1000)),
                        server_now_ms: nowMs,
                    };
                }

                const ageSec = Math.round(((nowMs - rec._lastSeenMs) / 1000) * 10) / 10;
                const status = nowMs - rec._lastSeenMs > this._offlineTimeoutMs ? "POWER_OFF" : rec.status;
                const statusChangedAtMs =
                    status === "POWER_OFF" && rec.status !== "POWER_OFF"
                        ? rec._lastSeenMs + this._offlineTimeoutMs
                        : (rec._statusChangedAtMs || nowMs);
                const { _lastSeenMs, _statusChangedAtMs, ...clean } = rec;
                const isSameProdDay = clean.prod_date === prodDate;
                return {
                    ...clean,
                    status,
                    status_changed_at: new Date(statusChangedAtMs).toISOString(),
                    status_duration_sec: Math.max(0, Math.floor((nowMs - statusChangedAtMs) / 1000)),
                    server_uptime_sec: Math.max(0, Math.floor((nowMs - this._bootTimeMs) / 1000)),
                    server_now_ms: nowMs,
                    pcs_per_hr: status === "POWER_OFF" ? 0 : clean.pcs_per_hr,
                    production_count_today: isSameProdDay ? clean.production_count_today : 0,
                    runtime_seconds_today: isSameProdDay ? clean.runtime_seconds_today : 0,
                    runtime_formatted_today: isSameProdDay ? clean.runtime_formatted_today : "00:00:00",
                    production_count_prod_day: prodDayTotal,
                    prod_date: prodDate,
                    seconds_since_update: ageSec,
                };
            });
    }

    subscribe(res) {
        this._subscribers.add(res);
        const initial = JSON.stringify(this.getSnapshot());
        res.write(`data: ${initial}\n\n`);
    }

    unsubscribe(res) {
        this._subscribers.delete(res);
    }

    _broadcast(snapshot) {
        if (this._subscribers.size === 0) return;
        const frame = `data: ${JSON.stringify(snapshot)}\n\n`;
        for (const res of Array.from(this._subscribers)) {
            try {
                res.write(frame);
            } catch {
                this._subscribers.delete(res);
            }
        }
    }

    startWatchdog() {
        if (this._watchdogTimer) return;
        this._watchdogTimer = setInterval(() => {
            this.checkTimeouts();
        }, WATCHDOG_INTERVAL_MS);
        if (typeof this._watchdogTimer.unref === "function") {
            this._watchdogTimer.unref();
        }
    }
}

const machineStatusRegistry = new MachineStatusRegistry();
export default machineStatusRegistry;
export { MachineStatusRegistry };
