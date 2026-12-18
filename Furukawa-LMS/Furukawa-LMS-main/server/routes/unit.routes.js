import { Router } from "express";
import verifyJWT from "../middlewares/auth.middleware.js";
import { requireSuperAdmin } from "../middlewares/requireSuperAdmin.middleware.js";
import {
    getUnits,
    getUnitOptions,
    getUnitDetail,
    createUnit,
    updateUnit,
    setUnitStatus,
    deleteUnit,
    moveDepartmentToUnit,
    transferUserToUnit,
} from "../controllers/unit.controller.js";

const router = Router();

// Any logged-in user: their own unit (SuperAdmin: every active unit). Must stay above "/:id".
router.get("/options", verifyJWT, getUnitOptions);

// Everything else is SuperAdmin only. ADMIN and custom roles get 403.
router.use(verifyJWT, requireSuperAdmin);

router.get("/", getUnits);
router.post("/", createUnit);
router.get("/:id", getUnitDetail);
router.patch("/:id", updateUnit);
router.patch("/:id/status", setUnitStatus);
router.delete("/:id", deleteUnit);
router.post("/:id/departments/:departmentId/move", moveDepartmentToUnit);
router.patch("/:id/users/:userId", transferUserToUnit);

export default router;
