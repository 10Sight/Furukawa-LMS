import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { ApiError } from "../utils/ApiError.js";
import { slugify } from "../utils/slugify.js";
import { findLocalCustomRoleById } from "./customRolesLocalStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LOCAL_USERS_STORE_PATH = path.join(__dirname, "users_runtime_store.json");
const START_USER_ID = 10001;

/**
 * Reads the local fallback user store from disk (used only when central MSSQL is offline).
 */
export function readLocalUsersStore() {
    try {
        if (fs.existsSync(LOCAL_USERS_STORE_PATH)) {
            const raw = fs.readFileSync(LOCAL_USERS_STORE_PATH, "utf-8").trim();
            if (!raw) return { nextId: START_USER_ID, users: [] };
            const parsed = JSON.parse(raw);
            return {
                nextId: Number.isInteger(parsed?.nextId) ? parsed.nextId : START_USER_ID,
                users: Array.isArray(parsed?.users) ? parsed.users : [],
            };
        }
    } catch (err) {
        console.warn("[localUserStore] Failed reading store:", err.message);
    }
    return { nextId: START_USER_ID, users: [] };
}

/**
 * Persists the local fallback user store to disk.
 */
export function writeLocalUsersStore(store) {
    const dir = path.dirname(LOCAL_USERS_STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_USERS_STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
}

/**
 * Normalizes role flags consistently from explicit flags and role name.
 */
export function deriveRoleFlags(data = {}) {
    let role = data.role || "STUDENT";
    if (data.customRoleId && role === "STUDENT") {
        role = "CUSTOM";
    }
    const isAdmin = Boolean(data.isAdmin) || role === "ADMIN" || role === "SUPERADMIN";
    const isSuperAdmin = Boolean(data.isSuperAdmin) || role === "SUPERADMIN";
    const isTrainer = Boolean(data.isTrainer) || role === "INSTRUCTOR";
    const isEmployee = Boolean(data.isEmployee);
    return { role, isAdmin, isSuperAdmin, isTrainer, isEmployee };
}

/**
 * Finds an active local user by case-insensitive username.
 */
export function findLocalUserByUsername(userName) {
    const target = String(userName || "").trim().toLowerCase();
    if (!target) return null;
    const store = readLocalUsersStore();
    return store.users.find(
        (u) => !u.isDeleted && String(u.userName || "").trim().toLowerCase() === target
    ) || null;
}

/**
 * Finds an active local user by numeric or string ID.
 */
export function findLocalUserById(id) {
    if (id === undefined || id === null) return null;
    const store = readLocalUsersStore();
    return store.users.find(
        (u) => !u.isDeleted && String(u.id) === String(id)
    ) || null;
}

/**
 * Creates and persists a new user in the offline JSON fallback store with a bcrypt-hashed password.
 */
export async function createLocalUser(data) {
    const store = readLocalUsersStore();
    const normalizedUserName = String(data.userName || "").trim().toLowerCase();
    const normalizedEmpId = data.empId ? String(data.empId).trim().toUpperCase() : null;
    const normalizedEmail = data.email ? String(data.email).trim().toLowerCase() : null;

    const dupUser = store.users.find(
        (u) => !u.isDeleted && String(u.userName || "").trim().toLowerCase() === normalizedUserName
    );
    if (dupUser) {
        throw new ApiError("Username already in use", 400);
    }

    if (normalizedEmpId) {
        const dupEmp = store.users.find(
            (u) =>
                !u.isDeleted &&
                (String(u.empId || "").trim().toUpperCase() === normalizedEmpId ||
                    String(u.userName || "").trim().toLowerCase() === normalizedEmpId.toLowerCase())
        );
        if (dupEmp) {
            throw new ApiError(
                `Employee Code ${normalizedEmpId} is already registered to ${dupEmp.fullName || "another user"}.`,
                400
            );
        }
    }

    const id = store.nextId || START_USER_ID;
    store.nextId = id + 1;

    const hashedPassword = await bcrypt.hash(String(data.password), 10);
    const resolvedCustomRole = data.customRole || (data.customRoleId ? findLocalCustomRoleById(data.customRoleId) : null);
    const flags = deriveRoleFlags(data);
    if (resolvedCustomRole?.targetLayout) {
        const layout = String(resolvedCustomRole.targetLayout).toLowerCase();
        if (layout === "admin" || layout === "superadmin") flags.isAdmin = true;
        if (layout === "trainer" || layout === "instructor") flags.isTrainer = true;
    }
    const nowIso = new Date().toISOString();

    const userRecord = {
        id,
        _id: id,
        fullName: String(data.fullName || "").trim(),
        userName: normalizedUserName,
        slug: slugify(normalizedUserName || data.fullName || `user-${id}`),
        email: normalizedEmail,
        phoneNumber: data.phoneNumber || null,
        password: hashedPassword,
        role: flags.role,
        isAdmin: flags.isAdmin,
        isSuperAdmin: flags.isSuperAdmin,
        isTrainer: flags.isTrainer,
        isEmployee: flags.isEmployee,
        isMentor: Boolean(data.isMentor),
        isSupervisor: Boolean(data.isSupervisor),
        isIncharge: Boolean(data.isIncharge),
        isTemporary: Boolean(data.isTemporary),
        mentorLimit: Number(data.mentorLimit) || 0,
        unit: data.unit || "UNIT_1",
        status: data.status || "PRESENT",
        empId: normalizedEmpId,
        idCard: data.idCard || null,
        designation: data.designation || null,
        gender: data.gender || null,
        departmentId: data.departmentId || null,
        department: data.department || null,
        sectionId: data.sectionId || null,
        lineId: data.lineId || null,
        subSectionId: data.subSectionId || null,
        stationId: data.stationId || null,
        departments: Array.isArray(data.departments) ? data.departments : [],
        sections: Array.isArray(data.sections) ? data.sections : [],
        lines: Array.isArray(data.lines) ? data.lines : [],
        subSections: Array.isArray(data.subSections) ? data.subSections : [],
        stations: Array.isArray(data.stations) ? data.stations : [],
        customRoleId: data.customRoleId || null,
        customRole: resolvedCustomRole || null,
        privileges: data.privileges || [],
        isVerified: true,
        isDeleted: 0,
        refreshToken: null,
        createdAt: nowIso,
        updatedAt: nowIso,
    };

    store.users.unshift(userRecord);
    writeLocalUsersStore(store);
    return userRecord;
}

/**
 * Updates fields on a local fallback user by ID.
 */
export function updateLocalUser(id, patch = {}) {
    const store = readLocalUsersStore();
    const idx = store.users.findIndex((u) => String(u.id) === String(id));
    if (idx === -1) return null;
    store.users[idx] = {
        ...store.users[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
    };
    writeLocalUsersStore(store);
    return store.users[idx];
}

/**
 * Lists local fallback users with basic search/role/unit filtering for offline getAllUsers.
 */
export function listLocalUsers({ search = "", role = "", unit = "", customRoleId = "", page = 1, limit = 20 } = {}) {
    const store = readLocalUsersStore();
    let list = store.users.filter((u) => !u.isDeleted);

    if (search) {
        const q = String(search).trim().toLowerCase();
        list = list.filter(
            (u) =>
                (u.fullName && u.fullName.toLowerCase().includes(q)) ||
                (u.email && u.email.toLowerCase().includes(q)) ||
                (u.userName && u.userName.toLowerCase().includes(q)) ||
                (u.empId && String(u.empId).toLowerCase().includes(q))
        );
    }
    if (role) list = list.filter((u) => u.role === role);
    if (unit) list = list.filter((u) => u.unit === unit);
    if (customRoleId) list = list.filter((u) => String(u.customRoleId) === String(customRoleId));

    const totalUsers = list.length;
    const offset = (Math.max(1, page) - 1) * limit;
    const paged = list.slice(offset, offset + limit);
    return { users: paged, totalUsers };
}

/**
 * Ensures offline custom-role users have a fallback customRole payload so CMS Requisition remains accessible.
 */
export function attachLocalCustomRole(user) {
    if (!user) return user;
    if (user.customRoleId) {
        const liveRole = findLocalCustomRoleById(user.customRoleId);
        if (liveRole) {
            return { ...user, customRole: liveRole };
        }
    }
    if (user.customRole || (!user.customRoleId && user.role !== "CUSTOM")) {
        return user;
    }
    return {
        ...user,
        customRole: {
            id: user.customRoleId || "LOCAL_CMS",
            name: "Requisition User",
            targetLayout: "cms",
            allowedPages: [],
            permissions: ["requisition:read", "requisition:create"],
        },
    };
}

/**
 * Returns email addresses of local admin/superadmin fallback users.
 */
export function listLocalAdminEmails() {
    const store = readLocalUsersStore();
    return store.users
        .filter((u) => !u.isDeleted && (u.isAdmin || u.isSuperAdmin || u.role === "ADMIN" || u.role === "SUPERADMIN") && u.email)
        .map((u) => String(u.email).trim().toLowerCase())
        .filter(Boolean);
}
