const OFFLINE_TIMEOUT_MS = 6000;
const WATCHDOG_INTERVAL_MS = 1000;

class MachineStatusRegistry {
    constructor(offlineTimeoutMs = OFFLINE_TIMEOUT_MS) {
        this._machines = new Map();
        this._subscribers = new Set();
        this._offlineTimeoutMs = offlineTimeoutMs;
        this._watchdogTimer = null;
    }

    // Update machine state from a PC agent payload and broadcast to SSE clients.
    update(payload = {}) {
        const machineId = String(payload.machine_id ?? "").trim();
        if (!machineId) throw new Error("Missing 'machine_id'");

        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const status = payload.status || "POWER_OFF";
        const record = {
            machine_id: machineId,
            machine_name: payload.machine_name || machineId,
            status,
            state_code: payload.state_code ?? null,
            state_name: payload.state_name || "Unknown",
            pcs_per_hr: status === "POWER_OFF" ? 0 : (Number.parseInt(payload.pcs_per_hr, 10) || 0),
            process_running: Boolean(payload.process_running),
            cfm_connected: Boolean(payload.cfm_connected),
            last_crimp_at: payload.last_crimp_at ?? null,
            last_heartbeat_at: payload.last_heartbeat_at ?? null,
            last_event: payload.last_event ?? null,
            log_file: payload.log_file ?? null,
            agent_timestamp: payload.timestamp ?? null,
            server_received_at: nowIso,
            _lastSeenMs: nowMs,
        };

        this._machines.set(machineId, record);
        const snapshot = this.getSnapshot();
        this._broadcast(snapshot);
        return snapshot;
    }

    // Mark stale machines as POWER_OFF and broadcast if any changed.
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
                changed = true;
            }
        }
        if (changed) this._broadcast(this.getSnapshot());
    }

    // Build sorted snapshot of all registered machines.
    getSnapshot() {
        const nowMs = Date.now();
        const sortedIds = Array.from(this._machines.keys()).sort();

        return sortedIds.map((id) => {
            const rec = this._machines.get(id);
            const ageSec = Math.round(((nowMs - rec._lastSeenMs) / 1000) * 10) / 10;
            const status = nowMs - rec._lastSeenMs > this._offlineTimeoutMs ? "POWER_OFF" : rec.status;
            const { _lastSeenMs, ...clean } = rec;
            return {
                ...clean,
                status,
                pcs_per_hr: status === "POWER_OFF" ? 0 : clean.pcs_per_hr,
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