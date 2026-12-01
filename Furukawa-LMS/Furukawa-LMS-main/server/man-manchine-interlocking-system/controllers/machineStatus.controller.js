import machineStatusRegistry from "../services/machineStatusRegistry.service.js";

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

    if (typeof res.flushHeaders === "function") res.flushHeaders();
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