import { query } from '../../db/requisition/db.js';

/**
 * A YES / NO cell of the Event Test sheet can also hold attached files. The original column
 * (10 characters) keeps the YES / NO text; anything else is kept as JSON in the *_files column.
 */
const TEXT_COLUMN_LENGTH = 10;

export function encodeFileCell(value) {
    if (value === undefined || value === null) return { text: '', files: null };
    if (typeof value === 'string' && value.length <= TEXT_COLUMN_LENGTH) return { text: value, files: null };
    return { text: 'YES', files: JSON.stringify(value) };
}

export function decodeFileCell(text, files) {
    if (files) {
        try {
            return JSON.parse(files);
        } catch {
            // Damaged JSON: the YES / NO text is still correct
        }
    }
    return text || '';
}

const SHEETS = {
    general: { table: 'general_test_requisitions', rowsTable: 'general_test_rows' },
    event: { table: 'event_test_requisitions', rowsTable: 'event_test_rows' },
};
const MAX_ATTEMPTS = 3;

/** Machine names of a row are kept one per line. */
export function addMachineName(current, machineName) {
    const names = String(current || '').split('\n').map((name) => name.trim()).filter(Boolean);
    return names.includes(machineName) ? names.join('\n') : [...names, machineName].join('\n');
}

/**
 * Adds a machine to one row of a saved sheet without touching anything else, so a booked machine is kept
 * even when the sheet is not submitted. `getById` is the reader of the sheet's own model.
 * Returns false when the sheet changed at the same moment on every attempt.
 */
export async function addMachineToRow(sheet, id, sNo, machineName, getById) {
    const { table, rowsTable } = SHEETS[sheet];
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const before = await query(
            `SELECT rows_data, (SELECT COUNT(*) FROM ${rowsTable} WHERE requisition_id = @id) AS row_count FROM ${table} WHERE id = @id;`,
            { id }
        );
        const { rows_data: rawRows, row_count: savedRowCount } = before.recordset[0];
        const rows = (await getById(id)).rows.slice(0, Math.max(savedRowCount, sNo));
        // The row may have been added on the page and not be submitted yet
        while (rows.length < sNo) rows.push({ sNo: String(rows.length + 1) });
        rows[sNo - 1] = { ...rows[sNo - 1], machineName: addMachineName(rows[sNo - 1].machineName, machineName) };

        const result = await query(
            `UPDATE ${table} SET rows_data = @rowsJson, updated_at = GETDATE()
             WHERE id = @id AND ISNULL(rows_data, N'') = @rawRows;`,
            { id, rowsJson: JSON.stringify(rows), rawRows: rawRows || '' }
        );
        if (result.rowsAffected[0] > 0) {
            // Rows are read from their own table when it has any, so it needs the new row numbers too
            for (let next = savedRowCount + 1; savedRowCount > 0 && next <= sNo; next += 1) {
                await query(`INSERT INTO ${rowsTable} (requisition_id, s_no, created_at) VALUES (@id, @next, GETDATE());`, { id, next });
            }
            return true;
        }
    }
    return false;
}
