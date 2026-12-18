import machineStatusRouter from "./routers/machineStatus.router.js";
import machineStatusRegistry from "./services/machineStatusRegistry.service.js";
import MachineShiftLog from "./models/machineShiftLog.model.js";
import MachineSettings from "./models/machineSettings.model.js";
import MachineHourlyLog from "./models/machineHourlyLog.model.js";
import Yy8FerruelRecord from "./models/yy8FerruelRecord.model.js";
import Yy8MisRecord from "./models/yy8MisRecord.model.js";
import { poolPromise } from "../db/connectDB.js";

machineStatusRegistry.startWatchdog();

// Ensure MSSQL tables exist and hydrate today's production totals once DB is connected
const hydrationPromise = poolPromise
    .then(async (pool) => {
        if (!pool) return;
        await MachineShiftLog.init();
        await MachineSettings.init();
        await MachineHourlyLog.init();
        await Yy8FerruelRecord.init();
        await Yy8MisRecord.init();
        await machineStatusRegistry.hydrateProdDayTotals();
    })
    .catch(() => {});

machineStatusRegistry.setHydrationPromise(hydrationPromise);

export default machineStatusRouter;
export { machineStatusRegistry, MachineShiftLog, MachineSettings, MachineHourlyLog, Yy8FerruelRecord, Yy8MisRecord };
