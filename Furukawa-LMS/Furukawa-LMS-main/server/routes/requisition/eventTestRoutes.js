import express from 'express';
import verifyJWT from '../../middlewares/auth.middleware.js';
import {
    getEventTests,
    getEventTestById,
    createEventTest,
    updateEventTest,
    deleteEventTest,
} from '../../controllers/requisition/eventTestController.js';

const router = express.Router();

router.get('/', getEventTests);
router.get('/:id', getEventTestById);
router.post('/', createEventTest);
router.put('/:id', updateEventTest);
router.delete('/:id', verifyJWT, deleteEventTest);

export default router;

