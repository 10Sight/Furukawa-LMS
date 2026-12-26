import express from 'express';
import verifyJWT from '../../middlewares/auth.middleware.js';
import {
    MACHINE_LAB_COMPLETE,
    MACHINE_LAB_MANAGE,
    requireDatabase,
    requirePermission,
} from '../../controllers/requisition/machineLabHelpers.js';
import {
    getMachineFolders,
    createMachineFolder,
    updateMachineFolder,
    deleteMachineFolder,
} from '../../controllers/requisition/machineFolderController.js';
import {
    getMachines,
    getMachineById,
    createMachine,
    updateMachine,
    deleteMachine,
} from '../../controllers/requisition/machineController.js';
import {
    getMachineAvailability,
    createMachineBooking,
    cancelMachineBookings,
    completeMachineBooking,
    reopenMachineBooking,
    getMachineLog,
    getRequisitionBookings,
} from '../../controllers/requisition/machineBookingController.js';

const router = express.Router();
const canManage = requirePermission(MACHINE_LAB_MANAGE);
const canComplete = requirePermission(MACHINE_LAB_COMPLETE);

router.use(verifyJWT, requireDatabase);

router.get('/folders', getMachineFolders);
router.post('/folders', canManage, createMachineFolder);
router.put('/folders/:id', canManage, updateMachineFolder);
router.delete('/folders/:id', canManage, deleteMachineFolder);

router.get('/machines', getMachines);
router.get('/machines/:id', getMachineById);
router.post('/machines', canManage, createMachine);
router.put('/machines/:id', canManage, updateMachine);
router.delete('/machines/:id', canManage, deleteMachine);

router.get('/machines/:id/availability', getMachineAvailability);
router.get('/machines/:id/log', getMachineLog);
router.post('/machines/:id/bookings', createMachineBooking);
router.post('/machines/:id/bookings/cancel', cancelMachineBookings);

router.get('/bookings', getRequisitionBookings);
router.patch('/bookings/:id/complete', canComplete, completeMachineBooking);
router.patch('/bookings/:id/reopen', canComplete, reopenMachineBooking);

export default router;
