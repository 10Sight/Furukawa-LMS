import express from 'express';
import verifyJWT from '../../middlewares/auth.middleware.js';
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
router.delete('/:id', verifyJWT, deleteGeneralTest);

export default router;

