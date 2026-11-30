import express from 'express';
import {
    getGeneralTests,
    getGeneralTestById,
    createGeneralTest,
    updateGeneralTest,
    deleteGeneralTest,
} from '../../controllers/requisition/generalTestController.js';

const router = express.Router();

router.get('/', getGeneralTests);
router.get('/:id', getGeneralTestById);
router.post('/', createGeneralTest);
router.put('/:id', updateGeneralTest);
router.delete('/:id', deleteGeneralTest);

export default router;

