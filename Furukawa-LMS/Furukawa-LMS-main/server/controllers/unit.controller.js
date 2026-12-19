import Unit, { UNIT_CODE_PATTERN } from "../models/unit.model.js";
import { executeQuery } from "../db/mssqlHelper.js";
import withTransaction from "../db/withTransaction.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import logAudit from "../utils/auditLogger.js";
import { userAuthCache } from "../utils/ttlCache.js";
import { isSuperAdmin } from "../utils/unitScope.util.js";
import {
    getUnitById,
    listUnits,
    legacyUnitText,
    getUnitDepartmentSet,
    invalidateUnitRegistry,
} from "../utils/unitRegistry.js";

const toId = (value, label) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) throw new ApiError(`Invalid ${label}`, 400);
    return n;
};

const parseIdList = (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value !== "string" || value.trim() === "") return [];
    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
        return [];
    }
};

const isUniqueViolation = (err) => [2601, 2627].includes(err?.number || err?.originalError?.info?.number);

const loadLiveUnit = async (id) => {
    const unit = await Unit.findById(id);
    if (!unit || unit.isDeleted) throw new ApiError("Unit not found", 404);
    return unit;
};

const formatUnit = (row, stats) => {
    const s = stats?.byUnit.get(Number(row.id)) || { departments: 0, users: 0, admins: 0 };
    return {
        id: row.id,
        code: row.code,
        name: row.name,
        shortName: row.shortName,
        legacyUserUnit: row.legacyUserUnit,
        location: row.location,
        description: row.description,
        isActive: !!row.isActive,
        isDefault: !!row.isDefault,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        departmentCount: s.departments,
        userCount: s.users,
        adminCount: s.admins,
    };
};

/** GET /api/units  (SuperAdmin) - every unit with counts. */
export const getUnits = asyncHandler(async (req, res) => {
    const [rows, stats] = await Promise.all([Unit.findAll(), Unit.getStats()]);
    const units = rows.map((row) => formatUnit(row, stats));
    const summary = {
        totalUnits: units.length,
        activeUnits: units.filter((u) => u.isActive).length,
        totalDepartments: units.reduce((sum, u) => sum + u.departmentCount, 0),
        totalUsers: units.reduce((sum, u) => sum + u.userCount, 0),
        totalAdmins: units.reduce((sum, u) => sum + u.adminCount, 0),
        usersWithoutUnit: stats.usersWithoutUnit,
    };
    res.json(new ApiResponse(200, { units, summary }, "Units fetched"));
});

/**
 * GET /api/units/options  (any logged-in user) - for dropdowns, badges and the header switcher.
 * SuperAdmin gets every active unit; everyone else only their own. Served from memory.
 */
export const getUnitOptions = asyncHandler(async (req, res) => {
    const pick = (u) => ({ id: u.id, code: u.code, name: u.name, shortName: u.shortName, isActive: u.isActive, isDefault: u.isDefault });
    if (isSuperAdmin(req.user)) {
        const units = await listUnits({ includeInactive: false });
        return res.json(new ApiResponse(200, units.map(pick), "Unit options fetched"));
    }
    const own = await getUnitById(req.user?.unitId);
    res.json(new ApiResponse(200, own && !own.isDeleted ? [pick(own)] : [], "Unit options fetched"));
});

/** GET /api/units/:id  (SuperAdmin) - unit, its departments and its admins. */
export const getUnitDetail = asyncHandler(async (req, res) => {
    const id = toId(req.params.id, "unit id");
    const row = await loadLiveUnit(id);
    const [stats, [departments], [admins]] = await Promise.all([
        Unit.getStats(),
        executeQuery(`
            SELECT d.id, d.name, d.uniCode, d.status,
                   (SELECT COUNT(*) FROM users u
                    WHERE u.departmentId = d.id AND u.isDeleted = 0
                      AND u.status NOT IN ('LEFT', 'SUSPENDED', 'BANNED')) AS userCount
            FROM departments d
            WHERE d.unitId = ? AND d.isDeleted = 0
            ORDER BY d.name
        `, [id]),
        executeQuery(`
            SELECT id, fullName, userName, email, phoneNumber, status, role, lastLogin
            FROM users
            WHERE unitId = ? AND isDeleted = 0 AND role <> 'SUPERADMIN' AND (role = 'ADMIN' OR isAdmin = 1)
            ORDER BY fullName
        `, [id]),
    ]);
    res.json(new ApiResponse(200, { unit: formatUnit(row, stats), departments, admins }, "Unit fetched"));
});

const validateUnitBody = (body, { creating }) => {
    if (creating) {
        const code = String(body.code || "").trim().toUpperCase();
        if (!UNIT_CODE_PATTERN.test(code)) {
            throw new ApiError("Code must be 2-50 characters: capital letters, digits or _ (for example GUJRAT).", 400);
        }
    }
    if (creating || body.name !== undefined) {
        if (!String(body.name || "").trim()) throw new ApiError("Unit name is required.", 400);
    }
};

/** POST /api/units  (SuperAdmin) */
export const createUnit = asyncHandler(async (req, res) => {
    validateUnitBody(req.body, { creating: true });
    let unit;
    try {
        unit = await Unit.create(req.body, req.user.id);
    } catch (err) {
        if (isUniqueViolation(err)) throw new ApiError("A unit with this code, name or old unit value already exists.", 409);
        throw err;
    }
    logAudit(req.user.id, "UNIT_CREATE", { code: unit.code, name: unit.name }, { resourceType: "Unit", resourceId: unit.id, req })
        .catch(() => {});
    res.status(201).json(new ApiResponse(201, formatUnit(unit), "Unit created"));
});

/** PATCH /api/units/:id  (SuperAdmin) - code can't be changed. */
export const updateUnit = asyncHandler(async (req, res) => {
    const id = toId(req.params.id, "unit id");
    const before = await loadLiveUnit(id);
    if (req.body.code !== undefined && String(req.body.code).trim().toUpperCase() !== before.code) {
        throw new ApiError("A unit's code can't be changed.", 400);
    }
    validateUnitBody(req.body, { creating: false });
    let unit;
    try {
        unit = await Unit.update(id, req.body, req.user.id);
    } catch (err) {
        if (isUniqueViolation(err)) throw new ApiError("Another unit already uses this name or old unit value.", 409);
        throw err;
    }
    // Users' cached profiles carry the unit name.
    userAuthCache.clear();
    logAudit(req.user.id, "UNIT_UPDATE", { before: { name: before.name, shortName: before.shortName }, after: { name: unit.name, shortName: unit.shortName } },
        { resourceType: "Unit", resourceId: id, req }).catch(() => {});
    res.json(new ApiResponse(200, formatUnit(unit), "Unit updated"));
});

/** PATCH /api/units/:id/status  (SuperAdmin)  body: { isActive } */
export const setUnitStatus = asyncHandler(async (req, res) => {
    const id = toId(req.params.id, "unit id");
    const before = await loadLiveUnit(id);
    const isActive = req.body.isActive === true || req.body.isActive === "true" || req.body.isActive === 1;
    if (!isActive && before.isDefault) {
        throw new ApiError("The default unit can't be deactivated.", 400);
    }
    const unit = await Unit.setActive(id, isActive, req.user.id);
    // Takes effect on the users' very next request instead of after the 30 s profile cache.
    userAuthCache.clear();
    logAudit(req.user.id, isActive ? "UNIT_ACTIVATE" : "UNIT_DEACTIVATE", { name: unit.name }, { resourceType: "Unit", resourceId: id, req })
        .catch(() => {});
    res.json(new ApiResponse(200, formatUnit(unit), isActive ? "Unit activated" : "Unit deactivated"));
});

/** DELETE /api/units/:id  (SuperAdmin) - only an empty, non-default unit. */
export const deleteUnit = asyncHandler(async (req, res) => {
    const id = toId(req.params.id, "unit id");
    const unit = await loadLiveUnit(id);
    if (unit.isDefault) throw new ApiError("The default unit can't be deleted.", 400);
    const [[usage]] = await executeQuery(`
        SELECT (SELECT COUNT(*) FROM users WHERE unitId = ? AND isDeleted = 0) AS users,
               (SELECT COUNT(*) FROM departments WHERE unitId = ? AND isDeleted = 0) AS departments
    `, [id, id]);
    if (Number(usage.users) > 0 || Number(usage.departments) > 0) {
        throw new ApiError(`This unit still has ${usage.users} user(s) and ${usage.departments} department(s). Move them first.`, 409);
    }
    await Unit.softDelete(id, req.user.id);
    logAudit(req.user.id, "UNIT_DELETE", { code: unit.code, name: unit.name }, { resourceType: "Unit", resourceId: id, req })
        .catch(() => {});
    res.json(new ApiResponse(200, { id }, "Unit deleted"));
});

/**
 * Finds who moves with a department and who blocks the move.
 * A user moves when every department they're linked to (primary, multi-assignment array,
 * temporary target) is either the moving department or outside the old unit. A user who is also
 * linked to another department of the old unit would end up split across two units: they block it.
 * One candidate query, then O(1) Set membership checks per user in memory.
 */
const planDepartmentMove = async (departmentId, oldUnitId) => {
    const oldUnitOthers = new Set(oldUnitId === null ? [] : await getUnitDepartmentSet(oldUnitId));
    oldUnitOthers.delete(departmentId);

    const [candidates] = await executeQuery(`
        SELECT id, fullName, userName, empId, departmentId, targetDeptId, departments
        FROM users
        WHERE isDeleted = 0
          AND (departmentId = ? OR targetDeptId = ? OR departments LIKE ?)
    `, [departmentId, departmentId, `%${departmentId}%`]);

    const movers = [];
    const conflicts = [];
    for (const u of candidates) {
        const linked = new Set(
            [u.departmentId, u.targetDeptId, ...parseIdList(u.departments).map((d) => (d && typeof d === "object" ? d.id ?? d._id : d))]
                .map(Number)
                .filter((n) => Number.isInteger(n) && n > 0)
        );
        if (!linked.has(departmentId)) continue; // LIKE matched a different id, e.g. 12 vs 112
        const blocking = [...linked].filter((d) => oldUnitOthers.has(d));
        if (blocking.length > 0) {
            conflicts.push({ id: u.id, fullName: u.fullName, userName: u.userName, empId: u.empId, otherDepartmentIds: blocking });
        } else {
            movers.push(u.id);
        }
    }
    return { movers, conflicts };
};

/**
 * POST /api/units/:id/departments/:departmentId/move  (SuperAdmin)
 * Moves a department, and the users who belong only to it, into unit :id. ?dryRun=true only
 * reports what would happen.
 */
export const moveDepartmentToUnit = asyncHandler(async (req, res) => {
    const targetUnitId = toId(req.params.id, "unit id");
    const departmentId = toId(req.params.departmentId, "department id");
    const target = await loadLiveUnit(targetUnitId);
    if (!target.isActive) throw new ApiError("Activate the unit before moving departments into it.", 400);

    const [[dept]] = await executeQuery("SELECT id, name, unitId FROM departments WHERE id = ?", [departmentId]);
    if (!dept) throw new ApiError("Department not found", 404);
    const oldUnitId = dept.unitId === null ? null : Number(dept.unitId);
    if (oldUnitId === targetUnitId) throw new ApiError(`"${dept.name}" is already in ${target.name}.`, 400);

    const { movers, conflicts } = await planDepartmentMove(departmentId, oldUnitId);
    const dryRun = String(req.query.dryRun) === "true";

    if (dryRun || conflicts.length > 0) {
        const payload = { department: { id: dept.id, name: dept.name }, targetUnit: { id: target.id, name: target.name }, usersToMove: movers.length, conflicts };
        if (conflicts.length > 0 && !dryRun) {
            return res.status(409).json(
                new ApiResponse(409, payload, `${conflicts.length} user(s) also belong to other departments of the current unit. Fix them first.`)
            );
        }
        return res.json(new ApiResponse(200, payload, "Move preview"));
    }

    const unitText = legacyUnitText(await getUnitById(targetUnitId));
    await withTransaction(async (conn) => {
        await conn.query("UPDATE departments SET unitId = ?, updatedAt = GETDATE() WHERE id = ?", [targetUnitId, departmentId]);
        for (let i = 0; i < movers.length; i += 1000) {
            const chunk = movers.slice(i, i + 1000);
            await conn.query(
                `UPDATE users SET unitId = ?, unit = ?, updatedAt = GETDATE() WHERE id IN (${chunk.map(() => "?").join(",")})`,
                [targetUnitId, unitText, ...chunk]
            );
        }
    });

    invalidateUnitRegistry();
    userAuthCache.clear();
    logAudit(req.user.id, "UNIT_MOVE_DEPARTMENT", { departmentId, departmentName: dept.name, fromUnitId: oldUnitId, toUnitId: targetUnitId, usersMoved: movers.length },
        { resourceType: "Department", resourceId: departmentId, req }).catch(() => {});
    res.json(new ApiResponse(200, { departmentId, usersMoved: movers.length }, `"${dept.name}" moved to ${target.name}`));
});

/**
 * PATCH /api/units/:id/users/:userId  (SuperAdmin) - moves one user into unit :id.
 * Their department/section/line/station links belong to the old unit, so they're cleared (and
 * their machine assignments removed); the new unit's admin assigns them again.
 */
export const transferUserToUnit = asyncHandler(async (req, res) => {
    const targetUnitId = toId(req.params.id, "unit id");
    const userId = toId(req.params.userId, "user id");
    const target = await loadLiveUnit(targetUnitId);
    if (!target.isActive) throw new ApiError("Activate the unit before moving users into it.", 400);

    const [[user]] = await executeQuery("SELECT id, fullName, unitId, role FROM users WHERE id = ? AND isDeleted = 0", [userId]);
    if (!user) throw new ApiError("User not found", 404);
    if (Number(user.unitId) === targetUnitId) throw new ApiError(`${user.fullName} is already in ${target.name}.`, 400);

    const unitText = legacyUnitText(await getUnitById(targetUnitId));
    await withTransaction(async (conn) => {
        await conn.query(`
            UPDATE users SET
                unitId = ?, unit = ?,
                departmentId = NULL, sectionId = NULL, lineId = NULL, subSectionId = NULL, stationId = NULL,
                department = NULL, section = NULL, line = NULL, sub_section = NULL, stationNo = NULL,
                targetDeptId = NULL, targetSectionId = NULL, targetLineId = NULL, targetSubSectionId = NULL, targetStationId = NULL,
                departments = '[]', sections = '[]', lines = '[]', subSections = '[]', stations = '[]',
                updatedAt = GETDATE()
            WHERE id = ?
        `, [targetUnitId, unitText, userId]);
        await conn.query("DELETE FROM machine_assignments WHERE user_id = ?", [userId]);
    });

    userAuthCache.delete(String(userId));
    logAudit(req.user.id, "UNIT_TRANSFER_USER", { userId, fullName: user.fullName, fromUnitId: user.unitId, toUnitId: targetUnitId },
        { resourceType: "User", resourceId: userId, req }).catch(() => {});
    res.json(new ApiResponse(200, { userId, unitId: targetUnitId }, `${user.fullName} moved to ${target.name}`));
});
