/**
 * Plants Master Model & Data Access
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 */

import { query } from '../../db/requisition/db.js';
export const PlantModel = {
    /**
     * Retrieve all active plants, ordered so that the default plant appears first.
     */
    async getAll() {
        const sqlText = `
            SELECT 
                id,
                code,
                name,
                is_default,
                default_requisition_type,
                is_active,
                created_at,
                updated_at
            FROM plants
            WHERE is_active = 1
            ORDER BY is_default DESC, name ASC;
        `;
        const result = await query(sqlText);
        return result.recordset || [];
    },

    /**
     * Retrieve the designated default plant (e.g. Bawal).
     */
    async getDefault() {
        const sqlText = `
            SELECT TOP 1
                id,
                code,
                name,
                is_default,
                default_requisition_type,
                is_active,
                created_at,
                updated_at
            FROM plants
            WHERE is_default = 1 AND is_active = 1;
        `;
        const result = await query(sqlText);
        if (result.recordset && result.recordset.length > 0) {
            return result.recordset[0];
        }
        // Fallback to first active plant if none explicitly marked default
        const fallback = await query(`SELECT TOP 1 * FROM plants WHERE is_active = 1 ORDER BY id ASC;`);
        return fallback.recordset && fallback.recordset.length > 0 ? fallback.recordset[0] : null;
    },

    /**
     * Retrieve plant by ID.
     */
    async getById(id) {
        const sqlText = `SELECT * FROM plants WHERE id = @id;`;
        const result = await query(sqlText, { id });
        return result.recordset && result.recordset.length > 0 ? result.recordset[0] : null;
    },

    /**
     * Retrieve plant by Code (e.g. 'BAWAL').
     */
    async getByCode(code) {
        const sqlText = `SELECT * FROM plants WHERE UPPER(code) = UPPER(@code);`;
        const result = await query(sqlText, { code });
        return result.recordset && result.recordset.length > 0 ? result.recordset[0] : null;
    },

    /**
     * Create a new plant.
     */
    async create({ code, name, is_default = 0, default_requisition_type = 'General Test Requisition' }) {
        if (is_default) {
            // Clear other defaults
            await query(`UPDATE plants SET is_default = 0;`);
        }

        const sqlText = `
            INSERT INTO plants (code, name, is_default, default_requisition_type, is_active, created_at, updated_at)
            VALUES (@code, @name, @is_default, @default_requisition_type, 1, GETDATE(), GETDATE());

            SELECT SCOPE_IDENTITY() AS newId;
        `;

        const result = await query(sqlText, {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            is_default: is_default ? 1 : 0,
            default_requisition_type,
        });

        const newId = result.recordset && result.recordset[0] ? result.recordset[0].newId : null;
        return await this.getById(newId);
    },

    /**
     * Update plant details.
     */
    async update(id, { name, is_default, default_requisition_type, is_active }) {
        const existing = await this.getById(id);
        if (!existing) return null;

        if (is_default) {
            await query(`UPDATE plants SET is_default = 0 WHERE id <> @id;`, { id });
        }

        const sqlText = `
            UPDATE plants
            SET 
                name = @name,
                is_default = @is_default,
                default_requisition_type = @default_requisition_type,
                is_active = @is_active,
                updated_at = GETDATE()
            WHERE id = @id;
        `;

        await query(sqlText, {
            id,
            name: name !== undefined ? name.trim() : existing.name,
            is_default: is_default !== undefined ? (is_default ? 1 : 0) : existing.is_default,
            default_requisition_type: default_requisition_type || existing.default_requisition_type,
            is_active: is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        });

        return await this.getById(id);
    },

    /**
     * Soft delete / deactivate plant.
     */
    async delete(id) {
        const existing = await this.getById(id);
        if (!existing) return false;

        await query(`UPDATE plants SET is_active = 0, updated_at = GETDATE() WHERE id = @id;`, { id });
        return true;
    }
};

export default PlantModel;

