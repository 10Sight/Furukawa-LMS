import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";
import { normalizeMachineId, SHIFT_DEFINITIONS } from "../utils/shiftWindow.util.js";

export const DEFAULT_SHIFT_BREAKUP = {
    A: ["06:00 - 07:00", "07:00 - 08:00", "08:00 - 09:00", "09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "13:00 - 14:30"],
    B: ["14:30 - 15:30", "15:30 - 16:30", "16:30 - 17:30", "17:30 - 18:30", "18:30 - 19:30", "19:30 - 20:30", "20:30 - 21:30", "21:30 - 23:00"],
    C: ["23:00 - 00:00", "00:00 - 01:00", "01:00 - 02:00", "02:00 - 03:00", "03:00 - 04:00", "04:00 - 05:00", "05:00 - 06:00", ""],
};

export const GLOBAL_SHIFT_MACHINE_ID = "__GLOBAL__";

export const DEFAULT_MACHINE_SETTINGS = {
    targetJph: 1350,
    targetJphA: 1350,
    targetJphB: 1350,
    targetJphC: 1350,
    workingHoursA: SHIFT_DEFINITIONS.find((s) => s.id === "A")?.defaultWorkingHours || 7.67,
    workingHoursB: SHIFT_DEFINITIONS.find((s) => s.id === "B")?.defaultWorkingHours || 7.67,
    workingHoursC: SHIFT_DEFINITIONS.find((s) => s.id === "C")?.defaultWorkingHours || 6.5,
};

function parseBreakupJson(raw) {
    if (!raw) return DEFAULT_SHIFT_BREAKUP;
    try {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        return {
            A: Array.isArray(parsed?.A) && parsed.A.length === 8 ? parsed.A : DEFAULT_SHIFT_BREAKUP.A,
            B: Array.isArray(parsed?.B) && parsed.B.length === 8 ? parsed.B : DEFAULT_SHIFT_BREAKUP.B,
            C: Array.isArray(parsed?.C) && parsed.C.length === 8 ? parsed.C : DEFAULT_SHIFT_BREAKUP.C,
        };
    } catch {
        return DEFAULT_SHIFT_BREAKUP;
    }
}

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
                        targetJphA FLOAT NOT NULL DEFAULT 1350,
                        targetJphB FLOAT NOT NULL DEFAULT 1350,
                        targetJphC FLOAT NOT NULL DEFAULT 1350,
                        workingHoursA FLOAT NOT NULL DEFAULT 7.67,
                        workingHoursB FLOAT NOT NULL DEFAULT 7.67,
                        workingHoursC FLOAT NOT NULL DEFAULT 6.5,
                        shiftBreakupJson NVARCHAR(MAX) NULL,
                        updatedAt DATETIME DEFAULT GETDATE(),
                        CONSTRAINT UQ_mmi_machine_settings UNIQUE (machineId, effectiveFrom)
                    )
                `);
                await migrationHelper.ensureIndexExists(
                    "mmi_machine_settings",
                    "IX_mmi_machine_settings_lookup",
                    "CREATE INDEX IX_mmi_machine_settings_lookup ON mmi_machine_settings(machineId, effectiveFrom DESC)"
                );
            } else {
                await executeQuery(`
                    IF COL_LENGTH('mmi_machine_settings', 'shiftBreakupJson') IS NULL
                        ALTER TABLE mmi_machine_settings ADD shiftBreakupJson NVARCHAR(MAX) NULL;
                    IF COL_LENGTH('mmi_machine_settings', 'targetJphA') IS NULL
                        ALTER TABLE mmi_machine_settings ADD targetJphA FLOAT NULL;
                    IF COL_LENGTH('mmi_machine_settings', 'targetJphB') IS NULL
                        ALTER TABLE mmi_machine_settings ADD targetJphB FLOAT NULL;
                    IF COL_LENGTH('mmi_machine_settings', 'targetJphC') IS NULL
                        ALTER TABLE mmi_machine_settings ADD targetJphC FLOAT NULL;
                `);
            }
            logger.info("mmi_machine_settings table verified/created in MSSQL.");
        } catch (err) {
            logger.error("Failed to initialize mmi_machine_settings:", err.message);
        }
    }

    static async getEffectiveGlobalShiftConfig(prodDate) {
        const [rows] = await executeQuery(
            `SELECT TOP 1
                CONVERT(VARCHAR(10), effectiveFrom, 23) AS effectiveFrom,
                workingHoursA,
                workingHoursB,
                workingHoursC,
                shiftBreakupJson
             FROM mmi_machine_settings
             WHERE machineId = ? AND effectiveFrom <= CAST(? AS DATE)
             ORDER BY effectiveFrom DESC`,
            [GLOBAL_SHIFT_MACHINE_ID, prodDate]
        );
        const row = rows?.[0];
        return {
            effectiveFrom: row?.effectiveFrom || null,
            workingHoursA: Number(row?.workingHoursA) > 0 ? Number(row.workingHoursA) : DEFAULT_MACHINE_SETTINGS.workingHoursA,
            workingHoursB: Number(row?.workingHoursB) > 0 ? Number(row.workingHoursB) : DEFAULT_MACHINE_SETTINGS.workingHoursB,
            workingHoursC: Number(row?.workingHoursC) > 0 ? Number(row.workingHoursC) : DEFAULT_MACHINE_SETTINGS.workingHoursC,
            shiftBreakup: parseBreakupJson(row?.shiftBreakupJson),
        };
    }

    static async upsertGlobalShiftConfig({ effectiveFrom, workingHoursA, workingHoursB, workingHoursC, shiftBreakup }) {
        const safeA = Number(workingHoursA) > 0 ? Number(workingHoursA) : DEFAULT_MACHINE_SETTINGS.workingHoursA;
        const safeB = Number(workingHoursB) > 0 ? Number(workingHoursB) : DEFAULT_MACHINE_SETTINGS.workingHoursB;
        const safeC = Number(workingHoursC) > 0 ? Number(workingHoursC) : DEFAULT_MACHINE_SETTINGS.workingHoursC;
        const jsonStr = JSON.stringify(parseBreakupJson(shiftBreakup));

        await executeQuery(
            `MERGE mmi_machine_settings AS target
             USING (SELECT ? AS machineId, CAST(? AS DATE) AS effectiveFrom) AS src
             ON target.machineId = src.machineId AND target.effectiveFrom = src.effectiveFrom
             WHEN MATCHED THEN
                 UPDATE SET
                     workingHoursA = ?,
                     workingHoursB = ?,
                     workingHoursC = ?,
                     shiftBreakupJson = ?,
                     updatedAt = GETDATE()
             WHEN NOT MATCHED THEN
                 INSERT (machineId, effectiveFrom, targetJph, workingHoursA, workingHoursB, workingHoursC, shiftBreakupJson, updatedAt)
                 VALUES (src.machineId, src.effectiveFrom, ?, ?, ?, ?, ?, GETDATE());`,
            [
                GLOBAL_SHIFT_MACHINE_ID, effectiveFrom,
                safeA, safeB, safeC, jsonStr,
                DEFAULT_MACHINE_SETTINGS.targetJph, safeA, safeB, safeC, jsonStr,
            ]
        );

        await executeQuery(
            `UPDATE mmi_machine_shift_logs
             SET
                 workingHours = CASE shiftId
                     WHEN 'A' THEN ?
                     WHEN 'B' THEN ?
                     WHEN 'C' THEN ?
                     ELSE workingHours
                 END,
                 updatedAt = GETDATE()
             WHERE prodDate = CAST(? AS DATE)`,
            [safeA, safeB, safeC, effectiveFrom]
        );

        return this.getEffectiveGlobalShiftConfig(effectiveFrom);
    }

    static async getEffectiveForMachine(rawMachineId, prodDate) {
        const machineId = normalizeMachineId(rawMachineId);
        const [[rows], globalCfg] = await Promise.all([
            executeQuery(
                `SELECT TOP 1
                    machineId,
                    CONVERT(VARCHAR(10), effectiveFrom, 23) AS effectiveFrom,
                    targetJph,
                    targetJphA,
                    targetJphB,
                    targetJphC,
                    workingHoursA,
                    workingHoursB,
                    workingHoursC,
                    updatedAt
                 FROM mmi_machine_settings
                 WHERE machineId = ? AND effectiveFrom <= CAST(? AS DATE)
                 ORDER BY effectiveFrom DESC`,
                [machineId, prodDate]
            ),
            this.getEffectiveGlobalShiftConfig(prodDate),
        ]);
        const parseJph = (val, fallback) => {
            if (val === null || val === undefined || val === "") return fallback;
            const n = Number(val);
            return Number.isFinite(n) && n >= 0 ? n : fallback;
        };
        const row = rows?.[0];
        const baseJph = parseJph(row?.targetJph, DEFAULT_MACHINE_SETTINGS.targetJph);
        return {
            machineId,
            effectiveFrom: row?.effectiveFrom || globalCfg.effectiveFrom || null,
            targetJph: baseJph,
            targetJphA: parseJph(row?.targetJphA, baseJph),
            targetJphB: parseJph(row?.targetJphB, baseJph),
            targetJphC: parseJph(row?.targetJphC, baseJph),
            workingHoursA: globalCfg.workingHoursA,
            workingHoursB: globalCfg.workingHoursB,
            workingHoursC: globalCfg.workingHoursC,
            updatedAt: row?.updatedAt || null,
        };
    }

    static async getAllEffectiveByDate(prodDate) {
        const [rows] = await executeQuery(
            `;WITH Ranked AS (
                SELECT
                    machineId,
                    CONVERT(VARCHAR(10), effectiveFrom, 23) AS effectiveFrom,
                    targetJph,
                    targetJphA,
                    targetJphB,
                    targetJphC,
                    workingHoursA,
                    workingHoursB,
                    workingHoursC,
                    updatedAt,
                    ROW_NUMBER() OVER (PARTITION BY machineId ORDER BY effectiveFrom DESC) AS rn
                FROM mmi_machine_settings
                WHERE effectiveFrom <= CAST(? AS DATE)
            )
            SELECT machineId, effectiveFrom, targetJph, targetJphA, targetJphB, targetJphC, workingHoursA, workingHoursB, workingHoursC, updatedAt
            FROM Ranked
            WHERE rn = 1`,
            [prodDate]
        );

        const globalRow = rows?.find((r) => r.machineId === GLOBAL_SHIFT_MACHINE_ID);
        const globalWhA = Number(globalRow?.workingHoursA) > 0 ? Number(globalRow.workingHoursA) : DEFAULT_MACHINE_SETTINGS.workingHoursA;
        const globalWhB = Number(globalRow?.workingHoursB) > 0 ? Number(globalRow.workingHoursB) : DEFAULT_MACHINE_SETTINGS.workingHoursB;
        const globalWhC = Number(globalRow?.workingHoursC) > 0 ? Number(globalRow.workingHoursC) : DEFAULT_MACHINE_SETTINGS.workingHoursC;

        const parseJph = (val, fallback) => {
            if (val === null || val === undefined || val === "") return fallback;
            const n = Number(val);
            return Number.isFinite(n) && n >= 0 ? n : fallback;
        };
        const map = new Map();
        for (const row of rows || []) {
            if (row.machineId === GLOBAL_SHIFT_MACHINE_ID) continue;
            const machineId = normalizeMachineId(row.machineId);
            const baseJph = parseJph(row.targetJph, DEFAULT_MACHINE_SETTINGS.targetJph);
            map.set(machineId, {
                machineId,
                effectiveFrom: row.effectiveFrom || null,
                targetJph: baseJph,
                targetJphA: parseJph(row.targetJphA, baseJph),
                targetJphB: parseJph(row.targetJphB, baseJph),
                targetJphC: parseJph(row.targetJphC, baseJph),
                workingHoursA: globalWhA,
                workingHoursB: globalWhB,
                workingHoursC: globalWhC,
                updatedAt: row.updatedAt || null,
            });
        }
        return map;
    }

    static async upsertSetting({
        machineId: rawMachineId,
        effectiveFrom,
        targetJph,
        targetJphA,
        targetJphB,
        targetJphC,
        workingHoursA,
        workingHoursB,
        workingHoursC,
    }) {
        const machineId = normalizeMachineId(rawMachineId);
        const parseJph = (val, fallback) => {
            if (val === null || val === undefined || val === "") return fallback;
            const n = Number(val);
            return Number.isFinite(n) && n >= 0 ? n : fallback;
        };
        const fallbackJph = parseJph(targetJph, DEFAULT_MACHINE_SETTINGS.targetJph);
        const safeJphA = parseJph(targetJphA, fallbackJph);
        const safeJphB = parseJph(targetJphB, fallbackJph);
        const safeJphC = parseJph(targetJphC, fallbackJph);
        const safeJph = parseJph(targetJph, safeJphA);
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
                     targetJphA = ?,
                     targetJphB = ?,
                     targetJphC = ?,
                     workingHoursA = ?,
                     workingHoursB = ?,
                     workingHoursC = ?,
                     updatedAt = GETDATE()
             WHEN NOT MATCHED THEN
                 INSERT (machineId, effectiveFrom, targetJph, targetJphA, targetJphB, targetJphC, workingHoursA, workingHoursB, workingHoursC, updatedAt)
                 VALUES (src.machineId, src.effectiveFrom, ?, ?, ?, ?, ?, ?, ?, GETDATE());`,
            [
                machineId, effectiveFrom,
                safeJph, safeJphA, safeJphB, safeJphC, safeA, safeB, safeC,
                safeJph, safeJphA, safeJphB, safeJphC, safeA, safeB, safeC,
            ]
        );

        // Keep any existing shift log rows for this effectiveFrom date synced across all 3 shifts
        await executeQuery(
            `UPDATE mmi_machine_shift_logs
             SET
                 targetJph = CASE shiftId
                     WHEN 'A' THEN ?
                     WHEN 'B' THEN ?
                     WHEN 'C' THEN ?
                     ELSE targetJph
                 END,
                 workingHours = CASE shiftId
                     WHEN 'A' THEN ?
                     WHEN 'B' THEN ?
                     WHEN 'C' THEN ?
                     ELSE workingHours
                 END,
                 updatedAt = GETDATE()
             WHERE machineId = ? AND prodDate = CAST(? AS DATE)`,
            [safeJphA, safeJphB, safeJphC, safeA, safeB, safeC, machineId, effectiveFrom]
        );

        return this.getEffectiveForMachine(machineId, effectiveFrom);
    }
}

export default MachineSettings;
