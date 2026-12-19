import { executeQuery } from "../db/mssqlHelper.js";
import { ApiError } from "./ApiError.js";
import {
    getUnitById,
    getDefaultUnit,
    getDepartmentUnitId,
    getUnitDepartmentIds,
    describeUnit,
} from "./unitRegistry.js";

/**
 * Unit isolation rules: the single place every module asks "which unit's data may this request
 * see or change?". See UNIT_ISOLATION_PLAN.md.
 *
 * req.unitScope (set by verifyJWT through buildUnitScope):
 *   isSuperAdmin  true only for role === 'SUPERADMIN'
 *   unitId        the unit the request is limited to; null = every unit (SuperAdmin only)
 *   homeUnitId    the user's own unit
 *   filter        true when queries must be limited to unitId
 *
 * Rollout switch: until UNIT_ISOLATION_ENFORCED=true, non-SuperAdmin requests are NOT filtered,
 * so the app behaves exactly as before while modules are converted one by one. A SuperAdmin who
 * picks a unit in the header switcher is always filtered to it, because they asked for it.
 */

export const isUnitIsolationEnforced = () =>
    String(process.env.UNIT_ISOLATION_ENFORCED || "").toLowerCase() === "true";

export const isSuperAdmin = (user) => String(user?.role || "").toUpperCase() === "SUPERADMIN";

const toPositiveInt = (value) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Builds req.unitScope for an authenticated user. `activeUnitHeader` is the X-Active-Unit-Id
 * header; only a SuperAdmin's header is read, everyone else is pinned to their own unit.
 * Throws ApiError(403/404) when access must be refused.
 */
export const buildUnitScope = async (user, activeUnitHeader) => {
    const homeUnitId = toPositiveInt(user?.unitId);

    if (isSuperAdmin(user)) {
        const requested = toPositiveInt(activeUnitHeader);
        if (requested !== null) {
            const unit = await getUnitById(requested);
            if (!unit || unit.isDeleted) throw new ApiError("The selected unit does not exist.", 404);
        }
        return Object.freeze({ isSuperAdmin: true, unitId: requested, homeUnitId, filter: requested !== null });
    }

    const enforced = isUnitIsolationEnforced();
    if (enforced) {
        if (homeUnitId === null) {
            throw new ApiError("Your account is not assigned to a unit. Please contact the SuperAdmin.", 403);
        }
        const unit = await getUnitById(homeUnitId);
        if (!unit || unit.isDeleted || !unit.isActive) {
            throw new ApiError("Your unit is inactive. Please contact the SuperAdmin.", 403);
        }
    }
    return Object.freeze({ isSuperAdmin: false, unitId: homeUnitId, homeUnitId, filter: enforced && homeUnitId !== null });
};

/** Copies unitId/unitCode/unitName onto a user object for API responses. */
export const withUnitInfo = (user) => (user ? Object.assign(user, describeUnit(user.unitId)) : user);

const scopeOf = (req) => req?.unitScope || { isSuperAdmin: false, unitId: null, filter: false };

/** True when this request's queries must be limited to req.unitScope.unitId. */
export const shouldFilterByUnit = (req) => !!scopeOf(req).filter;

// ---------------------------------------------------------------------------------------------
// SQL fragments. Each returns '' when no filter applies, otherwise ' AND ...' and pushes its
// parameter(s). Filters go through the unitId indexes instead of long literal IN lists, so SQL
// Server reuses one cached plan whatever the unit, and the result is never stale.
// ---------------------------------------------------------------------------------------------

/** For tables that store unitId themselves:  AND t.unitId = ? */
export const unitFilterSql = (req, column, params) => {
    if (!shouldFilterByUnit(req)) return "";
    params.push(scopeOf(req).unitId);
    return ` AND ${column} = ?`;
};

/** For shared catalogues (courses, test papers) where NULL means "every unit". */
export const unitOrSharedFilterSql = (req, column, params) => {
    if (!shouldFilterByUnit(req)) return "";
    params.push(scopeOf(req).unitId);
    return ` AND (${column} = ? OR ${column} IS NULL)`;
};

/** For tables that only have a department id:  AND t.departmentId IN (unit's departments) */
export const departmentFilterSql = (req, column, params) => {
    if (!shouldFilterByUnit(req)) return "";
    params.push(scopeOf(req).unitId);
    return ` AND ${column} IN (SELECT d_u.id FROM departments d_u WHERE d_u.unitId = ?)`;
};

/** For tables that only have a user id:  AND the user belongs to the unit (PK seek per row). */
export const userFilterSql = (req, column, params) => {
    if (!shouldFilterByUnit(req)) return "";
    params.push(scopeOf(req).unitId);
    return ` AND EXISTS (SELECT 1 FROM users u_u WHERE u_u.id = ${column} AND u_u.unitId = ?)`;
};

/**
 * Department ids this request may see: null = no limit, otherwise the unit's department ids.
 * For code that filters department lists in JavaScript (e.g. the 5M scope helpers).
 */
export const getScopeDepartmentIds = async (req) => {
    if (!shouldFilterByUnit(req)) return null;
    return getUnitDepartmentIds(scopeOf(req).unitId);
};

// ---------------------------------------------------------------------------------------------
// Write checks
// ---------------------------------------------------------------------------------------------

/**
 * The unitId to store on a new row.
 *   - Non-SuperAdmin: always their own unit. Under enforcement, asking for another one is a 403.
 *   - SuperAdmin: the requested unit, else the unit picked in the header, else the default unit.
 */
export const resolveWriteUnitId = async (req, requestedUnitId) => {
    const scope = scopeOf(req);
    const requested = toPositiveInt(requestedUnitId);

    if (!scope.isSuperAdmin) {
        if (requested !== null && scope.unitId !== null && requested !== scope.unitId && isUnitIsolationEnforced()) {
            throw new ApiError("You can only create records in your own unit.", 403);
        }
        if (scope.unitId !== null) return scope.unitId;
        return (await getDefaultUnit())?.id ?? null;
    }

    const candidate = requested ?? scope.unitId ?? (await getDefaultUnit())?.id ?? null;
    if (candidate !== null) {
        const unit = await getUnitById(candidate);
        if (!unit || unit.isDeleted) throw new ApiError("The selected unit does not exist.", 400);
        if (!unit.isActive) throw new ApiError(`Unit "${unit.name}" is inactive.`, 400);
    }
    return candidate;
};

/** 403 unless the department belongs to the request's unit. O(1) in-memory check. */
export const assertDepartmentInScope = async (req, departmentId) => {
    if (!shouldFilterByUnit(req) || departmentId === null || departmentId === undefined || departmentId === "") return;
    const owner = await getDepartmentUnitId(departmentId);
    if (owner === undefined) return; // unknown id: let the caller's own 404 handling answer
    if (owner !== scopeOf(req).unitId) {
        throw new ApiError("This department belongs to another unit.", 403);
    }
};

/** Same check for several departments at once. */
export const assertDepartmentsInScope = async (req, departmentIds = []) => {
    for (const id of departmentIds) await assertDepartmentInScope(req, id);
};

/** 403 unless every user id belongs to the request's unit. One indexed query for the batch. */
export const assertUsersInScope = async (req, userIds = []) => {
    if (!shouldFilterByUnit(req)) return;
    const ids = [...new Set(userIds.map(toPositiveInt).filter((v) => v !== null))];
    if (ids.length === 0) return;
    const unitId = scopeOf(req).unitId;
    // Chunked to stay far below SQL Server's 2,100-parameter limit.
    for (let i = 0; i < ids.length; i += 1000) {
        const chunk = ids.slice(i, i + 1000);
        const [rows] = await executeQuery(
            `SELECT TOP 1 id FROM users WHERE id IN (${chunk.map(() => "?").join(",")}) AND (unitId IS NULL OR unitId <> ?)`,
            [...chunk, unitId]
        );
        if (rows.length > 0) throw new ApiError("One or more selected users belong to another unit.", 403);
    }
};

export const assertUserInScope = (req, userId) => assertUsersInScope(req, [userId]);

/** 403 unless a loaded row (with unitId and/or departmentId) belongs to the request's unit. */
export const assertRecordInScope = async (req, record) => {
    if (!shouldFilterByUnit(req) || !record) return;
    if (record.unitId !== undefined && record.unitId !== null) {
        if (Number(record.unitId) !== scopeOf(req).unitId) {
            throw new ApiError("This record belongs to another unit.", 403);
        }
        return;
    }
    if (record.departmentId !== undefined && record.departmentId !== null) {
        await assertDepartmentInScope(req, record.departmentId);
    }
};
