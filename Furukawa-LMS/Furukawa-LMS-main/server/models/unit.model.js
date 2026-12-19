import { executeQuery } from "../db/mssqlHelper.js";
import migrationHelper from "../db/migrationHelper.js";
import logger from "../logger/winston.logger.js";
import { invalidateUnitRegistry, loadUnits } from "../utils/unitRegistry.js";

/**
 * Plants / units. The root of the organisation tree: a unit owns departments, and through them
 * sections, lines, machines and every operational record. Managed only by SUPERADMIN.
 *
 * `code`, `name` and `legacyUserUnit` let one row match the three naming systems already in the
 * data: users.unit ('UNIT_1'), the CMS modules' plant names ('Bawal') and requisition plant
 * codes ('BAWAL').
 */

// UNIT_1 is Bawal: every existing user is UNIT_1 and every CMS record is 'Bawal'.
// Gujrat is already offered by the PDCA / cost-saving / process-audit unit dropdowns.
const SEED_UNITS = [
    { code: "BAWAL", name: "Bawal", shortName: "BWL", legacyUserUnit: "UNIT_1", isDefault: 1 },
    { code: "GUJRAT", name: "Gujrat", shortName: "GJ", legacyUserUnit: null, isDefault: 0 },
];

export const UNIT_CODE_PATTERN = /^[A-Z0-9_]{2,50}$/;

const EDITABLE_FIELDS = ["name", "shortName", "legacyUserUnit", "location", "description"];

const clean = (value, max) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const text = String(value).trim();
    return text === "" ? null : text.slice(0, max);
};

const FIELD_LIMITS = { name: 150, shortName: 20, legacyUserUnit: 50, location: 255, description: 500 };

class Unit {
    static async init() {
        try {
            if (!await migrationHelper.tableExists("units")) {
                await executeQuery(`
                    CREATE TABLE units (
                        id INT IDENTITY(1,1) PRIMARY KEY,
                        code NVARCHAR(50) NOT NULL,
                        name NVARCHAR(150) NOT NULL,
                        shortName NVARCHAR(20) NULL,
                        legacyUserUnit NVARCHAR(50) NULL,
                        location NVARCHAR(255) NULL,
                        description NVARCHAR(500) NULL,
                        isActive BIT NOT NULL DEFAULT 1,
                        isDeleted BIT NOT NULL DEFAULT 0,
                        isDefault BIT NOT NULL DEFAULT 0,
                        createdBy INT NULL,
                        updatedBy INT NULL,
                        createdAt DATETIME2 NOT NULL DEFAULT GETDATE(),
                        updatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT UQ_units_code UNIQUE (code)
                    )
                `);
                logger.info("Created units table");
            }
            await migrationHelper.ensureIndexExists("units", "UQ_units_name_active",
                "CREATE UNIQUE INDEX UQ_units_name_active ON units(name) WHERE isDeleted = 0");
            await migrationHelper.ensureIndexExists("units", "UQ_units_legacy",
                "CREATE UNIQUE INDEX UQ_units_legacy ON units(legacyUserUnit) WHERE legacyUserUnit IS NOT NULL AND isDeleted = 0");
            // At most one default unit.
            await migrationHelper.ensureIndexExists("units", "UQ_units_default",
                "CREATE UNIQUE INDEX UQ_units_default ON units(isDefault) WHERE isDefault = 1");

            const [[{ n }]] = await executeQuery("SELECT COUNT(*) AS n FROM units");
            if (Number(n) === 0) {
                for (const u of SEED_UNITS) {
                    await executeQuery(
                        `INSERT INTO units (code, name, shortName, legacyUserUnit, isDefault) VALUES (?, ?, ?, ?, ?)`,
                        [u.code, u.name, u.shortName, u.legacyUserUnit, u.isDefault]
                    );
                }
                logger.info(`Seeded units: ${SEED_UNITS.map((u) => u.name).join(", ")}`);
            }

            invalidateUnitRegistry();
            await loadUnits();
        } catch (error) {
            logger.error("Failed to initialize units table", error);
            throw error;
        }
    }

    static async findById(id) {
        const [rows] = await executeQuery("SELECT * FROM units WHERE id = ?", [id]);
        return rows[0] || null;
    }

    static async findAll() {
        const [rows] = await executeQuery("SELECT * FROM units WHERE isDeleted = 0 ORDER BY name");
        return rows;
    }

    /** Departments, active users and admins per unit: three grouped index scans, run in parallel. */
    static async getStats() {
        const [[depts], [users], [legacyUnmatched]] = await Promise.all([
            executeQuery("SELECT unitId, COUNT(*) AS n FROM departments WHERE isDeleted = 0 GROUP BY unitId"),
            executeQuery(`
                SELECT unitId,
                       COUNT(*) AS users,
                       SUM(CASE WHEN role = 'ADMIN' OR isAdmin = 1 THEN 1 ELSE 0 END) AS admins
                FROM users
                WHERE isDeleted = 0 AND status NOT IN ('LEFT', 'SUSPENDED', 'BANNED') AND role <> 'SUPERADMIN'
                GROUP BY unitId
            `),
            executeQuery("SELECT COUNT(*) AS n FROM users WHERE unitId IS NULL AND isDeleted = 0"),
        ]);
        const stats = new Map();
        const row = (unitId) => {
            const key = unitId === null || unitId === undefined ? null : Number(unitId);
            if (!stats.has(key)) stats.set(key, { departments: 0, users: 0, admins: 0 });
            return stats.get(key);
        };
        for (const d of depts) row(d.unitId).departments = Number(d.n);
        for (const u of users) {
            const s = row(u.unitId);
            s.users = Number(u.users);
            s.admins = Number(u.admins || 0);
        }
        return { byUnit: stats, usersWithoutUnit: Number(legacyUnmatched[0]?.n || 0) };
    }

    static async create(data, actorId) {
        const code = String(data.code || "").trim().toUpperCase();
        const values = {
            name: clean(data.name, FIELD_LIMITS.name),
            shortName: clean(data.shortName, FIELD_LIMITS.shortName),
            legacyUserUnit: clean(data.legacyUserUnit, FIELD_LIMITS.legacyUserUnit),
            location: clean(data.location, FIELD_LIMITS.location),
            description: clean(data.description, FIELD_LIMITS.description),
        };
        const [rows] = await executeQuery(
            `INSERT INTO units (code, name, shortName, legacyUserUnit, location, description, isActive, createdBy, updatedBy)
             OUTPUT INSERTED.id
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [code, values.name, values.shortName, values.legacyUserUnit, values.location, values.description,
                data.isActive === false ? 0 : 1, actorId || null, actorId || null]
        );
        invalidateUnitRegistry();
        return Unit.findById(rows[0].id);
    }

    static async update(id, data, actorId) {
        const sets = [];
        const params = [];
        for (const field of EDITABLE_FIELDS) {
            const value = clean(data[field], FIELD_LIMITS[field]);
            if (value === undefined) continue;
            sets.push(`${field} = ?`);
            params.push(value);
        }
        if (sets.length === 0) return Unit.findById(id);
        sets.push("updatedBy = ?", "updatedAt = GETDATE()");
        params.push(actorId || null, id);
        await executeQuery(`UPDATE units SET ${sets.join(", ")} WHERE id = ? AND isDeleted = 0`, params);
        invalidateUnitRegistry();
        return Unit.findById(id);
    }

    static async setActive(id, isActive, actorId) {
        await executeQuery(
            "UPDATE units SET isActive = ?, updatedBy = ?, updatedAt = GETDATE() WHERE id = ? AND isDeleted = 0",
            [isActive ? 1 : 0, actorId || null, id]
        );
        invalidateUnitRegistry();
        return Unit.findById(id);
    }

    /** Soft delete. The code is suffixed so a new unit can reuse it later. */
    static async softDelete(id, actorId) {
        await executeQuery(
            `UPDATE units
             SET isDeleted = 1, isActive = 0, isDefault = 0,
                 code = LEFT(code + '__DEL' + CAST(id AS NVARCHAR(20)), 50),
                 updatedBy = ?, updatedAt = GETDATE()
             WHERE id = ? AND isDeleted = 0`,
            [actorId || null, id]
        );
        invalidateUnitRegistry();
    }
}

export default Unit;
