import { useSyncExternalStore } from "react";

/**
 * The unit a SuperAdmin is currently looking at (header switcher). null = all units.
 *
 * Kept in sessionStorage (per tab, like the login session) and mirrored in memory, so the request
 * interceptors read it with a plain variable access instead of hitting storage on every call.
 * Only a SuperAdmin's choice is ever sent; the server ignores the header for everyone else.
 */

const STORAGE_KEY = "activeUnitId";
const listeners = new Set();

const readStored = () => {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        const n = Number(raw);
        return raw && Number.isInteger(n) && n > 0 ? n : null;
    } catch {
        return null;
    }
};

let activeUnitId = readStored();

// The stored user JSON can be large; parse it only when the raw string changes.
let lastUserRaw;
let lastIsSuperAdmin = false;
const isSuperAdminStored = () => {
    try {
        const raw = sessionStorage.getItem("user") || localStorage.getItem("user");
        if (raw !== lastUserRaw) {
            lastUserRaw = raw;
            lastIsSuperAdmin = String(JSON.parse(raw || "{}")?.role || "").toUpperCase() === "SUPERADMIN";
        }
        return lastIsSuperAdmin;
    } catch {
        return false;
    }
};

export const getActiveUnitId = () => activeUnitId;

export const setActiveUnitId = (unitId) => {
    const n = Number(unitId);
    activeUnitId = Number.isInteger(n) && n > 0 ? n : null;
    try {
        if (activeUnitId === null) sessionStorage.removeItem(STORAGE_KEY);
        else sessionStorage.setItem(STORAGE_KEY, String(activeUnitId));
    } catch { /* storage unavailable: keep the in-memory value */ }
    for (const listener of listeners) listener();
};

export const clearActiveUnit = () => setActiveUnitId(null);

/** Headers to merge into an API request: { 'X-Active-Unit-Id': id } or {}. */
export const getActiveUnitHeaders = () =>
    activeUnitId !== null && isSuperAdminStored() ? { "X-Active-Unit-Id": String(activeUnitId) } : {};

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

/** React hook: re-renders when the active unit changes. */
export const useActiveUnitId = () => useSyncExternalStore(subscribe, getActiveUnitId, getActiveUnitId);
