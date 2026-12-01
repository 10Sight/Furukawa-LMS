import machineStatusRouter from "./routers/machineStatus.router.js";
import machineStatusRegistry from "./services/machineStatusRegistry.service.js";

machineStatusRegistry.startWatchdog();

export default machineStatusRouter;
export { machineStatusRegistry };