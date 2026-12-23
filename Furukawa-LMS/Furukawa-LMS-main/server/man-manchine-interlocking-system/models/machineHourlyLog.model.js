import { executeQuery } from "../../db/mssqlHelper.js";
import migrationHelper from "../../db/migrationHelper.js";
import logger from "../../logger/winston.logger.js";
import { normalizeMachineId } from "../utils/shiftWindow.util.js";

const VALID_HOUR_COLS = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8"]);

class MachineHourlyLog {
    static async init() {
        try {
            if (!(await migrationHelper.tableExists("mmi_machine_hourly_logs"))) {
                await executeQuery(`
                    CREATE TABLE mmi_machine_hourly_logs (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        machineId NVARCHAR(50) NOT NULL,
                        prodDate DATE NOT NULL,
                        shiftId NVARCHAR(10) NOT NULL,
                        h1 INT NOT NULL DEFAULT 0,
                        h2 INT NOT NULL DEFAULT 0,
                        h3 INT NOT NULL DEFAULT 0,
                        h4 INT NOT NULL DEFAULT 0,
                        h5 INT NOT NULL DEFAULT 0,
                        h6 INT NOT NULL DEFAULT 0,
                        h7 INT NOT NULL DEFAULT 0,
                        h8 INT NOT NULL DEFAULT 0,
                        updatedAt DATETIME DEFAULT GETDATE(),
                        CONSTRAINT UQ_mmi_machine_hourly UNIQUE (machineId, prodDate, shiftId)
                    )
                `);
                await migrationHelper.ensureIndexExists(
                    "mmi_machine_hourly_logs",
                    "IX_mmi_machine_hourly_lookup",
                    "CREATE INDEX IX_mmi_machine_hourly_lookup ON mmi_machine_hourly_logs(machineId, prodDate, shiftId)"
                );
            }
            logger.info("mmi_machine_hourly_logs table verified/created in MSSQL.");
        } catch (err) {
            logger.error("Failed to initialize mmi_machine_hourly_logs:", err.message);
        }
    }

    static async accumulateHourDelta({
        machineId: rawMachineId,
        prodDate,
        shiftId,
        hourKey,
        deltaProduction = 0,
    }) {
        const delta = Number.parseInt(deltaProduction, 10) || 0;
        if (delta <= 0 || !VALID_HOUR_COLS.has(hourKey)) return;

        const machineId = normalizeMachineId(rawMachineId);
        const sid = String(shiftId || "A").toUpperCase();
        const query = `
            MERGE mmi_machine_hourly_logs AS target
            USING (SELECT ? AS machineId, CAST(? AS DATE) AS prodDate, ? AS shiftId) AS src
            ON target.machineId = src.machineId
               AND target.prodDate = src.prodDate
               AND target.shiftId = src.shiftId
            WHEN MATCHED THEN
                UPDATE SET
                    ${hourKey} = target.${hourKey} + ?,
                    updatedAt = GETDATE()
            WHEN NOT MATCHED THEN
                INSERT (machineId, prodDate, shiftId, ${hourKey}, updatedAt)
                VALUES (src.machineId, src.prodDate, src.shiftId, ?, GETDATE());
        `;
        await executeQuery(query, [machineId, prodDate, sid, delta, delta]);
    }

    static async getHourlyByShift(rawMachineId, prodDate, shiftId) {
        const machineId = normalizeMachineId(rawMachineId);
        const sid = String(shiftId || "A").toUpperCase();
        const [rows] = await executeQuery(
            `SELECT h1, h2, h3, h4, h5, h6, h7, h8
             FROM mmi_machine_hourly_logs
             WHERE machineId = ? AND prodDate = CAST(? AS DATE) AND shiftId = ?`,
            [machineId, prodDate, sid]
        );
        const row = rows?.[0];
        return {
            h1: Number(row?.h1 || 0),
            h2: Number(row?.h2 || 0),
            h3: Number(row?.h3 || 0),
            h4: Number(row?.h4 || 0),
            h5: Number(row?.h5 || 0),
            h6: Number(row?.h6 || 0),
            h7: Number(row?.h7 || 0),
            h8: Number(row?.h8 || 0),
        };
    }

    static async getAllHourlyByDate(prodDate) {
        const [rows] = await executeQuery(
            `SELECT machineId, shiftId, h1, h2, h3, h4, h5, h6, h7, h8
             FROM mmi_machine_hourly_logs
             WHERE prodDate = CAST(? AS DATE)`,
            [prodDate]
        );
        return (rows || []).map((r) => ({
            machineId: normalizeMachineId(r.machineId),
            shiftId: String(r.shiftId || "").toUpperCase(),
            h1: Number(r.h1 || 0),
            h2: Number(r.h2 || 0),
            h3: Number(r.h3 || 0),
            h4: Number(r.h4 || 0),
            h5: Number(r.h5 || 0),
            h6: Number(r.h6 || 0),
            h7: Number(r.h7 || 0),
            h8: Number(r.h8 || 0),
        }));
    }
}

export default MachineHourlyLog;
