import { executeQuery } from '../../db/mssqlHelper.js';

const SELECT = 'SELECT id, systemKey, name, codePrefix, description FROM qa_lab_machine_folders WHERE isDeleted = 0';

const toFolder = ({ systemKey, ...row }) => ({ ...row, description: row.description || '', key: systemKey, isDefault: Boolean(systemKey) });

export const MachineFolderModel = {
    /** The default folders first, then the others in the order they were added. */
    async getAll() {
        const [rows] = await executeQuery(`${SELECT} ORDER BY CASE WHEN systemKey IS NULL THEN 1 ELSE 0 END, id`);
        return rows.map(toFolder);
    },

    async getById(id) {
        const [rows] = await executeQuery(`${SELECT} AND id = ?`, [id]);
        return rows[0] ? toFolder(rows[0]) : null;
    },

    async create({ name, codePrefix, description }, userId) {
        const [rows] = await executeQuery(
            `INSERT INTO qa_lab_machine_folders (name, codePrefix, description, createdBy, updatedBy)
             OUTPUT INSERTED.id VALUES (?, ?, ?, ?, ?)`,
            [name, codePrefix, description, userId, userId]
        );
        return this.getById(rows[0].id);
    },

    async update(id, { name, codePrefix, description }, userId) {
        await executeQuery(
            `UPDATE qa_lab_machine_folders
             SET name = ?, codePrefix = ?, description = ?, updatedBy = ?, updatedAt = GETDATE()
             WHERE id = ? AND isDeleted = 0 AND systemKey IS NULL`,
            [name, codePrefix, description, userId, id]
        );
        return this.getById(id);
    },

    /** False when the folder still has machines. Checked in the same statement, across all units. */
    async deleteIfEmpty(id, userId) {
        const [, result] = await executeQuery(
            `UPDATE qa_lab_machine_folders
             SET isDeleted = 1, updatedBy = ?, updatedAt = GETDATE()
             WHERE id = ? AND isDeleted = 0 AND systemKey IS NULL
               AND NOT EXISTS (SELECT 1 FROM qa_lab_machines m WHERE m.folderId = qa_lab_machine_folders.id AND m.isDeleted = 0)`,
            [userId, id]
        );
        return result.affectedRows > 0;
    },
};
