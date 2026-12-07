import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LOCAL_CUSTOM_ROLES_PATH = path.join(__dirname, "custom_roles_runtime_store.json");
const START_ROLE_ID = 101;

export function readLocalCustomRolesStore() {
    try {
        if (fs.existsSync(LOCAL_CUSTOM_ROLES_PATH)) {
            const raw = fs.readFileSync(LOCAL_CUSTOM_ROLES_PATH, "utf-8").trim();
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    nextId: Number.isInteger(parsed?.nextId) ? parsed.nextId : START_ROLE_ID,
                    roles: Array.isArray(parsed?.roles) ? parsed.roles : [],
                };
            }
        }
    } catch (err) {
        console.warn("[customRolesLocalStore] Failed reading store:", err.message);
    }
    return { nextId: START_ROLE_ID, roles: [] };
}

export function writeLocalCustomRolesStore(store) {
    const dir = path.dirname(LOCAL_CUSTOM_ROLES_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_CUSTOM_ROLES_PATH, JSON.stringify(store, null, 2), "utf-8");
}

export function listLocalCustomRoles() {
    return readLocalCustomRolesStore().roles;
}

export function findLocalCustomRoleById(id) {
    if (id === undefined || id === null || id === "") return null;
    return listLocalCustomRoles().find((r) => String(r.id) === String(id)) || null;
}

export function findLocalCustomRoleByName(name) {
    const target = String(name || "").trim().toLowerCase();
    if (!target) return null;
    return listLocalCustomRoles().find((r) => String(r.name || "").trim().toLowerCase() === target) || null;
}

export function createLocalCustomRole({
    name,
    description = "",
    color = "#3B82F6",
    allowedPages = [],
    permissions = [],
    generateManagementPage = false,
    targetLayout = "cms",
}) {
    const store = readLocalCustomRolesStore();
    const id = store.nextId || START_ROLE_ID;
    store.nextId = id + 1;

    const newRole = {
        id,
        name: String(name).trim(),
        description,
        color,
        allowedPages: Array.isArray(allowedPages) ? allowedPages : [],
        permissions: Array.isArray(permissions) ? permissions : [],
        generateManagementPage: Boolean(generateManagementPage),
        targetLayout: targetLayout || "cms",
        isSystem: false,
        isSystemRole: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    store.roles.push(newRole);
    writeLocalCustomRolesStore(store);
    return newRole;
}

export function updateLocalCustomRole(id, patch = {}) {
    const store = readLocalCustomRolesStore();
    const idx = store.roles.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;

    const existing = store.roles[idx];
    const updated = {
        ...existing,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.allowedPages !== undefined ? { allowedPages: patch.allowedPages } : {}),
        ...(patch.permissions !== undefined ? { permissions: patch.permissions } : {}),
        ...(patch.generateManagementPage !== undefined ? { generateManagementPage: Boolean(patch.generateManagementPage) } : {}),
        ...(patch.targetLayout !== undefined ? { targetLayout: patch.targetLayout } : {}),
        updatedAt: new Date().toISOString(),
    };

    store.roles[idx] = updated;
    writeLocalCustomRolesStore(store);
    return updated;
}

export function deleteLocalCustomRole(id) {
    const store = readLocalCustomRolesStore();
    const next = store.roles.filter((r) => String(r.id) !== String(id));
    if (next.length === store.roles.length) return false;
    store.roles = next;
    writeLocalCustomRolesStore(store);
    return true;
}
