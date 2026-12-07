import express from 'express';
import { getAllPTM, createPTM, updatePTM, deletePTM, getPTMRecycleBin, restorePTM, permanentDeletePTM } from '../../controllers/ptm/ptmController.js';
import { sendPtmEmail, getPtmDefaultMails, savePtmDefaultMails } from '../../controllers/ptm/ptmEmailController.js';
import templateRoutes from './templateRoutes.js';

const router = express.Router();

router.get('/', getAllPTM);
router.post('/', createPTM);

router.post('/send-email', sendPtmEmail);
router.get('/default-mails', getPtmDefaultMails);
router.put('/default-mails', savePtmDefaultMails);

router.get('/recycle-bin', getPTMRecycleBin);
router.use('/templates', templateRoutes);

router.post('/:id/restore', restorePTM);
router.delete('/:id/permanent', permanentDeletePTM);
router.put('/:id', updatePTM);
router.delete('/:id', deletePTM);

export default router;

