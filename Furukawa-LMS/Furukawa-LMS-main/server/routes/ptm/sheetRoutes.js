import express from 'express';
import { getSheet, saveSheet, getSheetDeliverable, updateSheetDeliverable } from '../../controllers/ptm/sheetController.js';

const router = express.Router();

router.get('/:key/deliverable', getSheetDeliverable);
router.patch('/:key/deliverable', updateSheetDeliverable);
router.get('/:key', getSheet);
router.put('/:key', saveSheet);

export default router;

