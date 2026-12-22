import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";
import { getProductionDayAndShift, SHIFT_DEFINITIONS } from "../utils/shiftWindow.util.js";
import MachineSettings from "./machineSettings.model.js";

const SHIFT_ORDER = { A: 1, B: 2, C: 3 };
const DEFAULT_TARGET_JPH = 1350;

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
                        targetJph FLOAT NOT NULL DEFAULT 1350,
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
                    0, ?, ${DEFAULT_TARGET_JPH}, GETDATE()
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
        cfmErrorR = null,
        cfmErrorF = null,
    }) {
        const shiftDef = SHIFT_DEFINITIONS.find((s) => s.id === shiftId) || SHIFT_DEFINITIONS[0];
        const updateCfm = cfmErrorR !== null && cfmErrorF !== null;
        const query = updateCfm
            ? `
                MERGE mmi_machine_shift_logs AS target
                USING (SELECT ? AS machineId, CAST(? AS DATE) AS prodDate, ? AS shiftId) AS src
                ON target.machineId = src.machineId
                   AND target.prodDate = src.prodDate
                   AND target.shiftId = src.shiftId
                WHEN MATCHED THEN
                    UPDATE SET
                        totalProduction = ?,
                        totalRuntimeSec = ?,
                        cfmErrorR = ?,
                        cfmErrorF = ?,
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
                        0, ?, ${DEFAULT_TARGET_JPH}, GETDATE()
                    );
            `
            : `
                MERGE mmi_machine_shift_logs AS target
                USING (SELECT ? AS machineId, CAST(? AS DATE) AS prodDate, ? AS shiftId) AS src
                ON target.machineId = src.machineId
                   AND target.prodDate = src.prodDate
                   AND target.shiftId = src.shiftId
                WHEN MATCHED THEN
                    UPDATE SET
                        totalProduction = ?,
                        totalRuntimeSec = ?,
                        updatedAt = GETDATE()
                WHEN NOT MATCHED THEN
                    INSERT (
                        machineId, prodDate, shiftId,
                        cfmErrorR, cfmErrorF, totalRuntimeSec, totalProduction,
                        breakdownMin, workingHours, targetJph, updatedAt
                    )
                    VALUES (
                        src.machineId, src.prodDate, src.shiftId,
                        0, 0, ?, ?,
                        0, ?, ${DEFAULT_TARGET_JPH}, GETDATE()
                    );
            `;
        const params = updateCfm
            ? [
                machineId, prodDate, shiftId,
                totalProduction, totalRuntimeSec, cfmErrorR, cfmErrorF,
                cfmErrorR, cfmErrorF, totalRuntimeSec, totalProduction,
                shiftDef.defaultWorkingHours,
            ]
            : [
                machineId, prodDate, shiftId,
                totalProduction, totalRuntimeSec,
                totalRuntimeSec, totalProduction,
                shiftDef.defaultWorkingHours,
            ];
        await executeQuery(query, params);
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
                    shiftId,
                    ISNULL(totalProduction, 0) AS totalProd,
                    ISNULL(cfmErrorR, 0) AS cfmR,
                    ISNULL(cfmErrorF, 0) AS cfmF
             FROM mmi_machine_shift_logs
             WHERE prodDate = CAST(? AS DATE)`,
            [prodDate]
        );
        const map = new Map();
        for (const r of rows || []) {
            if (!map.has(r.machineId)) {
                map.set(r.machineId, {
                    totalProd: 0,
                    shiftsCfm: { A: { r: 0, f: 0 }, B: { r: 0, f: 0 }, C: { r: 0, f: 0 } },
                });
            }
            const entry = map.get(r.machineId);
            entry.totalProd += Number(r.totalProd || 0);
            if (entry.shiftsCfm[r.shiftId]) {
                entry.shiftsCfm[r.shiftId] = {
                    r: Number(r.cfmR || 0),
                    f: Number(r.cfmF || 0),
                };
            }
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
        const effectiveSettings = await MachineSettings.getEffectiveForMachine(machineId, prodDate);
        const shiftWorkingMap = {
            A: effectiveSettings.workingHoursA,
            B: effectiveSettings.workingHoursB,
            C: effectiveSettings.workingHoursC,
        };
        const fallbackJph = effectiveSettings.targetJph || DEFAULT_TARGET_JPH;
        const shiftTargetJphMap = {
            A: effectiveSettings.targetJphA || fallbackJph,
            B: effectiveSettings.targetJphB || fallbackJph,
            C: effectiveSettings.targetJphC || fallbackJph,
        };

        const byShift = new Map((rows || []).map((r) => [r.shiftId, r]));
        const { prodDate: currentProdDate, shiftId: currentShiftId } = getProductionDayAndShift();
        const isCurrentProdDay = prodDate === currentProdDate;
        const maxShiftOrder = isCurrentProdDay ? (SHIFT_ORDER[currentShiftId] || 3) : 3;
        const isManualMachine = machineId === "C&C-20" || machineId === "C&C-22";

        return SHIFT_DEFINITIONS.map((def) => {
            const isFutureShift = !isManualMachine && isCurrentProdDay && (SHIFT_ORDER[def.id] || 0) > maxShiftOrder;
            const r = byShift.get(def.id);
            const totalRuntimeSec = isFutureShift ? 0 : Number(r?.totalRuntimeSec || 0);
            const totalRuntimeHrs = Number((totalRuntimeSec / 3600).toFixed(2));
            const totalProduction = isFutureShift ? 0 : Number(r?.totalProduction || 0);
            const workingHours = shiftWorkingMap[def.id] ?? def.defaultWorkingHours;
            const targetJph = shiftTargetJphMap[def.id] ?? fallbackJph;
            const breakdownMin = Number(r?.breakdownMin || 0);
            const cfmErrorR = isFutureShift ? 0 : Number(r?.cfmErrorR || 0);
            const cfmErrorF = isFutureShift ? 0 : Number(r?.cfmErrorF || 0);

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

    static async getDailyProductionByDate(prodDate) {
        const [rows] = await executeQuery(
            `SELECT
                machineId,
                shiftId,
                totalProduction,
                totalRuntimeSec,
                workingHours,
                targetJph,
                cfmErrorR,
                cfmErrorF
             FROM mmi_machine_shift_logs
             WHERE prodDate = CAST(? AS DATE)`,
            [prodDate]
        );
        return rows || [];
    }

    static async upsertUserFields({
        machineId,
        prodDate,
        shiftId,
        operatorName = "",
        inspectorName = "",
        breakdownMin = 0,
        workingHours = 8.5,
        targetJph = DEFAULT_TARGET_JPH,
        cfmErrorR = undefined,
        cfmErrorF = undefined,
        totalProduction = undefined,
        totalRuntimeSec = undefined,
    }) {
        const hasManualMetrics =
            cfmErrorR !== undefined ||
            cfmErrorF !== undefined ||
            totalProduction !== undefined ||
            totalRuntimeSec !== undefined;

        if (hasManualMetrics) {
            const cfmRVal = Math.max(0, Number.parseInt(cfmErrorR, 10) || 0);
            const cfmFVal = Math.max(0, Number.parseInt(cfmErrorF, 10) || 0);
            const prodVal = Math.max(0, Number.parseInt(totalProduction, 10) || 0);
            const runtimeVal = Math.max(0, Number.parseFloat(totalRuntimeSec) || 0);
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
                        cfmErrorR = ?,
                        cfmErrorF = ?,
                        totalProduction = ?,
                        totalRuntimeSec = ?,
                        updatedAt = GETDATE()
                WHEN NOT MATCHED THEN
                    INSERT (
                        machineId, prodDate, shiftId,
                        operatorName, inspectorName,
                        breakdownMin, workingHours, targetJph,
                        cfmErrorR, cfmErrorF, totalProduction, totalRuntimeSec,
                        updatedAt
                    )
                    VALUES (
                        src.machineId, src.prodDate, src.shiftId,
                        ?, ?, ?, ?, ?,
                        ?, ?, ?, ?,
                        GETDATE()
                    );
            `;
            await executeQuery(query, [
                machineId, prodDate, shiftId,
                operatorName, inspectorName, breakdownMin, workingHours, targetJph,
                cfmRVal, cfmFVal, prodVal, runtimeVal,
                operatorName, inspectorName, breakdownMin, workingHours, targetJph,
                cfmRVal, cfmFVal, prodVal, runtimeVal,
            ]);
            return;
        }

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
