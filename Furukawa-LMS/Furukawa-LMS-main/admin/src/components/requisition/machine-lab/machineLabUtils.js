/** Machine Lab helpers. The data itself comes from services/api/MachineLabApi.js. */

export const ALL_UNITS = 'All Units';

/** Waits for a save request. Returns its result, or tells the user what went wrong and returns null. */
export async function saveOrAlert(request) {
    try {
        return (await request.unwrap()) ?? true;
    } catch (err) {
        // An alert, because a toast would be hidden behind an open dialog
        window.alert(err?.message || 'Could not save. Please try again.');
        return null;
    }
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

/** Search list for the checksheets' Machine Name cell: the unit's machines by name, search text prepared once. */
export function buildMachineOptions({ folders, machines }, unit) {
    const wantedUnit = unitKey(unit);
    const folderNames = new Map(folders.map((f) => [f.id, f.name]));
    return machines
        .filter((m) => unitKey(m.unit) === wantedUnit)
        .map((m) => {
            const code = m.code || '';
            const label = code ? `${m.name} (${code})` : m.name;
            return {
                id: m.id,
                name: m.name,
                code,
                folderName: folderNames.get(m.folderId) || '',
                label,
                searchLabel: label.toLowerCase(),
                searchCode: code.toLowerCase(),
            };
        })
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

/** Machines whose name or code starts with the text come first, then those that contain it. */
export function searchMachineOptions(options, search, limit) {
    const text = search.trim().toLowerCase();
    const starts = [];
    const contains = [];
    options.forEach((option) => {
        if (option.searchLabel.startsWith(text) || option.searchCode.startsWith(text)) starts.push(option);
        else if (option.searchLabel.includes(text)) contains.push(option);
    });
    return { matches: [...starts, ...contains].slice(0, limit), total: starts.length + contains.length };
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
