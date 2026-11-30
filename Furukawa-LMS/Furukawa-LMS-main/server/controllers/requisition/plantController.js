/**
 * Plant Master Controller
 * Project: Reinforce Healthcare Services / FME Test Requisition System
 */

import { PlantModel } from '../../models/requisition/plantModel.js';

export const getPlants = async (req, res) => {
    try {
        const plants = await PlantModel.getAll();
        const defaultPlant = plants.find((p) => p.is_default) || plants[0] || null;

        res.json({
            success: true,
            count: plants.length,
            defaultPlant,
            data: plants,
        });
    } catch (error) {
        console.error('[PlantController.getPlants Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve plants.',
            error: error.message,
        });
    }
};

export const getDefaultPlant = async (req, res) => {
    try {
        const defaultPlant = await PlantModel.getDefault();
        if (!defaultPlant) {
            return res.status(404).json({
                success: false,
                message: 'No default plant configured.',
            });
        }
        res.json({
            success: true,
            data: defaultPlant,
        });
    } catch (error) {
        console.error('[PlantController.getDefaultPlant Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve default plant.',
            error: error.message,
        });
    }
};

export const getPlantById = async (req, res) => {
    try {
        const plant = await PlantModel.getById(req.params.id);
        if (!plant) {
            return res.status(404).json({
                success: false,
                message: `Plant with ID ${req.params.id} not found.`,
            });
        }
        res.json({
            success: true,
            data: plant,
        });
    } catch (error) {
        console.error('[PlantController.getPlantById Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve plant.',
            error: error.message,
        });
    }
};

export const createPlant = async (req, res) => {
    try {
        const { code, name, is_default, default_requisition_type } = req.body;
        if (!code || !name) {
            return res.status(400).json({
                success: false,
                message: 'Both plant code and plant name are required.',
            });
        }

        const plant = await PlantModel.create({
            code,
            name,
            is_default: Boolean(is_default),
            default_requisition_type: default_requisition_type || 'General Test Requisition',
        });

        res.status(201).json({
            success: true,
            message: `Plant "${plant.name}" created successfully.`,
            data: plant,
        });
    } catch (error) {
        console.error('[PlantController.createPlant Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create plant.',
            error: error.message,
        });
    }
};

export const updatePlant = async (req, res) => {
    try {
        const plant = await PlantModel.update(req.params.id, req.body);
        if (!plant) {
            return res.status(404).json({
                success: false,
                message: `Plant with ID ${req.params.id} not found.`,
            });
        }
        res.json({
            success: true,
            message: `Plant "${plant.name}" updated successfully.`,
            data: plant,
        });
    } catch (error) {
        console.error('[PlantController.updatePlant Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update plant.',
            error: error.message,
        });
    }
};

export const deletePlant = async (req, res) => {
    try {
        const success = await PlantModel.delete(req.params.id);
        if (!success) {
            return res.status(404).json({
                success: false,
                message: `Plant with ID ${req.params.id} not found.`,
            });
        }
        res.json({
            success: true,
            message: 'Plant deactivated successfully.',
        });
    } catch (error) {
        console.error('[PlantController.deletePlant Error]:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete plant.',
            error: error.message,
        });
    }
};

