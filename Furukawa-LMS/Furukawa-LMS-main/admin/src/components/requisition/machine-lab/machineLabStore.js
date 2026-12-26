/**
 * Machine Lab data access. Everything is saved in this browser's localStorage;
 * moving to a backend later should only need changes in this file.
 */
const STORAGE_KEY = 'qa_lab_machine_lab_v2';
const LEGACY_MACHINES_KEY = 'qa_lab_custom_machines_v1';

export const ALL_UNITS = 'All Units';
const DEFAULT_MACHINES_FOLDER_ID = 'folder-machines';

const DEFAULT_FOLDERS = [
    {
        id: 'folder-chamber',
        name: 'Chamber',
        codePrefix: 'CH',
        description: 'Thermal, humidity, salt spray & environmental chambers',
        isDefault: true,
    },
    {
        id: DEFAULT_MACHINES_FOLDER_ID,
        name: 'Machines',
        codePrefix: 'MC',
        description: 'Tensile, vibration, pull strength & endurance machines',
        isDefault: true,
    },
    {
        id: 'folder-measuring-instrument',
        name: 'Measuring Instrument',
        codePrefix: 'MI',
        description: 'Calipers, micrometers, multimeters & force gauges',
        isDefault: true,
    },
];

function readJson(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
}

function newId(kind) {
    return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Machines added before folders existed are placed in the Machines folder. */
function readLegacyMachines() {
    const legacy = readJson(LEGACY_MACHINES_KEY);
    if (!Array.isArray(legacy)) return [];
    return legacy
        .filter((m) => m && m.id && m.name)
        .map((m) => ({
            id: m.id,
            folderId: DEFAULT_MACHINES_FOLDER_ID,
            name: String(m.name),
            code: String(m.code || ''),
            unit: String(m.unit || 'Bawal'),
        }));
}

export function loadMachineLab() {
    const saved = readJson(STORAGE_KEY);
    if (saved && Array.isArray(saved.folders) && Array.isArray(saved.machines)) {
        return {
            folders: [...DEFAULT_FOLDERS, ...saved.folders.filter((f) => !f.isDefault)],
            machines: saved.machines,
        };
    }
    return { folders: DEFAULT_FOLDERS, machines: readLegacyMachines() };
}

/**
 * Applies a change to the latest saved data (another tab may have written since)
 * and returns the new data. Throws if the browser refuses to save.
 */
function commit(change) {
    const next = change(loadMachineLab());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
}

export function saveMachine(values, id) {
    const now = new Date().toISOString();
    return commit((data) => ({
        ...data,
        machines: id
            ? data.machines.map((m) => (m.id === id ? { ...m, ...values, updatedAt: now } : m))
            : [...data.machines, { id: newId('machine'), ...values, createdAt: now, updatedAt: now }],
    }));
}

export function removeMachine(id) {
    return commit((data) => ({ ...data, machines: data.machines.filter((m) => m.id !== id) }));
}

export function saveFolder(values, id) {
    const folderId = id || newId('folder');
    const data = commit((current) => ({
        ...current,
        folders: id
            ? current.folders.map((f) => (f.id === id && !f.isDefault ? { ...f, ...values } : f))
            : [...current.folders, { id: folderId, ...values, isDefault: false }],
    }));
    return { data, folderId };
}

/** Leaves the data unchanged when the folder is a default one or still has machines. */
export function removeFolder(id) {
    return commit((data) => {
        if (data.machines.some((m) => m.folderId === id)) return data;
        return { ...data, folders: data.folders.filter((f) => f.id !== id || f.isDefault) };
    });
}

/** Comparison key for a unit; "Gujrat" and "Gujarat" are the same plant. */
export function unitKey(unit) {
    const key = String(unit || '').trim().toLowerCase();
    return key === 'gujrat' ? 'gujarat' : key;
}

/**
 * Groups the machines that match the unit and search text, in one pass over the list.
 * Returns every match (`all`) and a Map of folder id -> matches, so opening a tab is a lookup.
 */
export function indexMachines(machines, { unit, search }) {
    const wantedUnit = unit === ALL_UNITS ? '' : unitKey(unit);
    const text = search.trim().toLowerCase();
    const all = [];
    const byFolder = new Map();
    machines.forEach((m) => {
        if (wantedUnit && unitKey(m.unit) !== wantedUnit) return;
        if (text && !`${m.name}\n${m.code || ''}`.toLowerCase().includes(text)) return;
        all.push(m);
        const group = byFolder.get(m.folderId);
        if (group) group.push(m);
        else byFolder.set(m.folderId, [m]);
    });
    return { all, byFolder };
}

export function normalizeCode(code) {
    return String(code || '').trim().toUpperCase();
}

/** Highest number already used with the folder's prefix, plus one (e.g. CH-04). */
export function suggestMachineCode(folder, machines) {
    const prefix = normalizeCode(folder?.codePrefix) || 'MC';
    const highest = machines.reduce((max, m) => {
        const code = normalizeCode(m.code);
        if (!code.startsWith(`${prefix}-`)) return max;
        const digits = code.slice(prefix.length + 1);
        return /^\d+$/.test(digits) ? Math.max(max, Number(digits)) : max;
    }, 0);
    return `${prefix}-${String(highest + 1).padStart(2, '0')}`;
}

/** "Electrical Testers" -> "ET", "Ovens" -> "OV" */
export function suggestCodePrefix(name) {
    const words = String(name || '').toUpperCase().match(/[A-Z0-9]+/g) || [];
    if (words.length === 0) return '';
    return words.length === 1 ? words[0].slice(0, 2) : words.slice(0, 3).map((w) => w[0]).join('');
}
