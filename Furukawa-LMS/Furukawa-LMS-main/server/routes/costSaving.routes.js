import { Router } from "express";
import verifyJWT from "../middlewares/auth.middleware.js";
import {
  getCarryForwardPlan,
  createCarryForwardYear,
  deleteCarryForwardYear,
  getYearlyPlans,
  createYearlyPlan,
  deleteYearlyPlan,
  getPlanSheet,
  addProjectToPlan,
  addRowToProject,
  updateRow,
  deleteRow,
  carryForwardRow,
  updateCarryForwardRow,
  deleteCarryForwardRow,
  getSummary,
  saveSummaryRemark,
  getProjectStatus,
  getTargets,
} from "../controllers/costSaving.controller.js";

const router = Router();

router.use(verifyJWT);

router.get("/targets", getTargets);
router.get("/project-status", getProjectStatus);
router.get("/summary", getSummary);
router.put("/summary/remarks", saveSummaryRemark);

router.get("/carry-forward", getCarryForwardPlan);
router.post("/carry-forward/new-year", createCarryForwardYear);
router.delete("/carry-forward/year", deleteCarryForwardYear);
router.patch("/carry-forward/rows/:id", updateCarryForwardRow);
router.delete("/carry-forward/rows/:id", deleteCarryForwardRow);

router.get("/plans", getYearlyPlans);
router.post("/plans", createYearlyPlan);
router.delete("/plans/:planId", deleteYearlyPlan);

router.get("/plans/:planId/sheet", getPlanSheet);
router.post("/plans/:planId/projects", addProjectToPlan);

router.post("/projects/:projectId/rows", addRowToProject);
router.patch("/rows/:rowId", updateRow);
router.delete("/rows/:rowId", deleteRow);
router.post("/rows/:rowId/carry-forward", carryForwardRow);

export default router;
