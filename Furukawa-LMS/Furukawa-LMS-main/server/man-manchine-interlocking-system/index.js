import machineStatusRouter from "./routers/machineStatus.router.js";
import machineStatusRegistry from "./services/machineStatusRegistry.service.js";
import MachineShiftLog from "./models/machineShiftLog.model.js";
import { poolPromise } from "../db/connectDB.js";

machineStatusRegistry.startWatchdog();

// Ensure MSSQL table exists and hydrate today's production totals once DB is connected
poolPromise
    .then(async (pool) => {
        if (!pool) return;
        await MachineShiftLog.init();
        await machineStatusRegistry.hydrateProdDayTotals();
    })
    .catch(() => {});

export default machineStatusRouter;
export { machineStatusRegistry, MachineShiftLog };
