import { executeQuery } from "./mssqlHelper.js";
import migrationHelper from "./migrationHelper.js";
import logger from "../logger/winston.logger.js";
import { listUnits, getDefaultUnit, normalizeUnitKey, invalidateDepartmentUnits } from "../utils/unitRegistry.js";

/**
 * Adds `unitId` to the tables that own unit data and backfills it. Idempotent: every step checks
 * before it changes anything, and the backfills only touch rows whose unitId is still NULL, so it
 * runs on every boot and quietly picks up rows written by code paths that don't set unitId yet.
 *
 * Only a few tables store unitId (see UNIT_ISOLATION_PLAN.md section 3.2). Everything else finds
 * its unit through departmentId or userId.
 */

// SQL expression that normalises a text column the same way normalizeUnitKey does for the
// characters that occur in practice ('UNIT_1', 'UNIT 1', 'Unit-1' -> 'UNIT1').
const normalizedSql = (column) =>
    `UPPER(REPLACE(REPLACE(REPLACE(LTRIM(RTRIM(${column})), '_', ''), ' ', ''), '-', ''))`;

const columnExists = async (table, column) => {
    const [rows] = await executeQuery(`SELECT COL_LENGTH(?, ?) AS len`, [table, column]);
    return rows[0]?.len !== null && rows[0]?.len !== undefined;
};

const ensureForeignKey = async (table, fkName) => {
    const [rows] = await executeQuery(`SELECT 1 AS x FROM sys.foreign_keys WHERE name = ?`, [fkName]);
    if (rows.length > 0) return;
    await executeQuery(`ALTER TABLE ${table} WITH CHECK ADD CONSTRAINT ${fkName} FOREIGN KEY (unitId) REFERENCES units(id)`);
    logger.info(`Unit migration: added ${fkName}`);
};

const ensureUnitColumn = async (table, { index = true } = {}) => {
    if (!await migrationHelper.tableExists(table)) return false;
    await migrationHelper.ensureColumnExists(table, "unitId", "INT NULL");
    if (index) {
        await migrationHelper.ensureIndexExists(table, `IX_${table}_unitId`,
            `CREATE INDEX IX_${table}_unitId ON ${table}(unitId)`, { longRunning: true });
    }
    return true;
};

/**
 * Builds a CASE expression mapping every known spelling of every unit to its id, so a whole
 * table is backfilled in one UPDATE instead of one per unit or per row.
 */
const buildKeyCase = (units, column) => {
    const params = [];
    const whens = [];
    for (const unit of units) {
        const keys = new Set([unit.code, unit.legacyUserUnit, unit.name, unit.shortName].map(normalizeUnitKey).filter(Boolean));
        for (const key of keys) {
            whens.push("WHEN ? THEN ?");
            params.push(key, unit.id);
        }
    }
    if (whens.length === 0) return null;
    return { sql: `CASE ${normalizedSql(column)} ${whens.join(" ")} END`, params };
};

/** Backfills unitId from a text column; returns how many rows matched no unit. */
const backfillFromText = async (table, textColumn, units) => {
    const kase = buildKeyCase(units, textColumn);
    if (!kase) return 0;
    const [, meta] = await executeQuery(
        `UPDATE ${table} SET unitId = ${kase.sql} WHERE unitId IS NULL AND ${textColumn} IS NOT NULL`,
        kase.params,
        { longRunning: true }
    );
    const [rows] = await executeQuery(`SELECT COUNT(*) AS n FROM ${table} WHERE unitId IS NULL`);
    const unmatched = Number(rows[0]?.n || 0);
    if (meta?.affectedRows) logger.info(`Unit migration: ${table} - linked ${meta.affectedRows} row(s) to a unit`);
    return unmatched;
};

const backfillToDefault = async (table, defaultUnitId) => {
    const [, meta] = await executeQuery(
        `UPDATE ${table} SET unitId = ? WHERE unitId IS NULL`, [defaultUnitId], { longRunning: true }
    );
    if (meta?.affectedRows) logger.info(`Unit migration: ${table} - ${meta.affectedRows} row(s) set to the default unit`);
    return meta?.affectedRows || 0;
};

/**
 * Step 1, awaited at boot right after User.init(): users.unitId. Must finish before the server
 * accepts requests, because verifyJWT reads it.
 */
export const ensureUserUnits = async () => {
    const units = await listUnits();
    const defaultUnit = await getDefaultUnit();
    if (!defaultUnit) {
        logger.error("Unit migration: no default unit - users.unitId backfill skipped");
        return;
    }

    await migrationHelper.ensureColumnExists("users", "unitId", "INT NULL");

    const unmatched = await backfillFromText("users", "unit", units);
    if (unmatched > 0) {
        const [samples] = await executeQuery(
            `SELECT TOP 10 unit, COUNT(*) AS n FROM users WHERE unitId IS NULL GROUP BY unit ORDER BY COUNT(*) DESC`
        );
        logger.warn(`Unit migration: ${unmatched} user(s) had an unknown unit value and were put in "${defaultUnit.name}": ${JSON.stringify(samples)}`);
        await backfillToDefault("users", defaultUnit.id);
    }

    await migrationHelper.ensureIndexExists("users", "IX_users_unitId",
        "CREATE INDEX IX_users_unitId ON users(unitId, isDeleted) INCLUDE (departmentId, role, status)",
        { longRunning: true });
    await ensureForeignKey("users", "FK_users_unit");

    // The departments column too, before requests arrive: creating a department writes unitId.
    // Its backfill runs later in ensureUnitLinks.
    if (await migrationHelper.tableExists("departments")) {
        await migrationHelper.ensureColumnExists("departments", "unitId", "INT NULL");
    }
};

// CMS tables that already carry a plant name in a `unit` text column.
const CMS_TEXT_UNIT_TABLES = [
    "lpa_records",
    "cost_saving_plans",
    "cost_saving_carry_forward",
    "cost_saving_summary_remarks",
    "suggestion_checksheets",
    "process_audit_documents",
    "process_audit_revisions",
    "process_audit_old_archives",
    "process_audit_check_sheets",
    "process_audit_auditor_plan_entries",
    "process_audit_nc_sheets",
    "process_audit_nc_rows",
];

// Catalogues where NULL means "shared with every unit" (created by SuperAdmin). No backfill.
const SHARED_CATALOGUE_TABLES = ["courses", "quizzes", "evaluation_tests", "certificate_templates"];

/**
 * Step 2, at the end of the background init chain once every table exists: departments,
 * contractors, CMS tables, shared catalogues and requisition plants.
 */
export const ensureUnitLinks = async () => {
    const units = await listUnits();
    const defaultUnit = await getDefaultUnit();
    if (!defaultUnit) {
        logger.error("Unit migration: no default unit - unit links skipped");
        return;
    }
    const report = [];

    // Departments: every existing department starts in the default unit; the SuperAdmin moves the
    // ones that belong elsewhere from the Units page. No guessing from user assignments.
    if (await ensureUnitColumn("departments")) {
        const moved = await backfillToDefault("departments", defaultUnit.id);
        if (moved) report.push(`departments: ${moved} set to ${defaultUnit.name}`);
        await ensureForeignKey("departments", "FK_departments_unit");
        invalidateDepartmentUnits();
    }

    // Contractors: the unit most of their workers are in, else the default unit.
    if (await ensureUnitColumn("contractors")) {
        if (await columnExists("users", "contractorId")) {
            await executeQuery(`
                UPDATE c SET c.unitId = x.unitId
                FROM contractors c
                CROSS APPLY (
                    SELECT TOP 1 u.unitId
                    FROM users u
                    WHERE u.contractorId = c.id AND u.unitId IS NOT NULL
                    GROUP BY u.unitId
                    ORDER BY COUNT(*) DESC
                ) x
                WHERE c.unitId IS NULL
            `);
        }
        await backfillToDefault("contractors", defaultUnit.id);
        await ensureForeignKey("contractors", "FK_contractors_unit");
    }

    for (const table of SHARED_CATALOGUE_TABLES) {
        if (await ensureUnitColumn(table)) await ensureForeignKey(table, `FK_${table}_unit`);
    }

    for (const table of CMS_TEXT_UNIT_TABLES) {
        if (!await ensureUnitColumn(table)) continue;
        if (!await columnExists(table, "unit")) continue;
        const unmatched = await backfillFromText(table, "unit", units);
        if (unmatched > 0) {
            // Left NULL on purpose: a plant name we don't know must be mapped by a person.
            const [samples] = await executeQuery(
                `SELECT TOP 5 unit, COUNT(*) AS n FROM ${table} WHERE unitId IS NULL GROUP BY unit`
            );
            report.push(`${table}: ${unmatched} row(s) with an unknown unit ${JSON.stringify(samples)}`);
        }
    }

    // QA-Lab requisition keeps its own plants table; link each plant to its unit by code/name.
    if (await ensureUnitColumn("plants", { index: false })) {
        const kase = buildKeyCase(units, "code");
        const kaseName = buildKeyCase(units, "name");
        if (kase && kaseName) {
            await executeQuery(
                `UPDATE plants SET unitId = COALESCE(${kase.sql}, ${kaseName.sql}) WHERE unitId IS NULL`,
                [...kase.params, ...kaseName.params]
            );
        }
    }

    if (report.length > 0) logger.warn(`Unit migration report:\n  - ${report.join("\n  - ")}`);
    logger.info("Unit migration: unit links ready");
};
