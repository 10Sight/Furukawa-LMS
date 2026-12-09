import { Router } from "express";
import verifyJWT from "../middlewares/auth.middleware.js";
import {
  getCarryForwardPlan,
  getYearlyPlans,
  createYearlyPlan,
  deleteYearlyPlan,
  getPlanSheet,
  addProjectToPlan,
  addRowToProject,
  updateRow,
  deleteRow,
} from "../controllers/costSaving.controller.js";

const router = Router();

router.use(verifyJWT);

router.get("/carry-forward", getCarryForwardPlan);
router.get("/plans", getYearlyPlans);
router.post("/plans", createYearlyPlan);
router.delete("/plans/:planId", deleteYearlyPlan);

router.get("/plans/:planId/sheet", getPlanSheet);
router.post("/plans/:planId/projects", addProjectToPlan);

router.post("/projects/:projectId/rows", addRowToProject);
router.patch("/rows/:rowId", updateRow);
router.delete("/rows/:rowId", deleteRow);

export default router;
