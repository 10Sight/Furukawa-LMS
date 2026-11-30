import express from 'express';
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
router.delete('/:id', deleteEventTest);

export default router;

