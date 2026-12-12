import { Router } from "express";
import verifyJWT from "../../middlewares/auth.middleware.js";
import {
  getDocuments,
  upsertDocument,
  getRevisions,
  submitRevision,
  approveRevision,
  updateRevisionStep,
  rejectRevision,
  getCheckSheets,
  createCheckSheet,
  updateCheckSheet,
  getAuditorPlanEntries,
  upsertAuditorPlanEntry,
  getAuditorPlanActuals,
  getNcSheets,
  createNcSheet,
  updateNcSheet,
  deleteNcSheet,
  getNcRows,
  createNcRow,
  updateNcRow,
  deleteNcRow,
} from "../../controllers/processAudit/processAudit.controller.js";

const router = Router();

router.use(verifyJWT);

// Documents & Old Archives
router.get("/documents", getDocuments);
router.put("/documents/:docKey", upsertDocument);

// Revisions (Procedure Audit, Auditor List, Auditor Plan, Process Audit Check Sheet)
router.get("/revisions", getRevisions);
router.post("/revisions/submit", submitRevision);
router.patch("/revisions/:id/step", updateRevisionStep);
router.post("/revisions/:id/approve", approveRevision);
router.post("/revisions/:id/reject", rejectRevision);

// Process Audit Check Sheets
router.get("/check-sheets", getCheckSheets);
router.post("/check-sheets", createCheckSheet);
router.put("/check-sheets/:sheetUid", updateCheckSheet);

// Auditor Plan & Actuals
router.get("/auditor-plan/entries", getAuditorPlanEntries);
router.put("/auditor-plan/entries/:entryKey", upsertAuditorPlanEntry);
router.get("/auditor-plan/actuals", getAuditorPlanActuals);

// NC-List
router.get("/nc-sheets", getNcSheets);
router.post("/nc-sheets", createNcSheet);
router.put("/nc-sheets/:sheetUid", updateNcSheet);
router.delete("/nc-sheets/:sheetUid", deleteNcSheet);
router.get("/nc-rows", getNcRows);
router.post("/nc-rows", createNcRow);
router.patch("/nc-rows/:rowUid", updateNcRow);
router.delete("/nc-rows/:rowUid", deleteNcRow);

export default router;
