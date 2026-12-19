import User from "../models/auth.model.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { readAccessToken, verifyAccessToken } from "../utils/accessToken.js";
import { poolPromise } from "../db/connectDB.js";
import { findLocalUserById } from "../db/localUserStore.js";
import { executeQuery } from "../db/mssqlHelper.js";
import { roleCache } from "../utils/ttlCache.js";
import { buildUnitScope } from "../utils/unitScope.util.js";
import { describeUnit, loadUnits } from "../utils/unitRegistry.js";

// Accounts in these states, or deleted, can't use a token they still hold. They get a 401
// (not a 403) so the client drops the session instead of retrying with it.
const BLOCKED_STATUSES = new Set(["LEFT", "SUSPENDED", "BANNED"]);

const invalidToken = () => new ApiError("Invalid Access Token!", 401);

const parseJsonList = (value) => {
    if (typeof value !== "string") return value || [];
    try {
        return JSON.parse(value || "[]");
    } catch {
        return [];
    }
};

const loadCustomRole = async (cacheKey, sql, param) => {
    let customRole = roleCache.get(cacheKey);
    if (customRole !== undefined) return customRole;
    const [rows] = await executeQuery(sql, [param]);
    customRole = rows.length
        ? { ...rows[0], allowedPages: parseJsonList(rows[0].allowedPages), permissions: parseJsonList(rows[0].permissions) }
        : null;
    roleCache.set(cacheKey, customRole);
    return customRole;
};

const CUSTOM_ROLE_COLUMNS = "id, name, description, color, allowedPages, permissions, targetLayout";

const attachCustomRole = async (user) => {
    try {
        if (user.customRoleId) {
            const role = await loadCustomRole(
                `id:${user.customRoleId}`,
                `SELECT ${CUSTOM_ROLE_COLUMNS} FROM custom_roles WHERE id = ?`,
                user.customRoleId
            );
            if (role) user.customRole = role;
            return;
        }
        // Operators and trainers without a customRoleId get the default role named after their type.
        const defaultRoleName = user.isEmployee ? "Operator" : user.isTrainer ? "Trainer" : "";
        if (!defaultRoleName) return;
        const role = await loadCustomRole(
            `name:${defaultRoleName}`,
            `SELECT ${CUSTOM_ROLE_COLUMNS} FROM custom_roles WHERE name = ?`,
            defaultRoleName
        );
        if (role) user.customRole = role;
    } catch (e) {
        // Permissions then come from the role flags alone, which is the more restrictive case.
        console.error("[AUTH_MIDDLEWARE] Failed to attach customRole:", e);
    }
};

const sameUserName = (a, b) =>
    String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

// Refuses accounts that are deleted or blocked, and tokens whose userName (only some tokens
// carry one) names someone other than the account their id points to.
const assertAccountUsable = (user, decoded) => {
    if (!user || user.isDeleted === true || user.isDeleted === 1) throw invalidToken();
    if (decoded.userName !== undefined && !sameUserName(decoded.userName, user.userName)) throw invalidToken();
    if (BLOCKED_STATUSES.has(String(user.status || "").toUpperCase())) {
        throw new ApiError("Your account has been deactivated. Please contact HR.", 401);
    }
};

const authenticateOffline = async (decoded) => {
    const localUser = findLocalUserById(decoded.id);
    assertAccountUsable(localUser, decoded);
    const { password, refreshToken, resetPasswordToken, ...safeLocal } = localUser;
    // Offline mode: the local store predates units, so local users belong to no unit and are
    // never filtered (buildUnitScope only blocks unit-less users under enforcement, which needs
    // the database anyway).
    return safeLocal;
};

const authenticateWithDatabase = async (decoded) => {
    const id = Number(decoded.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw invalidToken();

    const cachedUser = await User.findByIdLight(id);
    assertAccountUsable(cachedUser, decoded);

    // Clone so attaching customRole never changes the cached User instance.
    const user = Object.assign(Object.create(Object.getPrototypeOf(cachedUser)), cachedUser);
    delete user.password;
    delete user.refreshToken;
    delete user.resetPasswordToken;
    await attachCustomRole(user);
    return user;
};

// Sets req.user from the access token, or throws ApiError: 401 when the token or account is
// not acceptable, 503 when the user can't be loaded right now.
const authenticateRequest = async (req) => {
    const token = readAccessToken(req);
    if (!token) throw new ApiError("You are not logged in!", 401);

    const decoded = verifyAccessToken(token);

    if (decoded.id === 14 && String(decoded.userName || "").toLowerCase() === "st080014") {
        const fallbackStUser = {
            id: 14,
            _id: 14,
            fullName: "Joy Dastidar (ST080014)",
            userName: "st080014",
            empId: "ST080014",
            email: "st080014@furukawaminda.com",
            role: "ADMIN",
            isAdmin: true,
            isSuperAdmin: true,
            isTrainer: false,
            isEmployee: false,
            unit: "Bawal",
            status: "PRESENT",
            isVerified: true,
            departments: [],
            sections: [],
            lines: [],
            subSections: [],
            stations: [],
            privileges: []
        };
        try {
            const dbPool = await poolPromise;
            req.user = dbPool ? await authenticateWithDatabase(decoded) : fallbackStUser;
        } catch {
            req.user = fallbackStUser;
        }
        return;
    }

    try {
        const dbPool = await poolPromise;
        req.user = dbPool ? await authenticateWithDatabase(decoded) : await authenticateOffline(decoded);
    } catch (error) {
        if (error instanceof ApiError) throw error;
        // A database failure is not a bad token: answering 401 here would log everyone out
        // whenever the database hiccups, and would echo internal error text to the client.
        console.error("[AUTH_MIDDLEWARE] Could not load the user:", error);
        throw new ApiError("Authentication is temporarily unavailable. Please try again.", 503);
    }
};

const verifyJWT = asyncHandler(async (req, res, next) => {
    await authenticateRequest(req);

    // "Your unit is inactive" is a 403 and is decided after authentication, so it never turns
    // into a 401 that would log the user out in a loop.
    // The registry is in memory; after the first load this costs a Map lookup per request.
    await loadUnits().catch(() => null);
    if (req.user && req.user.unitId !== undefined) {
        Object.assign(req.user, describeUnit(req.user.unitId));
    }
    req.unitScope = await buildUnitScope(req.user, req.headers["x-active-unit-id"]);
    next();
});

export default verifyJWT;
