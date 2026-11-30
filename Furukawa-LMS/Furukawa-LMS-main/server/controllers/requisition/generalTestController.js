/**
 * General Test Requisitions Controller
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 * Schema Table: dbo.general_test_requisitions
 * Form: Q.A. LAB REQUISITION SLIP
 */

import { GeneralTestModel } from '../../models/requisition/generalTestModel.js';

/**
 * GET /api/general-tests
 * Listing endpoint with pagination and query filters:
 *  - Plant filter: Defaults to "Bawal" (Image 1 dropdown)
 *  - Requisition Type filter: Defaults to "General Test Requisition" (Image 1 tab)
 *  - Supports pagination (page, limit), search, department, and status filters.
 */
export const getGeneralTests = async (req, res) => {
    try {
        const {
            plant = 'Bawal',
            requisitionType = 'General Test Requisition',
            department,
            search,
            status,
            page = 1,
            limit = 10,
        } = req.query;

        const result = await GeneralTestModel.getPaginated({
            plant,
            requisitionType,
            department,
            search,
            status,
            page,
            limit,
        });

        res.json({
            success: true,
            message: 'General Test Requisitions retrieved successfully.',
            appliedFilters: result.appliedFilters,
            pagination: result.pagination,
            count: result.items.length,
            data: result.items,
        });
    } catch (error) {
        console.error('[GeneralTestController.getGeneralTests Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve General Test Requisitions.',
            error: error.message,
        });
    }
};

/**
 * GET /api/general-tests/:id
 * Detail endpoint to fetch a specific requisition form when an action button is clicked (Image 2).
 * Returns complete form header, slip metadata, and test line items (general_test_rows).
 */
export const getGeneralTestById = async (req, res) => {
    try {
        const { id } = req.params;
        const record = await GeneralTestModel.getById(id);

        if (!record) {
            return res.status(404).json({
                success: false,
                message: `General Test Requisition with ID "${id}" was not found.`,
            });
        }

        res.json({
            success: true,
            message: 'Requisition form details retrieved successfully.',
            data: record,
        });
    } catch (error) {
        console.error('[GeneralTestController.getGeneralTestById Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve General Test Requisition form details.',
            error: error.message,
        });
    }
};

/**
 * POST /api/general-tests
 * Create a new General Test Requisition (supports modal create from Image 3 and full slip create).
 */
export const createGeneralTest = async (req, res) => {
    try {
        const payload = req.body;

        const title = payload.requisitionName || payload.requisition_name || payload.topic;
        if (!title || String(title).trim() === '') {
            return res.status(400).json({
                success: false,
                message: 'Requisition details / topic is required.',
            });
        }

        const created = await GeneralTestModel.create(payload);

        res.status(201).json({
            success: true,
            message: `General Test Requisition "${created.requisitionName}" created successfully.`,
            data: created,
        });
    } catch (error) {
        console.error('[GeneralTestController.createGeneralTest Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create General Test Requisition.',
            error: error.message,
        });
    }
};

/**
 * PUT /api/general-tests/:id
 * Update an existing General Test Requisition and its test rows.
 */
export const updateGeneralTest = async (req, res) => {
    try {
        const { id } = req.params;
        const updated = await GeneralTestModel.update(id, req.body);

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: `General Test Requisition with ID "${id}" was not found.`,
            });
        }

        res.json({
            success: true,
            message: `General Test Requisition "${updated.requisitionName}" updated successfully.`,
            data: updated,
        });
    } catch (error) {
        console.error('[GeneralTestController.updateGeneralTest Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update General Test Requisition.',
            error: error.message,
        });
    }
};

/**
 * DELETE /api/general-tests/:id
 * Delete a General Test Requisition and its associated test rows.
 */
export const deleteGeneralTest = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedBy = req.body?.deletedBy || req.query?.deletedBy || 'System';

        const success = await GeneralTestModel.delete(id, deletedBy);
        if (!success) {
            return res.status(404).json({
                success: false,
                message: `General Test Requisition with ID "${id}" was not found.`,
            });
        }

        res.json({
            success: true,
            message: `General Test Requisition with ID "${id}" deleted successfully.`,
        });
    } catch (error) {
        console.error('[GeneralTestController.deleteGeneralTest Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete General Test Requisition.',
            error: error.message,
        });
    }
};
