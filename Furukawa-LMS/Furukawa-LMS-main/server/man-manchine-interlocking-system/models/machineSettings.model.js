import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";
import { normalizeMachineId, SHIFT_DEFINITIONS } from "../utils/shiftWindow.util.js";

export const DEFAULT_MACHINE_SETTINGS = {
    targetJph: 1350,
    workingHoursA: SHIFT_DEFINITIONS.find((s) => s.id === "A")?.defaultWorkingHours || 7.67,
    workingHoursB: SHIFT_DEFINITIONS.find((s) => s.id === "B")?.defaultWorkingHours || 7.67,
    workingHoursC: SHIFT_DEFINITIONS.find((s) => s.id === "C")?.defaultWorkingHours || 6.5,
};

class MachineSettings {
    static async init() {
        try {
            if (!(await migrationHelper.tableExists("mmi_machine_settings"))) {
                await executeQuery(`
                    CREATE TABLE mmi_machine_settings (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        machineId NVARCHAR(50) NOT NULL,
                        effectiveFrom DATE NOT NULL,
                        targetJph FLOAT NOT NULL DEFAULT 1350,
                        workingHoursA FLOAT NOT NULL DEFAULT 7.67,
                        workingHoursB FLOAT NOT NULL DEFAULT 7.67,
                        workingHoursC FLOAT NOT NULL DEFAULT 6.5,
                        updatedAt DATETIME DEFAULT GETDATE(),
                        CONSTRAINT UQ_mmi_machine_settings UNIQUE (machineId, effectiveFrom)
                    )
                `);
                await migrationHelper.ensureIndexExists(
                    "mmi_machine_settings",
                    "IX_mmi_machine_settings_lookup",
                    "CREATE INDEX IX_mmi_machine_settings_lookup ON mmi_machine_settings(machineId, effectiveFrom DESC)"
                );
            }
            logger.info("mmi_machine_settings table verified/created in MSSQL.");
        } catch (err) {
            logger.error("Failed to initialize mmi_machine_settings:", err.message);
        }
    }

    static async getEffectiveForMachine(rawMachineId, prodDate) {
        const machineId = normalizeMachineId(rawMachineId);
        const [rows] = await executeQuery(
            `SELECT TOP 1
                machineId,
                CONVERT(VARCHAR(10), effectiveFrom, 23) AS effectiveFrom,
                targetJph,
                workingHoursA,
                workingHoursB,
                workingHoursC,
                updatedAt
             FROM mmi_machine_settings
             WHERE machineId = ? AND effectiveFrom <= CAST(? AS DATE)
             ORDER BY effectiveFrom DESC`,
            [machineId, prodDate]
        );
        const row = rows?.[0];
        if (!row) {
            return {
                machineId,
                effectiveFrom: null,
                ...DEFAULT_MACHINE_SETTINGS,
            };
        }
        return {
            machineId,
            effectiveFrom: row.effectiveFrom || null,
            targetJph: Number(row.targetJph) > 0 ? Number(row.targetJph) : DEFAULT_MACHINE_SETTINGS.targetJph,
            workingHoursA: Number(row.workingHoursA) > 0 ? Number(row.workingHoursA) : DEFAULT_MACHINE_SETTINGS.workingHoursA,
            workingHoursB: Number(row.workingHoursB) > 0 ? Number(row.workingHoursB) : DEFAULT_MACHINE_SETTINGS.workingHoursB,
            workingHoursC: Number(row.workingHoursC) > 0 ? Number(row.workingHoursC) : DEFAULT_MACHINE_SETTINGS.workingHoursC,
            updatedAt: row.updatedAt || null,
        };
    }

    static async getAllEffectiveByDate(prodDate) {
        const [rows] = await executeQuery(
            `;WITH Ranked AS (
                SELECT
                    machineId,
                    CONVERT(VARCHAR(10), effectiveFrom, 23) AS effectiveFrom,
                    targetJph,
                    workingHoursA,
                    workingHoursB,
                    workingHoursC,
                    updatedAt,
                    ROW_NUMBER() OVER (PARTITION BY machineId ORDER BY effectiveFrom DESC) AS rn
                FROM mmi_machine_settings
                WHERE effectiveFrom <= CAST(? AS DATE)
            )
            SELECT machineId, effectiveFrom, targetJph, workingHoursA, workingHoursB, workingHoursC, updatedAt
            FROM Ranked
            WHERE rn = 1`,
            [prodDate]
        );

        const map = new Map();
        for (const row of rows || []) {
            const machineId = normalizeMachineId(row.machineId);
            map.set(machineId, {
                machineId,
                effectiveFrom: row.effectiveFrom || null,
                targetJph: Number(row.targetJph) > 0 ? Number(row.targetJph) : DEFAULT_MACHINE_SETTINGS.targetJph,
                workingHoursA: Number(row.workingHoursA) > 0 ? Number(row.workingHoursA) : DEFAULT_MACHINE_SETTINGS.workingHoursA,
                workingHoursB: Number(row.workingHoursB) > 0 ? Number(row.workingHoursB) : DEFAULT_MACHINE_SETTINGS.workingHoursB,
                workingHoursC: Number(row.workingHoursC) > 0 ? Number(row.workingHoursC) : DEFAULT_MACHINE_SETTINGS.workingHoursC,
                updatedAt: row.updatedAt || null,
            });
        }
        return map;
    }

    static async upsertSetting({
        machineId: rawMachineId,
        effectiveFrom,
        targetJph,
        workingHoursA,
        workingHoursB,
        workingHoursC,
    }) {
        const machineId = normalizeMachineId(rawMachineId);
        const safeJph = Number(targetJph) > 0 ? Number(targetJph) : DEFAULT_MACHINE_SETTINGS.targetJph;
        const safeA = Number(workingHoursA) > 0 ? Number(workingHoursA) : DEFAULT_MACHINE_SETTINGS.workingHoursA;
        const safeB = Number(workingHoursB) > 0 ? Number(workingHoursB) : DEFAULT_MACHINE_SETTINGS.workingHoursB;
        const safeC = Number(workingHoursC) > 0 ? Number(workingHoursC) : DEFAULT_MACHINE_SETTINGS.workingHoursC;

        await executeQuery(
            `MERGE mmi_machine_settings AS target
             USING (SELECT ? AS machineId, CAST(? AS DATE) AS effectiveFrom) AS src
             ON target.machineId = src.machineId AND target.effectiveFrom = src.effectiveFrom
             WHEN MATCHED THEN
                 UPDATE SET
                     targetJph = ?,
                     workingHoursA = ?,
                     workingHoursB = ?,
                     workingHoursC = ?,
                     updatedAt = GETDATE()
             WHEN NOT MATCHED THEN
                 INSERT (machineId, effectiveFrom, targetJph, workingHoursA, workingHoursB, workingHoursC, updatedAt)
                 VALUES (src.machineId, src.effectiveFrom, ?, ?, ?, ?, GETDATE());`,
            [
                machineId, effectiveFrom,
                safeJph, safeA, safeB, safeC,
                safeJph, safeA, safeB, safeC,
            ]
        );

        // Keep any existing shift log rows for this effectiveFrom date synced across all 3 shifts
        await executeQuery(
            `UPDATE mmi_machine_shift_logs
             SET
                 targetJph = ?,
                 workingHours = CASE shiftId
                     WHEN 'A' THEN ?
                     WHEN 'B' THEN ?
                     WHEN 'C' THEN ?
                     ELSE workingHours
                 END,
                 updatedAt = GETDATE()
             WHERE machineId = ? AND prodDate = CAST(? AS DATE)`,
            [safeJph, safeA, safeB, safeC, machineId, effectiveFrom]
        );

        return this.getEffectiveForMachine(machineId, effectiveFrom);
    }
}

export default MachineSettings;
