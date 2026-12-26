/**
 * Event Test Requisitions Controller
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 * Form: Requisition slip for QA Lab
 */

import { EventTestModel } from '../../models/requisition/eventTestModel.js';
import { hasRequisitionAdminAuthority } from '../../models/requisition/approvalHelpers.js';
import { createRowMachineHandler } from './rowMachineHandler.js';
import { poolPromise } from '../../db/connectDB.js';
import {
    listLocalRequisitions,
    getLocalRequisitionById,
    createLocalRequisition,
    updateLocalRequisition,
    deleteLocalRequisition,
} from '../../db/requisition/requisitionLocalStore.js';

export const getEventTests = async (req, res) => {
    try {
        const { plant_id, plant_name, plant, department, search, status } = req.query;
        const effectivePlantName = plant_name || plant;
        const dbPool = await poolPromise;
        const records = !dbPool
            ? listLocalRequisitions('event', { plant_name: effectivePlantName, department, search, status })
            : await EventTestModel.getAll({
                plant_id,
                plant_name: effectivePlantName,
                department,
                search,
                status,
            });

        res.json({
            success: true,
            requisitionType: 'Event Test Requisition',
            count: records.length,
            data: records,
        });
    } catch (error) {
        console.error('[EventTestController.getEventTests Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve Event Test Requisitions.',
            error: error.message,
        });
    }
};

export const getEventTestById = async (req, res) => {
    try {
        const dbPool = await poolPromise;
        const record = !dbPool
            ? getLocalRequisitionById('event', req.params.id)
            : await EventTestModel.getById(req.params.id);
        if (!record) {
            return res.status(404).json({
                success: false,
                message: `Event Test Requisition with ID ${req.params.id} not found.`,
            });
        }
        res.json({
            success: true,
            data: record,
        });
    } catch (error) {
        console.error('[EventTestController.getEventTestById Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve Event Test Requisition.',
            error: error.message,
        });
    }
};

export const createEventTest = async (req, res) => {
    try {
        const data = req.body;
        if (!data.requisition_name && !data.requisitionName && !data.topic) {
            return res.status(400).json({
                success: false,
                message: 'Requisition name / topic is required.',
            });
        }

        const dbPool = await poolPromise;
        const created = !dbPool
            ? createLocalRequisition('event', data)
            : await EventTestModel.create(data);
        res.status(201).json({
            success: true,
            message: `Event Test Requisition "${created.requisition_name}" created successfully.`,
            data: created,
        });
    } catch (error) {
        console.error('[EventTestController.createEventTest Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create Event Test Requisition.',
            error: error.message,
        });
    }
};

export const updateEventTest = async (req, res) => {
    try {
        const dbPool = await poolPromise;
        const updated = !dbPool
            ? updateLocalRequisition('event', req.params.id, req.body)
            : await EventTestModel.update(req.params.id, req.body);
        if (updated?.blockedComplete) {
            return res.status(403).json({
                success: false,
                message: 'Completed checksheet cannot be modified.',
            });
        }
        if (!updated) {
            return res.status(404).json({
                success: false,
                message: `Event Test Requisition with ID ${req.params.id} not found.`,
            });
        }
        res.json({
            success: true,
            message: `Event Test Requisition "${updated.requisition_name}" updated successfully.`,
            data: updated,
        });
    } catch (error) {
        console.error('[EventTestController.updateEventTest Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update Event Test Requisition.',
            error: error.message,
        });
    }
};

export const deleteEventTest = async (req, res) => {
    try {
        if (!hasRequisitionAdminAuthority(req.user)) {
            return res.status(403).json({
                success: false,
                message: 'Only admins can delete a checksheet.',
            });
        }
        const deletedBy = req.body?.deleted_by || req.query.deleted_by || 'System';
        const success = !(await poolPromise)
            ? deleteLocalRequisition('event', req.params.id)
            : await EventTestModel.delete(req.params.id, deletedBy);
        if (success?.blockedComplete) {
            return res.status(403).json({
                success: false,
                message: 'Completed checksheet cannot be deleted.',
            });
        }
        if (!success) {
            return res.status(404).json({
                success: false,
                message: `Event Test Requisition with ID ${req.params.id} not found.`,
            });
        }
        res.json({
            success: true,
            message: 'Event Test Requisition deleted successfully.',
        });
    } catch (error) {
        console.error('[EventTestController.deleteEventTest Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete Event Test Requisition.',
            error: error.message,
        });
    }
};

/** PATCH /event-tests/:id/rows/:sNo/machine { machineName }: keeps a booked machine without submitting the sheet. */
export const addEventTestRowMachine = createRowMachineHandler('event', EventTestModel);
