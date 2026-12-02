import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";
import { SHIFT_DEFINITIONS } from "../utils/shiftWindow.util.js";

class MachineShiftLog {
    static async init() {
        try {
            if (!await migrationHelper.tableExists("mmi_machine_shift_logs")) {
                await executeQuery(`
                    CREATE TABLE mmi_machine_shift_logs (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        machineId NVARCHAR(50) NOT NULL,
                        prodDate DATE NOT NULL,
                        shiftId NVARCHAR(10) NOT NULL,
                        operatorName NVARCHAR(255) NULL,
                        inspectorName NVARCHAR(255) NULL,
                        cfmErrorR INT NOT NULL DEFAULT 0,
                        cfmErrorF INT NOT NULL DEFAULT 0,
                        totalRuntimeSec FLOAT NOT NULL DEFAULT 0,
                        totalProduction INT NOT NULL DEFAULT 0,
                        breakdownMin FLOAT NOT NULL DEFAULT 0,
                        workingHours FLOAT NOT NULL DEFAULT 7.67,
                        targetJph FLOAT NOT NULL DEFAULT 0,
                        updatedAt DATETIME DEFAULT GETDATE(),
                        CONSTRAINT UQ_mmi_machine_shift UNIQUE (machineId, prodDate, shiftId)
                    )
                `);
                await migrationHelper.ensureIndexExists(
                    "mmi_machine_shift_logs",
                    "IX_mmi_machine_shift_date",
                    "CREATE INDEX IX_mmi_machine_shift_date ON mmi_machine_shift_logs(machineId, prodDate)"
                );
            }
            logger.info("mmi_machine_shift_logs table verified/created in MSSQL.");
        } catch (err) {
            logger.error("Failed to initialize mmi_machine_shift_logs:", err.message);
        }
    }

    static async accumulateShiftDelta({
        machineId,
        prodDate,
        shiftId,
        deltaProduction = 0,
        deltaRuntimeSec = 0,
        deltaCfmR = 0,
        deltaCfmF = 0,
    }) {
        const shiftDef = SHIFT_DEFINITIONS.find((s) => s.id === shiftId) || SHIFT_DEFINITIONS[0];
        const query = `
            MERGE mmi_machine_shift_logs AS target
            USING (SELECT ? AS machineId, CAST(? AS DATE) AS prodDate, ? AS shiftId) AS src
            ON target.machineId = src.machineId
               AND target.prodDate = src.prodDate
               AND target.shiftId = src.shiftId
            WHEN MATCHED THEN
                UPDATE SET
                    totalProduction = target.totalProduction + ?,
                    totalRuntimeSec = target.totalRuntimeSec + ?,
                    cfmErrorR = target.cfmErrorR + ?,
                    cfmErrorF = target.cfmErrorF + ?,
                    updatedAt = GETDATE()
            WHEN NOT MATCHED THEN
                INSERT (
                    machineId, prodDate, shiftId,
                    cfmErrorR, cfmErrorF, totalRuntimeSec, totalProduction,
                    breakdownMin, workingHours, targetJph, updatedAt
                )
                VALUES (
                    src.machineId, src.prodDate, src.shiftId,
                    ?, ?, ?, ?,
                    0, ?, 0, GETDATE()
                );
        `;
        await executeQuery(query, [
            machineId, prodDate, shiftId,
            deltaProduction, deltaRuntimeSec, deltaCfmR, deltaCfmF,
            deltaCfmR, deltaCfmF, deltaRuntimeSec, deltaProduction,
            shiftDef.defaultWorkingHours,
        ]);
    }

    static async setShiftMetrics({
        machineId,
        prodDate,
        shiftId,
        totalProduction = 0,
        totalRuntimeSec = 0,
        deltaCfmR = 0,
        deltaCfmF = 0,
    }) {
        const shiftDef = SHIFT_DEFINITIONS.find((s) => s.id === shiftId) || SHIFT_DEFINITIONS[0];
        const query = `
            MERGE mmi_machine_shift_logs AS target
            USING (SELECT ? AS machineId, CAST(? AS DATE) AS prodDate, ? AS shiftId) AS src
            ON target.machineId = src.machineId
               AND target.prodDate = src.prodDate
               AND target.shiftId = src.shiftId
            WHEN MATCHED THEN
                UPDATE SET
                    totalProduction = ?,
                    totalRuntimeSec = ?,
                    cfmErrorR = target.cfmErrorR + ?,
                    cfmErrorF = target.cfmErrorF + ?,
                    updatedAt = GETDATE()
            WHEN NOT MATCHED THEN
                INSERT (
                    machineId, prodDate, shiftId,
                    cfmErrorR, cfmErrorF, totalRuntimeSec, totalProduction,
                    breakdownMin, workingHours, targetJph, updatedAt
                )
                VALUES (
                    src.machineId, src.prodDate, src.shiftId,
                    ?, ?, ?, ?,
                    0, ?, 0, GETDATE()
                );
        `;
        await executeQuery(query, [
            machineId, prodDate, shiftId,
            totalProduction, totalRuntimeSec, deltaCfmR, deltaCfmF,
            deltaCfmR, deltaCfmF, totalRuntimeSec, totalProduction,
            shiftDef.defaultWorkingHours,
        ]);
    }

    static async getProdDayTotalProduction(machineId, prodDate) {
        const [rows] = await executeQuery(
            `SELECT ISNULL(SUM(totalProduction), 0) AS totalProd
             FROM mmi_machine_shift_logs
             WHERE machineId = ? AND prodDate = CAST(? AS DATE)`,
            [machineId, prodDate]
        );
        return Number(rows?.[0]?.totalProd || 0);
    }

    static async getAllProdDayTotals(prodDate) {
        const [rows] = await executeQuery(
            `SELECT machineId,
                    ISNULL(SUM(totalProduction), 0) AS totalProd,
                    ISNULL(SUM(cfmErrorR), 0) AS totalCfmR,
                    ISNULL(SUM(cfmErrorF), 0) AS totalCfmF
             FROM mmi_machine_shift_logs
             WHERE prodDate = CAST(? AS DATE)
             GROUP BY machineId`,
            [prodDate]
        );
        const map = new Map();
        for (const r of rows || []) {
            map.set(r.machineId, {
                totalProd: Number(r.totalProd || 0),
                totalCfmR: Number(r.totalCfmR || 0),
                totalCfmF: Number(r.totalCfmF || 0),
            });
        }
        return map;
    }

    static async getSummaryByDate(machineId, prodDate) {
        const [rows] = await executeQuery(
            `SELECT
                machineId,
                CONVERT(VARCHAR(10), prodDate, 23) AS prodDate,
                shiftId,
                operatorName,
                inspectorName,
                cfmErrorR,
                cfmErrorF,
                totalRuntimeSec,
                totalProduction,
                breakdownMin,
                workingHours,
                targetJph,
                updatedAt
             FROM mmi_machine_shift_logs
             WHERE machineId = ? AND prodDate = CAST(? AS DATE)`,
            [machineId, prodDate]
        );

        const byShift = new Map((rows || []).map((r) => [r.shiftId, r]));

        return SHIFT_DEFINITIONS.map((def) => {
            const r = byShift.get(def.id);
            const totalRuntimeSec = Number(r?.totalRuntimeSec || 0);
            const totalRuntimeHrs = Number((totalRuntimeSec / 3600).toFixed(2));
            const totalProduction = Number(r?.totalProduction || 0);
            const workingHours = r?.workingHours !== undefined && r?.workingHours !== null
                ? Number(r.workingHours)
                : def.defaultWorkingHours;
            const targetJph = Number(r?.targetJph || 0);
            const breakdownMin = Number(r?.breakdownMin || 0);
            const cfmErrorR = Number(r?.cfmErrorR || 0);
            const cfmErrorF = Number(r?.cfmErrorF || 0);

            const denomHours = workingHours > 0 ? workingHours : totalRuntimeHrs;
            const actualJph = denomHours > 0 ? Math.round(totalProduction / denomHours) : 0;
            const targetTotal = targetJph * workingHours;
            const efficiency = targetTotal > 0
                ? Number(((totalProduction / targetTotal) * 100).toFixed(1))
                : 0;

            return {
                shiftId: def.id,
                label: def.label,
                machineId,
                prodDate,
                operatorName: r?.operatorName || "",
                inspectorName: r?.inspectorName || "",
                cfmErrorR,
                cfmErrorF,
                cfmErrorTotal: cfmErrorR + cfmErrorF,
                totalRuntimeSec,
                totalRuntimeHrs,
                totalProduction,
                breakdownMin,
                workingHours,
                targetJph,
                actualJph,
                efficiency,
            };
        });
    }

    static async upsertUserFields({
        machineId,
        prodDate,
        shiftId,
        operatorName = "",
        inspectorName = "",
        breakdownMin = 0,
        workingHours = 8.5,
        targetJph = 0,
    }) {
        const query = `
            MERGE mmi_machine_shift_logs AS target
            USING (SELECT ? AS machineId, CAST(? AS DATE) AS prodDate, ? AS shiftId) AS src
            ON target.machineId = src.machineId
               AND target.prodDate = src.prodDate
               AND target.shiftId = src.shiftId
            WHEN MATCHED THEN
                UPDATE SET
                    operatorName = ?,
                    inspectorName = ?,
                    breakdownMin = ?,
                    workingHours = ?,
                    targetJph = ?,
                    updatedAt = GETDATE()
            WHEN NOT MATCHED THEN
                INSERT (
                    machineId, prodDate, shiftId,
                    operatorName, inspectorName,
                    breakdownMin, workingHours, targetJph, updatedAt
                )
                VALUES (
                    src.machineId, src.prodDate, src.shiftId,
                    ?, ?, ?, ?, ?, GETDATE()
                );
        `;
        await executeQuery(query, [
            machineId, prodDate, shiftId,
            operatorName, inspectorName, breakdownMin, workingHours, targetJph,
            operatorName, inspectorName, breakdownMin, workingHours, targetJph,
        ]);
    }
}

export default MachineShiftLog;
