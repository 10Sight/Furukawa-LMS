import { executeQuery } from '../../db/mssqlHelper.js';

const SELECT = `
    SELECT m.id, m.folderId, f.name AS folderName, f.systemKey AS folderKey,
           m.unitId, u.name AS unit, m.name, m.code, m.createdAt, m.updatedAt
    FROM qa_lab_machines m
    INNER JOIN qa_lab_machine_folders f ON f.id = m.folderId
    INNER JOIN units u ON u.id = m.unitId
    WHERE m.isDeleted = 0`;

// % _ and [ are typed as text, not as wildcards
const toLikePattern = (text) => `%${text.replace(/[\\%_[]/g, '\\$&')}%`;

export const LabMachineModel = {
    /** `scopeSql` is the unit isolation filter (see unitScope.util.js) with its values in `scopeParams`. */
    async getAll({ unitId, folderId, search, scopeSql = '', scopeParams = [] }) {
        const params = [...scopeParams];
        let where = scopeSql;
        if (unitId) {
            where += ' AND m.unitId = ?';
            params.push(unitId);
        }
        if (folderId) {
            where += ' AND m.folderId = ?';
            params.push(folderId);
        }
        if (search) {
            where += " AND (m.name LIKE ? ESCAPE '\\' OR m.code LIKE ? ESCAPE '\\')";
            params.push(toLikePattern(search), toLikePattern(search));
        }
        const [rows] = await executeQuery(`${SELECT}${where} ORDER BY m.name, m.code`, params);
        return rows;
    },

    async getById(id) {
        const [rows] = await executeQuery(`${SELECT} AND m.id = ?`, [id]);
        return rows[0] || null;
    },

    async create({ folderId, unitId, name, code }, userId) {
        const [rows] = await executeQuery(
            `INSERT INTO qa_lab_machines (folderId, unitId, name, code, createdBy, updatedBy)
             OUTPUT INSERTED.id VALUES (?, ?, ?, ?, ?, ?)`,
            [folderId, unitId, name, code, userId, userId]
        );
        return this.getById(rows[0].id);
    },

    async update(id, { folderId, name, code }, userId) {
        await executeQuery(
            `UPDATE qa_lab_machines
             SET folderId = ?, name = ?, code = ?, updatedBy = ?, updatedAt = GETDATE()
             WHERE id = ? AND isDeleted = 0`,
            [folderId, name, code, userId, id]
        );
        return this.getById(id);
    },

    async delete(id, userId) {
        await executeQuery(
            'UPDATE qa_lab_machines SET isDeleted = 1, updatedBy = ?, updatedAt = GETDATE() WHERE id = ? AND isDeleted = 0',
            [userId, id]
        );
    },
};
