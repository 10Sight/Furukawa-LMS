/**
 * Event Test Requisitions Controller
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 * Form: Requisition slip for QA Lab
 */

import { EventTestModel } from '../../models/requisition/eventTestModel.js';

export const getEventTests = async (req, res) => {
    try {
        const { plant_id, plant_name, department, search, status } = req.query;
        const records = await EventTestModel.getAll({
            plant_id,
            plant_name,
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
        const record = await EventTestModel.getById(req.params.id);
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
        if (!data.requisition_name && !data.topic) {
            return res.status(400).json({
                success: false,
                message: 'Requisition name / topic is required.',
            });
        }

        const created = await EventTestModel.create(data);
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
        const updated = await EventTestModel.update(req.params.id, req.body);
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
        const deletedBy = req.body.deleted_by || req.query.deleted_by || 'System';
        const success = await EventTestModel.delete(req.params.id, deletedBy);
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

