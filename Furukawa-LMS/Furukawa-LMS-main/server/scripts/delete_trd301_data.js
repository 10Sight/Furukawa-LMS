/**
 * Delete all backend MSSQL data for TRD_301 machines (C&C 05 through C&C 10).
 * Usage (from server/):
 *   node scripts/delete_trd301_data.js
 */
import "dotenv/config";
import { poolPromise } from "../db/connectDB.js";
import { executeQuery } from "../db/mssqlHelper.js";

const TRD301_NUMS = [5, 6, 7, 8, 9, 10];

// Build all possible machineId variants stored in DB (e.g. "C&C-05", "C&C 05", "C&C_05", "C&C05", "C&C-5", "C&C 5")
const MACHINE_IDS = Array.from(
    new Set(
        TRD301_NUMS.flatMap((n) => {
            const pad = String(n).padStart(2, "0");
            const raw = String(n);
            return [
                `C&C-${pad}`,
                `C&C ${pad}`,
                `C&C_${pad}`,
                `C&C${pad}`,
                `C&C-${raw}`,
                `C&C ${raw}`,
            ];
        })
    )
);

const TABLES = [
    "mmi_machine_shift_logs",
    "mmi_machine_hourly_logs",
    "mmi_machine_settings",
];

async function run() {
    const placeholders = MACHINE_IDS.map(() => "?").join(", ");
    console.log("Deleting TRD_301 (C&C 05 - C&C 10) data for machineIds:", MACHINE_IDS.join(", "));

    for (const table of TABLES) {
        const [existsRows] = await executeQuery(
            `SELECT OBJECT_ID(?, 'U') AS objId`,
            [table]
        );
        if (!existsRows?.[0]?.objId) {
            console.log(`[SKIP] Table ${table} does not exist.`);
            continue;
        }

        const [, meta] = await executeQuery(
            `DELETE FROM ${table} WHERE machineId IN (${placeholders})`,
            MACHINE_IDS
        );
        console.log(`[DELETED] ${table}: ${meta?.affectedRows ?? 0} row(s) removed.`);
    }

    const pool = await poolPromise;
    await pool.close();
    console.log("Done. Restart the backend server if running so in-memory cache is cleared.");
    process.exit(0);
}

run().catch((err) => {
    console.error("Failed to delete TRD_301 backend data:", err);
    process.exit(1);
});
