import express from 'express';
import verifyJWT from '../../middlewares/auth.middleware.js';
import {
    getGeneralTests,
    getGeneralTestById,
    createGeneralTest,
    updateGeneralTest,
    deleteGeneralTest,
    addGeneralTestRowMachine,
} from '../../controllers/requisition/generalTestController.js';

const router = express.Router();

router.use(verifyJWT);

router.get('/', getGeneralTests);
router.get('/:id', getGeneralTestById);
router.post('/', createGeneralTest);
router.put('/:id', updateGeneralTest);
router.patch('/:id/rows/:sNo/machine', addGeneralTestRowMachine);
router.delete('/:id', deleteGeneralTest);

export default router;

