import express from 'express';
import {
    getPlants,
    getDefaultPlant,
    getPlantById,
    createPlant,
    updatePlant,
    deletePlant,
} from '../../controllers/requisition/plantController.js';

const router = express.Router();

router.get('/', getPlants);
router.get('/default', getDefaultPlant);
router.get('/:id', getPlantById);
router.post('/', createPlant);
router.put('/:id', updatePlant);
router.delete('/:id', deletePlant);

export default router;

