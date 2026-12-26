import express from 'express';
import verifyJWT from '../../middlewares/auth.middleware.js';
import {
    getEventTests,
    getEventTestById,
    createEventTest,
    updateEventTest,
    deleteEventTest,
    addEventTestRowMachine,
} from '../../controllers/requisition/eventTestController.js';

const router = express.Router();

router.use(verifyJWT);

router.get('/', getEventTests);
router.get('/:id', getEventTestById);
router.post('/', createEventTest);
router.put('/:id', updateEventTest);
router.patch('/:id/rows/:sNo/machine', addEventTestRowMachine);
router.delete('/:id', deleteEventTest);

export default router;

