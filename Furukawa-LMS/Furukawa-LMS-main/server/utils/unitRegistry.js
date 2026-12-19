import { executeQuery } from "../db/mssqlHelper.js";
import logger from "../logger/winston.logger.js";

/**
 * In-memory registry of the `units` table and of which unit each department belongs to.
 *
 * Both datasets are tiny (a handful of units, tens to a few hundred departments) and read on
 * almost every request, so they live in RAM and every lookup is an O(1) Map access:
 *
 *   unitsById      Map<unitId, unit>
 *   unitsByKey     Map<normalizedKey, unit>   code / legacy users.unit value / CMS plant name
 *   deptToUnit     Map<departmentId, unitId>
 *   unitToDeptSet  Map<unitId, Set<departmentId>>
 *
 * Loading rules (shared by both datasets):
 *   - Single flight: concurrent callers share one in-flight load, so a burst of requests after a
 *     restart or an invalidation sends one query to SQL Server, not one per request.
 *   - Stale-while-revalidate: once the TTL passes, callers keep getting the previous snapshot while
 *     one background reload runs. Nobody waits on the database just because a timer expired.
 *   - Explicit invalidation (a unit or department was changed by this process) drops the snapshot,
 *     so the next caller waits for fresh data. Correctness beats speed right after a write.
 *   - A version counter stops a slow load that started before an invalidation from overwriting
 *     the newer state when it finally lands.
 */

const UNITS_TTL_MS = 5 * 60 * 1000;
const DEPTS_TTL_MS = 60 * 1000;

/** 'UNIT_1', 'unit 1', 'Unit-1' -> 'UNIT1'; 'Bawal' -> 'BAWAL'. */
export const normalizeUnitKey = (value) =>
    String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const createLoader = (name, ttlMs, loadFn) => {
    const state = { data: null, loadedAt: 0, inFlight: null, version: 0 };

    const load = () => {
        if (state.inFlight) return state.inFlight;
        const startedVersion = state.version;
        state.inFlight = (async () => {
            let data;
            try {
                data = await loadFn();
            } finally {
                state.inFlight = null;
            }
            if (startedVersion !== state.version) {
                // Invalidated while this load was running: its result may predate the write.
                return load();
            }
            state.data = data;
            state.loadedAt = Date.now();
            return data;
        })();
        return state.inFlight;
    };

    return {
        /** Returns the snapshot, loading it if there is none yet. */
        async get() {
            if (!state.data) return load();
            if (Date.now() - state.loadedAt > ttlMs) {
                load().catch((err) => logger.warn(`[unitRegistry] background ${name} refresh failed: ${err.message}`));
            }
            return state.data;
        },
        /** Current snapshot or null; never touches the database. */
        peek: () => state.data,
        invalidate() {
            state.version += 1;
            state.data = null;
            state.loadedAt = 0;
        },
    };
};

// ---------------------------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------------------------

const toUnit = (row) => Object.freeze({
    id: Number(row.id),
    code: row.code,
    name: row.name,
    shortName: row.shortName || null,
    legacyUserUnit: row.legacyUserUnit || null,
    location: row.location || null,
    description: row.description || null,
    isActive: !!row.isActive,
    isDeleted: !!row.isDeleted,
    isDefault: !!row.isDefault,
});

const unitsLoader = createLoader("units", UNITS_TTL_MS, async () => {
    const [rows] = await executeQuery(
        `SELECT id, code, name, shortName, legacyUserUnit, location, description, isActive, isDeleted, isDefault
         FROM units`
    );
    const byId = new Map();
    const byKey = new Map();
    let defaultUnit = null;
    // Deleted units stay resolvable by id (old rows still point at them) but never by name.
    for (const row of rows) {
        const unit = toUnit(row);
        byId.set(unit.id, unit);
        if (unit.isDefault && !unit.isDeleted) defaultUnit = unit;
    }
    // Key priority: code first, then legacy users.unit value, then display name/short name.
    for (const field of ["code", "legacyUserUnit", "name", "shortName"]) {
        for (const unit of byId.values()) {
            if (unit.isDeleted) continue;
            const key = normalizeUnitKey(unit[field]);
            if (key && !byKey.has(key)) byKey.set(key, unit);
        }
    }
    return { byId, byKey, defaultUnit };
});

export const loadUnits = () => unitsLoader.get();
export const invalidateUnits = () => unitsLoader.invalidate();

export const getUnitById = async (id) => {
    if (id === null || id === undefined || id === "") return null;
    const { byId } = await unitsLoader.get();
    return byId.get(Number(id)) || null;
};

/** Synchronous lookup against the last loaded snapshot (null if not loaded yet). */
export const peekUnitById = (id) => {
    const snap = unitsLoader.peek();
    if (!snap || id === null || id === undefined) return null;
    return snap.byId.get(Number(id)) || null;
};

/** Resolves a legacy text value ('UNIT_1', 'Bawal', 'BAWAL') to a unit, or null. */
export const findUnitByKey = async (value) => {
    const key = normalizeUnitKey(value);
    if (!key) return null;
    const { byKey } = await unitsLoader.get();
    return byKey.get(key) || null;
};

export const getDefaultUnit = async () => (await unitsLoader.get()).defaultUnit;

export const listUnits = async ({ includeInactive = true } = {}) => {
    const { byId } = await unitsLoader.get();
    return [...byId.values()]
        .filter((u) => !u.isDeleted && (includeInactive || u.isActive))
        .sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * The unit a user record should get, from an explicit unitId or the legacy `unit` text
 * ('UNIT_1', 'Bawal'). Falls back to the default unit. Never touches the database once loaded.
 */
export const resolveUserUnit = async ({ unitId, unit } = {}) => {
    try {
        const byId = unitId !== undefined && unitId !== null && unitId !== "" ? await getUnitById(unitId) : null;
        if (byId && !byId.isDeleted) return byId;
        const byText = unit ? await findUnitByKey(unit) : null;
        return byText || (await getDefaultUnit());
    } catch (err) {
        // Units not available (table missing / DB hiccup): save the user without a unit rather
        // than fail the write; the boot-time backfill links them later.
        logger.warn(`[unitRegistry] could not resolve a unit: ${err.message}`);
        return null;
    }
};

/** The text written to the legacy users.unit column for a unit. */
export const legacyUnitText = (unit) => (unit ? (unit.legacyUserUnit || unit.code) : null);

/** Small public description of a unit for API responses. */
export const describeUnit = (unitOrId) => {
    const unit = typeof unitOrId === "object" ? unitOrId : peekUnitById(unitOrId);
    if (!unit) return { unitId: null, unitCode: null, unitName: null, unitShortName: null };
    return { unitId: unit.id, unitCode: unit.code, unitName: unit.name, unitShortName: unit.shortName };
};

// ---------------------------------------------------------------------------------------------
// Departments -> unit
// ---------------------------------------------------------------------------------------------

const deptsLoader = createLoader("departments", DEPTS_TTL_MS, async () => {
    // Deleted departments are included on purpose: their old records still need an owner.
    const [rows] = await executeQuery("SELECT id, unitId FROM departments");
    const deptToUnit = new Map();
    const unitToDeptSet = new Map();
    for (const row of rows) {
        const deptId = Number(row.id);
        const unitId = row.unitId === null || row.unitId === undefined ? null : Number(row.unitId);
        deptToUnit.set(deptId, unitId);
        if (unitId === null) continue;
        let set = unitToDeptSet.get(unitId);
        if (!set) unitToDeptSet.set(unitId, (set = new Set()));
        set.add(deptId);
    }
    return { deptToUnit, unitToDeptSet };
});

export const invalidateDepartmentUnits = () => deptsLoader.invalidate();

/** unitId of a department; undefined when the department doesn't exist, null when unassigned. */
export const getDepartmentUnitId = async (departmentId) => {
    const id = Number(departmentId);
    if (!Number.isFinite(id)) return undefined;
    const { deptToUnit } = await deptsLoader.get();
    return deptToUnit.get(id);
};

/** Set of department ids in a unit (empty set when none). Do not mutate. */
export const getUnitDepartmentSet = async (unitId) => {
    const { unitToDeptSet } = await deptsLoader.get();
    return unitToDeptSet.get(Number(unitId)) || new Set();
};

export const getUnitDepartmentIds = async (unitId) => [...(await getUnitDepartmentSet(unitId))];

/** Drops every cached snapshot. Call after a unit, a department's unit, or a user's unit changes. */
export const invalidateUnitRegistry = () => {
    invalidateUnits();
    invalidateDepartmentUnits();
};
