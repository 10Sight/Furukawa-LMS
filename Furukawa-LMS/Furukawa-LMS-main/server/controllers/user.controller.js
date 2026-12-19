import { executeQuery } from "../db/mssqlHelper.js";
import { poolPromise } from "../db/connectDB.js";
import { createLocalUser, listLocalUsers, deriveRoleFlags, findLocalUserById, updateLocalUser, attachLocalCustomRole } from "../db/localUserStore.js";

import CourseLevelConfig from "../models/courseLevelConfig.model.js";
import Department from "../models/department.model.js";
import validator from "validator";
import { hasPermission } from "../middlewares/roleAuth.middleware.js";
import { SYSTEM_PERMISSIONS } from "./rolesPermissions.controller.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { saveToLocal, deleteFromLocal } from "../utils/fileStorage.util.js";
import { AvailableUserRoles, AvailableUnits } from "../constants.js";
import logAudit from "../utils/auditLogger.js";
import sendMail from "../utils/mail.util.js";
import { generateWelcomeEmail } from "../utils/emailTemplates.js";
import ENV from "../configs/env.config.js";
import logger from "../logger/winston.logger.js";
import { formatLocalDate } from "../utils/istDate.util.js";
import { buildStatusHistoryEntry, getUpdatedStatusHistory, resolveRejoiningDate } from "../utils/statusHistory.js";
import { getDesignationShutterExclusionCondition } from "../utils/userEligibility.js";
import { prepareManpowerUser, isUserActiveForManpowerDate, getManpowerInactiveReason } from "../utils/manpowerLifecycle.js";
import { normalizeEvaluationDate } from "../utils/skillMatrix.util.js";
import DojoStageHistory from "../models/dojoStagHistory.model.js";
import { assertJoiningNotAfterLeaving, getJoiningLeavingDateError } from "../utils/dateValidation.js";
import {
  assertEmployeeFields,
  getEmployeeUpdateError,
  normalizePhoneNumber,
  normalizeGender,
  parseEmployeeStatus,
  normalizeEmpId,
  isValidPhoneNumber,
} from "../utils/employeeFields.js";
import { assertEmpIdAvailable } from "../utils/employeeLookup.js";
import { resolveActiveContractor } from "../utils/contractorLookup.js";
import { resolveUserUnit, findUnitByKey, legacyUnitText, getDepartmentUnitId } from "../utils/unitRegistry.js";
import { isSuperAdmin, isUnitIsolationEnforced, resolveWriteUnitId, assertDepartmentInScope } from "../utils/unitScope.util.js";

// Kept in sync with LEAVING_REASONS in admin/src/pages/Admin/DojoHiring.jsx.
// A "reasonOfLeaving" filter value of "Other" means "any custom reason not in this list".
const PREDEFINED_LEAVING_REASONS = [
  "Employee not response",
  "Exam",
  "Family Function",
  "Marriage",
  "Family Problem",
  "Festival",
  "Health Problem",
  "Join other company",
  "Indiscipline case",
];

// Helper to safely parse JSON
const parseJSON = (data, fallback = null) => {
  if (typeof data === 'string') {
    try { return JSON.parse(data); } catch (e) { return fallback; }
  }
  return data || fallback;
};

// Helper to safely parse arrays
const parseArray = (val) => {
  if (!val) return [];
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return val.split(',').map(item => item.trim()).filter(Boolean);
    }
  }
  if (Array.isArray(val)) return val;
  return [val];
};

// --- Helpers ---

// Cascades NULLs down the section -> line -> subSection -> station hierarchy (and the
// mirrored target* chain used for temporary users) on a plain object carrying those keys.
// Must run against the *effective* post-update state (i.e. after merging in any existing
// values for fields the caller isn't touching), not against a raw partial request body,
// otherwise a patch that only sends the parent field won't cascade to its children.
const applyHierarchyCascade = (obj) => {
  if (!obj.sectionId) {
    obj.lineId = null;
    if (Array.isArray(obj.lines)) obj.lines.length = 0;
  }
  if (!obj.lineId) {
    obj.subSectionId = null;
    if (Array.isArray(obj.subSections)) obj.subSections.length = 0;
  }
  if (!obj.subSectionId) {
    obj.stationId = null;
    if (Array.isArray(obj.stations)) obj.stations.length = 0;
  }

  if (!obj.targetSectionId) obj.targetLineId = null;
  if (!obj.targetLineId) obj.targetSubSectionId = null;
  if (!obj.targetSubSectionId) obj.targetStationId = null;
};

// Given a users-table row (singular *Id columns + JSON array columns), resolves every
// sub-section/line/section whose cached `users` list needs re-syncing after that user's
// assignment changes (e.g. on delete), including sub-sections reached only via a station.
const collectHierarchySyncTargets = async (userRow) => {
  const affectedSubSectionIds = new Set();
  const affectedLineIds = new Set();
  const affectedSectionIds = new Set();

  if (!userRow) return { affectedSubSectionIds, affectedLineIds, affectedSectionIds };

  const toIntArray = (val) => parseArray(val).map(id => parseInt(id)).filter(id => !isNaN(id));

  if (userRow.subSectionId) affectedSubSectionIds.add(parseInt(userRow.subSectionId));
  toIntArray(userRow.subSections).forEach(id => affectedSubSectionIds.add(id));
  if (userRow.lineId) affectedLineIds.add(parseInt(userRow.lineId));
  toIntArray(userRow.lines).forEach(id => affectedLineIds.add(id));
  if (userRow.sectionId) affectedSectionIds.add(parseInt(userRow.sectionId));
  toIntArray(userRow.sections).forEach(id => affectedSectionIds.add(id));

  const stationIds = toIntArray(userRow.stations);
  if (stationIds.length > 0) {
    const [machines] = await executeQuery(
      `SELECT DISTINCT subSectionId FROM machines WHERE id IN (${stationIds.join(',')})`
    );
    machines.forEach(m => { if (m.subSectionId) affectedSubSectionIds.add(m.subSectionId); });
  }

  return { affectedSubSectionIds, affectedLineIds, affectedSectionIds };
};

const syncHierarchyUserLists = async (subSectionIds, lineIds, sectionIds) => {
  try {
    const SubSection = (await import("../models/subSection.model.js")).default;
    const Line = (await import("../models/line.model.js")).default;
    const Section = (await import("../models/section.model.js")).default;

    for (const subSecId of subSectionIds) await SubSection.syncUserList(subSecId);
    for (const lineId of lineIds) await Line.syncUserList(lineId);
    for (const sectionId of sectionIds) await Section.syncUserList(sectionId);
  } catch (error) {
    console.error(`Failed to sync hierarchy user lists: ${error.message}`);
  }
};

// Merges hierarchy sync targets across a batch of removed/deactivated users, then syncs once.
const syncHierarchyForRows = async (userRows) => {
  const allSubSectionIds = new Set();
  const allLineIds = new Set();
  const allSectionIds = new Set();

  for (const row of userRows || []) {
    const { affectedSubSectionIds, affectedLineIds, affectedSectionIds } = await collectHierarchySyncTargets(row);
    affectedSubSectionIds.forEach(id => allSubSectionIds.add(id));
    affectedLineIds.forEach(id => allLineIds.add(id));
    affectedSectionIds.forEach(id => allSectionIds.add(id));
  }

  await syncHierarchyUserLists(allSubSectionIds, allLineIds, allSectionIds);
};

// Strips the given user ids out of every department's `students`/`instructor` JSON arrays.
// Called on both soft- and hard-delete so a "deleted" user disappears from department
// membership immediately, the same way it already drops out of sections/lines/sub_sections.
const removeUsersFromDepartmentAssignments = async (userIds) => {
  if (!userIds || userIds.length === 0) return;
  const idSet = new Set(userIds.map(String));

  try {
    const [departments] = await executeQuery("SELECT id, students, instructor FROM departments");
    for (const dept of departments) {
      let students = [];
      try { students = JSON.parse(dept.students || "[]"); } catch (e) { students = []; }
      if (!Array.isArray(students)) students = [];

      let instructors = [];
      try {
        const parsed = typeof dept.instructor === 'string' ? JSON.parse(dept.instructor) : dept.instructor;
        instructors = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
      } catch (e) {
        instructors = dept.instructor ? [dept.instructor] : [];
      }

      const cleanedStudents = students.filter(id => !idSet.has(String(id)));
      const cleanedInstructors = instructors.filter(id => !idSet.has(String(id)));

      if (cleanedStudents.length !== students.length || cleanedInstructors.length !== instructors.length) {
        await executeQuery(
          "UPDATE departments SET students = ?, instructor = ? WHERE id = ?",
          [JSON.stringify(cleanedStudents), JSON.stringify(cleanedInstructors), dept.id]
        );
      }
    }
  } catch (error) {
    console.error(`Failed to remove users from department assignments: ${error.message}`);
  }
};

const handleInstructorAssignments = async (userId, departmentIds) => {
  const [departments] = await executeQuery("SELECT * FROM departments");
  const userIdStr = String(userId);
  const targetDepartmentIds = (departmentIds || []).map(String);

  for (const dept of departments) {
    let instructors = [];
    try {
      instructors = typeof dept.instructor === 'string' ? JSON.parse(dept.instructor) : (dept.instructor || []);
      if (!Array.isArray(instructors)) instructors = [instructors].filter(Boolean);
    } catch (e) { instructors = []; }

    instructors = instructors.map(String);
    const originalInstructors = [...instructors];
    const isTarget = targetDepartmentIds.includes(String(dept.id));
    const isAssigned = instructors.includes(userIdStr);

    if (isTarget && !isAssigned) instructors.push(userIdStr);
    else if (!isTarget && isAssigned) instructors = instructors.filter(id => id !== userIdStr);

    if (JSON.stringify(originalInstructors.sort()) !== JSON.stringify(instructors.sort())) {
      await executeQuery("UPDATE departments SET instructor = ? WHERE id = ?", [JSON.stringify(instructors), dept.id]);
    }
  }
};

// Resolves department/section/line/sub-section for filtering (WHERE clauses reference
// ss_res/l_res/s_res/d). Kept separate from getHierarchyDisplayJoinSQL below so count-only
// queries (which never select a hierarchy display column) can skip the far more expensive
// display join — in particular the `ma` all-stations subquery (UNION ALL + FOR JSON PATH),
// which was previously being evaluated per row on every COUNT(*)/status-counts query too.
const getHierarchyFilterJoinSQL = `
  LEFT JOIN (SELECT id as subSectionId, name as subSectionName, lineId as ssLineId FROM sub_sections) ss_res
    ON ss_res.subSectionId = COALESCE(u.subSectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSubSectionId ELSE NULL END))
  LEFT JOIN (SELECT id as lineId, name as lineName, sectionId as lSectionId, department as lDeptId FROM [lines]) l_res
    ON l_res.lineId = COALESCE(u.lineId, (CASE WHEN u.isTemporary = 1 THEN u.targetLineId ELSE NULL END), ss_res.ssLineId)
  LEFT JOIN (SELECT id as sectionId, name as sectionName, departmentId as sDeptId FROM [sections]) s_res
    ON s_res.sectionId = COALESCE(u.sectionId, (CASE WHEN u.isTemporary = 1 THEN u.targetSectionId ELSE NULL END), l_res.lSectionId)
  LEFT JOIN (SELECT id, name as deptName, instructor as deptInstructor FROM departments) d
    ON d.id = COALESCE(u.departmentId, (CASE WHEN u.isTemporary = 1 THEN u.targetDeptId ELSE NULL END), s_res.sDeptId, l_res.lDeptId)
       OR (u.departmentId IS NULL AND u.targetDeptId IS NULL AND (u.department = d.deptName OR TRY_CAST(u.department AS INT) = d.id))
`;

// Station name, contractor name, and the full all-stations assignment list — only ever
// selected for display, never referenced in a WHERE clause. Must be appended after
// getHierarchyFilterJoinSQL since the `ma` subquery below reads s_res/d from it.
const getHierarchyDisplayJoinSQL = `
  LEFT JOIN (SELECT id, name as stationName FROM machines) st
    ON st.id = COALESCE(u.stationId, (CASE WHEN u.isTemporary = 1 THEN u.targetStationId ELSE NULL END))
  LEFT JOIN (SELECT id, name as contractorName FROM contractors) c_res
    ON c_res.id = u.contractorId
  OUTER APPLY (
    SELECT
        (SELECT
             data.machineId, data.stationName,
             data.subSectionId, data.subSectionName,
             data.lineId, data.lineName,
             data.sectionId, data.sectionName,
             data.departmentId, data.deptName,
             data.assigned_at
         FROM (
            -- Current Primary Station
            SELECT
                m2.id as machineId, m2.name as stationName,
                ss2.id as subSectionId, ss2.name as subSectionName,
                l2.id as lineId, l2.name as lineName,
                COALESCE(s_res.sectionId, s2.id) as sectionId,
                COALESCE(s_res.sectionName, s2.name) as sectionName,
                COALESCE(d.id, d2.id) as departmentId,
                COALESCE(d.deptName, d2.name) as deptName,
                u.updatedAt as assigned_at
            FROM machines m2
            LEFT JOIN sub_sections ss2 ON m2.subSectionId = ss2.id
            LEFT JOIN [lines] l2 ON ss2.lineId = l2.id
            LEFT JOIN [sections] s2 ON l2.sectionId = s2.id
            LEFT JOIN departments d2 ON s2.departmentId = d2.id
            WHERE m2.id = u.stationId AND u.stationId IS NOT NULL

            UNION ALL

            -- Junction Table Assignments (Secondary stations)
            -- For secondary stations, we stick to the machine's actual hierarchy
            SELECT
                m.id as machineId, m.name as stationName,
                ss.id as subSectionId, ss.name as subSectionName,
                l.id as lineId, l.name as lineName,
                s.id as sectionId, s.name as sectionName,
                d_inner.id as departmentId, d_inner.name as deptName,
                ma.assigned_at
            FROM machine_assignments ma
            JOIN machines m ON ma.machine_id = m.id
            LEFT JOIN sub_sections ss ON m.subSectionId = ss.id
            LEFT JOIN [lines] l ON ss.lineId = l.id
            LEFT JOIN [sections] s ON l.sectionId = s.id
            LEFT JOIN departments d_inner ON s.departmentId = d_inner.id
            WHERE ma.user_id = u.id
            -- Avoid duplicates if the stationId is already the primary
            AND NOT (m.id = u.stationId AND u.stationId IS NOT NULL)
         ) data
         ORDER BY data.assigned_at ASC
         FOR JSON PATH) as assignments
  ) ma
`;

// Full join graph, kept for call sites that always need both filtering and display columns
// and haven't been split into the two pieces above individually.
const getHierarchyJoinSQL = `${getHierarchyFilterJoinSQL}${getHierarchyDisplayJoinSQL}`;

const sanitize = (val) => (val && val !== "N/A" && val.toLowerCase() !== "none") ? val : null;

export const formatUser = (u) => {
  const assignments = parseJSON(u.assignments, []);
  const currentSkill = parseJSON(u.currentSkill, {});
  const lastEvalDocData = u.lastEvalDocData !== undefined ? parseJSON(u.lastEvalDocData, {}) : null;

  // Resolve TRUE primary level: Check against sub-section ID since currentSkill is keyed by subSectionId
  let resolvedPrimaryLevel = null;
  const subSecId = u.subSectionId || u.targetSubSectionId;
  if (subSecId && currentSkill[subSecId]) {
    resolvedPrimaryLevel = currentSkill[subSecId];
  } else {
    resolvedPrimaryLevel = u.currentLevel || null;
  }

  let marksPercent;
  if (u.quizScore !== null && u.quizScore !== undefined && u.quizQuestions) {
    try {
      const questions = parseJSON(u.quizQuestions, []);
      const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0) || 1;
      marksPercent = `${Math.round((u.quizScore / totalMarks) * 100)}%`;
    } catch (e) {
      console.error("Error calculating marks in formatUser:", e);
    }
  }

  const formatted = {
    ...u,
    _id: u.id,
    expectedHandover: u.expectedHandover instanceof Date
      ? formatLocalDate(u.expectedHandover)
      : (u.expectedHandover || null),
    ...(u.actualHandoverDate !== undefined ? {
      handoverDate: u.actualHandoverDate instanceof Date
        ? formatLocalDate(u.actualHandoverDate)
        : (u.actualHandoverDate || null),
    } : {}),
    ...(marksPercent !== undefined ? { marks: marksPercent } : {}),
    contractor: u.contractorName || u.contractor || "",
    avatar: parseJSON(u.avatar),
    assignments,
    departments: parseJSON(u.departments, []),
    stations: parseJSON(u.stations, []),
    sections: parseJSON(u.sections, []),
    lines: parseJSON(u.lines, []),
    subSections: parseJSON(u.subSections, []),
    primaryStationName: u.stationName || sanitize(u.stationNo) || "No Station",
    primaryLevel: resolvedPrimaryLevel,
    allStations: assignments?.length > 0
      ? assignments.map(a => a.stationName).join(', ')
      : (u.stationName || sanitize(u.stationNo) || "No Station"),
    department: u.deptName ? { _id: String(u.actualDeptId || u.departmentId || u.targetDeptId), name: u.deptName, instructor: u.deptInstructor } : (sanitize(u.department) ? { _id: String(u.department), name: u.department } : null),
    deptName: u.deptName || sanitize(u.department) || "",
    sectionName: u.sectionName || sanitize(u.section) || "",
    lineName: u.lineName || sanitize(u.line) || "",
    subSectionName: u.subSectionName || sanitize(u.sub_section) || "",
    stationName: assignments?.length > 0
      ? assignments.map(a => a.stationName).join(', ')
      : (u.stationName || sanitize(u.stationNo) || ""),
    fromInfo: [u.deptName || sanitize(u.department), u.sectionName || sanitize(u.section), u.lineName || sanitize(u.line), u.subSectionName || sanitize(u.sub_section), u.stationName || sanitize(u.stationNo)].filter(Boolean).join(' / '),
    currentSkill,
    shiftSchedule: parseJSON(u.shiftSchedule, {}),
    statusHistory: parseJSON(u.statusHistory, []),
    targetDeptId: u.targetDeptId,
    targetSectionId: u.targetSectionId,
    targetLineId: u.targetLineId,
    targetSubSectionId: u.targetSubSectionId,
    targetStationId: u.targetStationId,
    mentorLimit: u.mentorLimit != null ? Number(u.mentorLimit) : 0,
    ...(lastEvalDocData !== null ? {
      lastEvalDocNo: lastEvalDocData?.docNo || null,
      lastEvalApproved: lastEvalDocData?.approved || null,
      lastEvalConfirmed: lastEvalDocData?.confirmed || null
    } : {}),
    // lastEvalDate comes from the evaluation sheet's headerData.dateOfEvaluation (either
    // "YYYY-MM-DD" from the date-picker or legacy "DD - MM - YYYY"), falling back in SQL to
    // the sheet's updatedAt — normalize both to ISO so callers can safely `new Date(...)` it.
    ...(u.lastEvalDate !== undefined ? {
      lastEvalDate: normalizeEvaluationDate(u.lastEvalDate) || u.lastEvalDate || null
    } : {})
  };
  delete formatted.password;
  delete formatted.refreshToken;
  delete formatted.lastEvalDocData;
  return formatted;
};

// --- Controllers ---

const normalizeParam = (val) => {
  if (!val || val === 'undefined' || val === 'null' || val === '' || val === '0' || val === 'all' || val === 'All') return null;
  return val;
};

// Parses a single value or comma-separated list of values into an array of trimmed, non-empty ids.
const toIdList = (val) => {
  const normalized = normalizeParam(val);
  if (!normalized) return [];
  return String(normalized).split(',').map(id => id.trim()).filter(Boolean);
};

// Accepts a JSON-array string (as sent from the frontend), a plain array, or a
// comma-separated string, and returns a flat list of non-empty id strings.
const parseIdArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(v => v !== null && v !== undefined && v !== '').map(String);
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) return parsed.filter(v => v !== null && v !== undefined && v !== '').map(String);
  } catch (e) { /* not JSON, fall through */ }
  return toIdList(val);
};

// Returns a SQL WHERE fragment (no extra params) for assignment-level filtering.
// Relies on the aliases produced by getHierarchyJoinSQL being present in the query.
const buildAssignmentClause = (assignmentStatus, assignmentType) => {
  if (!assignmentStatus || !['assigned', 'unassigned'].includes(assignmentStatus)) return null;
  const is = assignmentStatus === 'assigned';
  switch ((assignmentType || 'department').toLowerCase()) {
    case 'section':
      return is ? 's_res.sectionId IS NOT NULL' : 's_res.sectionId IS NULL';
    case 'line':
      return is ? 'l_res.lineId IS NOT NULL' : 'l_res.lineId IS NULL';
    case 'subsection':
      return is ? 'ss_res.subSectionId IS NOT NULL' : 'ss_res.subSectionId IS NULL';
    case 'station':
      return is
        ? '(u.stationId IS NOT NULL OR EXISTS (SELECT 1 FROM machine_assignments WHERE user_id = u.id))'
        : '(u.stationId IS NULL AND NOT EXISTS (SELECT 1 FROM machine_assignments WHERE user_id = u.id))';
    case 'department':
    default:
      return is ? 'd.id IS NOT NULL' : 'd.id IS NULL';
  }
};

// A user has "rejoined" if their statusHistory (appended-only, see getUpdatedStatusHistory
// in utils/statusHistory.js) has a second entry — the genesis entry is index 0, and a new
// entry is only ever pushed when a user transitions out of LEFT back to active.
const buildRejoinHistoryClause = (col) =>
  `(${col} IS NOT NULL AND ${col} != '[]' AND ISJSON(${col}) = 1 AND JSON_VALUE(${col}, '$[1].joiningDate') IS NOT NULL)`;

// Builds the SQL fragment + params for the `dojoHandoverPassedOnly` filter.
// Departments with a configured Dojo Eligibility Evaluation Test use the strict
// evaluation-only check; departments not yet migrated to Dojo Hiring Config fall
// back to the legacy quiz-OR-any-eval-attempt check so their searches keep working.
const buildDojoHandoverPassedClause = async (departmentId) => {
  const dept = departmentId ? await Department.findById(departmentId) : null;
  const eligibilityEvalIds = dept?.dojoEligibilityEvaluationId || [];
  const interviewEvalIds = dept?.dojoInterviewEvaluationId || [];
  const requiresInterview = !!dept?.isDojoSpecificDept && interviewEvalIds.length > 0;

  if (eligibilityEvalIds.length === 0) {
    return {
      sql: `(
        EXISTS (
          SELECT 1 FROM attempted_quizzes aq
          JOIN quizzes q ON q.id = TRY_CAST(aq.quiz AS INT)
          WHERE aq.student IN (CAST(u.id AS NVARCHAR(50)), u.userName)
            AND q.isDojo = 1
            AND q.isHandover = 1
            AND aq.status = 'PASSED'
        )
        OR EXISTS (
          SELECT 1 FROM evaluation_test_attempts eta
          WHERE eta.userId = u.id AND eta.isHandoverEligible = 1
        )
      )`,
      params: []
    };
  }

  let sql = `EXISTS (
    SELECT 1 FROM evaluation_test_attempts eta
    WHERE eta.userId = u.id AND eta.isHandoverEligible = 1
      AND eta.testId IN (SELECT CAST(value AS INT) FROM OPENJSON(?))
  )`;
  const params = [JSON.stringify(eligibilityEvalIds)];

  if (requiresInterview) {
    sql += ` AND EXISTS (
      SELECT 1 FROM evaluation_test_attempts eta2
      WHERE eta2.userId = u.id AND eta2.isHandoverEligible = 1
        AND eta2.testId IN (SELECT CAST(value AS INT) FROM OPENJSON(?))
    )`;
    params.push(JSON.stringify(interviewEvalIds));
  }

  return { sql, params };
};

// Builds the SQL fragment + params for the `passedTestPaperOnly` filter.
// mode: 'multiSkilling' (q.isMultiSkilling = 1), 'skillUpgradation' (q.skillUpgradation = true),
// or 'any' (either flag). Optional `passedDate` restricts the match to a specific completion date,
// used by Cycle10 where the passed attempt must line up with the sheet row's date.
const buildPassedTestPaperClause = (req) => {
  const mode = req.query.passedTestPaperOnly;
  if (!mode) return null;

  const flagConds = [];
  if (mode === "multiSkilling" || mode === "any") flagConds.push("q.isMultiSkilling = 1");
  if (mode === "skillUpgradation" || mode === "any") flagConds.push("COALESCE(q.skillUpgradation, 'false') = 'true'");
  if (flagConds.length === 0) return null;

  const params = [];
  let dateClause = "";
  if (req.query.passedDate) {
    // Range instead of CAST(...AS DATE) so this can seek on completedAt/createdAt when an index
    // covers them, instead of forcing a per-row date computation across the whole table.
    dateClause = ` AND (
      (aq.completedAt >= CAST(? AS DATETIME) AND aq.completedAt < DATEADD(day, 1, CAST(? AS DATETIME)))
      OR (aq.completedAt IS NULL AND aq.createdAt >= CAST(? AS DATETIME) AND aq.createdAt < DATEADD(day, 1, CAST(? AS DATETIME)))
    )`;
    params.push(req.query.passedDate, req.query.passedDate, req.query.passedDate, req.query.passedDate);
  }

  return {
    sql: `EXISTS (
      SELECT 1 FROM attempted_quizzes aq
      JOIN quizzes q ON q.id = TRY_CAST(aq.quiz AS INT)
      WHERE aq.student IN (CAST(u.id AS NVARCHAR(50)), u.userName)
        AND aq.status = 'PASSED'
        AND (${flagConds.join(" OR ")})
        ${dateClause}
    )`,
    params
  };
};

// Resolves the department/section ids a CUSTOM-role user's profile is restricted to, plus
// whether their custom role's targetLayout grants full (unrestricted) access when no
// departments/sections are assigned. Exported so section.controller.js can apply the same
// scope when filtering the department/section dropdown data those pages read from.
export const getCustomRoleScope = (user) => {
  const targetLayout = String(user?.customRole?.targetLayout || '').toLowerCase();
  const hasAccessAllPermission = user?.customRole?.permissions?.includes('user:access_all');
  const isFullAccessLayout = ['admin', 'superadmin', 'trainer', 'instructor'].includes(targetLayout) || hasAccessAllPermission;

  let allowedDepts = [];
  if (user?.departmentId) allowedDepts.push(String(user.departmentId));
  try {
    const parsedDepts = typeof user?.departments === 'string' ? JSON.parse(user.departments) : (user?.departments || []);
    if (Array.isArray(parsedDepts)) parsedDepts.forEach(d => {
      const id = (d && typeof d === 'object') ? String(d.id ?? d._id ?? '') : String(d);
      if (id) allowedDepts.push(id);
    });
  } catch (e) { /* ignore parse errors */ }
  allowedDepts = [...new Set(allowedDepts)].filter(Boolean);

  let allowedSections = [];
  if (user?.sectionId) allowedSections.push(String(user.sectionId));
  try {
    const parsedSections = typeof user?.sections === 'string' ? JSON.parse(user.sections) : (user?.sections || []);
    if (Array.isArray(parsedSections)) parsedSections.forEach(s => {
      const id = (s && typeof s === 'object') ? String(s.id ?? s._id ?? '') : String(s);
      if (id) allowedSections.push(id);
    });
  } catch (e) { /* ignore parse errors */ }
  allowedSections = [...new Set(allowedSections)].filter(Boolean);

  return { isFullAccessLayout, allowedDepts, allowedSections };
};

// Confines a users-table query (aliased `u`, joined via getHierarchyFilterJoinSQL/getHierarchyJoinSQL
// so `d` and `s_res` are available) to the requesting CUSTOM-role user's assigned
// departments/sections, so mentor/supervisor/incharge/candidate lookups can't be widened past
// their profile via query params -- the backend is the source of truth, not the dropdown UI.
// Full-access layouts (admin/superadmin/trainer/instructor) are always left unrestricted,
// regardless of whether departments/sections happen to be assigned on their profile (those
// assignments may just reflect their "home" department, not an access boundary). A restricted
// (non-full-access) user with no assignments at all is blocked outright (1=0).
const applyUserScopeRestriction = (req, whereClauses, params) => {
  if (req.user?.role !== 'CUSTOM') return;
  const { isFullAccessLayout, allowedDepts, allowedSections } = getCustomRoleScope(req.user);

  if (isFullAccessLayout) return;

  if (allowedDepts.length === 0 && allowedSections.length === 0) {
    whereClauses.push("1=0");
    return;
  }

  const scopeConditions = [];
  if (allowedDepts.length > 0) {
    const ph = allowedDepts.map(() => '?').join(',');
    scopeConditions.push(`(
      u.departmentId IN (${ph})
      OR u.department IN (${ph})
      OR d.id IN (${ph})
      OR (u.isTemporary = 1 AND u.targetDeptId IN (${ph}))
      OR EXISTS (
        SELECT 1 FROM OPENJSON(ISNULL(u.departments, '[]')) WITH (deptId INT '$') WHERE deptId IN (${ph})
      )
    )`);
    params.push(...allowedDepts, ...allowedDepts, ...allowedDepts, ...allowedDepts, ...allowedDepts);
  }
  if (allowedSections.length > 0) {
    const ph = allowedSections.map(() => '?').join(',');
    scopeConditions.push(`(
      u.sectionId IN (${ph})
      OR s_res.sectionId IN (${ph})
      OR (u.isTemporary = 1 AND u.targetSectionId IN (${ph}))
      OR EXISTS (
        SELECT 1 FROM OPENJSON(ISNULL(u.sections, '[]')) WITH (sectId INT '$') WHERE sectId IN (${ph})
      )
    )`);
    params.push(...allowedSections, ...allowedSections, ...allowedSections, ...allowedSections);
  }

  whereClauses.push(`(${scopeConditions.join(' OR ')})`);
};

/**
 * Get All Users (Paginated & Filtered)
 */
export const getAllUsers = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 10000);
  const offset = (page - 1) * limit;

  const dbPool = await poolPromise;
  if (!dbPool) {
    const { users, totalUsers } = listLocalUsers({
      search: req.query.search,
      role: req.query.role,
      unit: req.query.unit,
      customRoleId: req.query.customRoleId,
      page,
      limit,
    });
    return res.json(new ApiResponse(200, {
      users: users.map(formatUser),
      totalUsers,
      presentCount: users.filter(u => u.status === "PRESENT" || !u.status).length,
      absentCount: 0,
      leftCount: 0,
      notCountedPresentCount: 0,
      notCountedPresent: [],
      presentEfficiency: 100,
      overallEfficiency: 100,
      systemEfficiency: 100,
      totalPages: Math.max(Math.ceil(totalUsers / limit), 1),
      currentPage: page,
      limit
    }, "Users fetched successfully"));
  }

  let whereClauses = [];
  if (req.query.includeDeleted !== "true") {
    whereClauses.push("(u.isDeleted = 0 OR u.isDeleted IS NULL)");
  }
  let params = [];
  if (req.query.ignoreShutter !== "true") {
    whereClauses.push(
      `(u.designation IS NULL OR u.designation = '' OR u.isTemporary = 1 OR ${getDesignationShutterExclusionCondition("u")})`
    );
  }
  if (req.query.dojoHandoverPassedOnly === "true") {
    const dojoClause = await buildDojoHandoverPassedClause(req.query.departmentId);
    whereClauses.push(dojoClause.sql);
    params.push(...dojoClause.params);
  }

  if (req.query.includeTemporary === "true") {
    whereClauses.push("((u.isTemporary = 0 OR u.isTemporary IS NULL) OR u.isTemporary = 1)");
  } else if (req.query.includeTemporary === "only") {
    whereClauses.push("(u.isTemporary = 1)");
  } else {
    whereClauses.push("(u.isTemporary = 0 OR u.isTemporary IS NULL)");
  }

  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.email LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(t, t, t, t);
  }

  if (req.query.unit) { whereClauses.push("u.unit = ?"); params.push(req.query.unit); }
  
  const deptIds = toIdList(req.query.departmentId);
  const sectIds = toIdList(req.query.sectionId);
  const lnIds = toIdList(req.query.lineId);
  const subSectIds = toIdList(req.query.subSectionId);
  const stnIds = toIdList(req.query.stationId);

  if (deptIds.length) {
    const ph = deptIds.map(() => "?").join(",");
    whereClauses.push(`(u.departmentId IN (${ph}) OR (u.isTemporary = 1 AND u.targetDeptId IN (${ph})) OR u.id IN (SELECT DISTINCT CAST(u_inner.[value] AS INT) FROM [sections] s2 CROSS APPLY OPENJSON(ISNULL(s2.users, '[]')) u_inner WHERE s2.departmentId IN (${ph})))`);
    params.push(...deptIds, ...deptIds, ...deptIds);
  }
  if (sectIds.length) {
    const ph = sectIds.map(() => "?").join(",");
    whereClauses.push(`u.id IN (SELECT DISTINCT CAST(u_inner.[value] AS INT) FROM [sections] s2 CROSS APPLY OPENJSON(ISNULL(s2.users, '[]')) u_inner WHERE s2.id IN (${ph}))`);
    params.push(...sectIds);
  }
  if (lnIds.length) {
    const ph = lnIds.map(() => "?").join(",");
    whereClauses.push(`u.id IN (SELECT DISTINCT CAST(u_inner.[value] AS INT) FROM [lines] l2 CROSS APPLY OPENJSON(ISNULL(l2.users, '[]')) u_inner WHERE l2.id IN (${ph}))`);
    params.push(...lnIds);
  }
  if (subSectIds.length) {
    const ph = subSectIds.map(() => "?").join(",");
    whereClauses.push(`u.id IN (SELECT DISTINCT CAST(u_inner.[value] AS INT) FROM [sub_sections] ss2 CROSS APPLY OPENJSON(ISNULL(ss2.users, '[]')) u_inner WHERE ss2.id IN (${ph}))`);
    params.push(...subSectIds);
  }
  if (stnIds.length) {
    const ph = stnIds.map(() => "?").join(",");
    whereClauses.push(`(u.stationId IN (${ph}) OR (u.isTemporary = 1 AND u.targetStationId IN (${ph})) OR u.id IN (SELECT user_id FROM machine_assignments WHERE machine_id IN (${ph})))`);
    params.push(...stnIds, ...stnIds, ...stnIds);
  }
  if (req.query.role) {
    const roles = req.query.role.split(",");
    whereClauses.push(`u.role IN (${roles.map(() => "?").join(",")})`);
    params.push(...roles);
  }
  if (req.query.currentLevel) {
    const levels = req.query.currentLevel.split(",").map(l => l.trim()).filter(Boolean);
    if (levels.length) {
      const ph = levels.map(() => "?").join(",");
      // Operators who haven't been assigned a level yet (NULL/empty currentLevel) default to
      // the first level in the requested set, so they still surface in level-1 filtered views.
      whereClauses.push(`(u.currentLevel IN (${ph}) OR u.currentLevel IS NULL OR u.currentLevel = '')`);
      params.push(...levels);
    }
  }
  if (req.query.customRoleId) { whereClauses.push("u.customRoleId = ?"); params.push(req.query.customRoleId); }
  if (req.query.designation) {
    const designations = req.query.designation.split(",").map(d => d.trim()).filter(Boolean);
    if (designations.includes("[No Designation]")) {
      whereClauses.push("(u.designation IS NULL OR u.designation = '')");
    } else if (designations.length > 0) {
      whereClauses.push(`u.designation IN (${designations.map(() => "?").join(",")})`);
      params.push(...designations);
    }
  }
  if (req.query.isEmployee === "true") { whereClauses.push("u.isEmployee = 1"); }
  if (req.query.isTrainer === "true") { whereClauses.push("u.isTrainer = 1"); }
  if (req.query.passedQuizOnly === "true") {
    whereClauses.push("EXISTS (SELECT 1 FROM attempted_quizzes aq WHERE aq.student IN (CAST(u.id AS NVARCHAR(50)), u.userName) AND aq.status = 'PASSED')");
  }
  const passedTestPaperClauseUsers = buildPassedTestPaperClause(req);
  if (passedTestPaperClauseUsers) {
    whereClauses.push(passedTestPaperClauseUsers.sql);
    params.push(...passedTestPaperClauseUsers.params);
  }

  if (req.query.ojtApprovedToday === "true") {
    whereClauses.push(`EXISTS (
      SELECT 1 FROM OPENJSON(ISNULL(u.ojt, '[]'))
      WITH (
        result NVARCHAR(50) '$.result',
        approvedAt DATETIME '$.approvedAt'
      ) AS ojt_item
      WHERE (ojt_item.result = 'Pass' OR ojt_item.result = 'Approved')
        AND CAST(ojt_item.approvedAt AS DATE) = CAST(GETDATE() AS DATE)
    )`);
  }

  if (req.query.excludeRoles) {
    const roles = req.query.excludeRoles.split(",");
    whereClauses.push(`u.role NOT IN (${roles.map(() => "?").join(",")})`);
    params.push(...roles);
  }

  if (req.query.isStaff === "true") {
    whereClauses.push("(u.isMentor = 1 OR u.isSupervisor = 1 OR u.isIncharge = 1 OR u.isTrainer = 1)");
  }

  if (req.query.roleManagerFilters === "true") {
    whereClauses.push("(u.isEmployee = 1 OR u.isTrainer = 1 OR u.role = 'CUSTOM')");
  }

  if (req.query.excludeTrainers === "true") {
    whereClauses.push("(u.isTrainer = 0 OR u.isTrainer IS NULL)");
  }

  if (req.query.excludeAdmins === "true") {
    whereClauses.push("(u.isAdmin = 0 OR u.isAdmin IS NULL) AND u.role NOT IN ('ADMIN', 'SUPERADMIN')");
  }

  const { dateFrom, dateTo, status, shift, attendanceShift, scheduleShift, date } = req.query;

  const upperStatus = (status || "").toUpperCase();

  let attendanceJoinSQL = "";
  let attendanceParams = [];

  if (dateFrom || dateTo || (date && date !== "all") || attendanceShift) {
    // dateFrom/dateTo (explicit range picker) must win over the unrelated `date` quick-filter,
    // which the frontend always sends defaulted to today regardless of which picker is in use.
    // Otherwise setting only dateFrom silently widens `end` to today instead of to dateFrom.
    let start = dateFrom || dateTo || date;
    let end = dateTo || dateFrom || date;

    // Optimization: If filtering for 'PRESENT', push the filter into the subquery
    const subqueryStatusFilter = upperStatus === "PRESENT" ? "AND l.status IN ('P', 'PRESENT', 'Present')" : "";

    let subqueryWhere;
    if (start && end) {
      subqueryWhere = `WHERE l.[date] BETWEEN ? AND ? ${subqueryStatusFilter}`;
      attendanceParams = [start, end];
    } else {
      subqueryWhere = `WHERE 1=1 ${subqueryStatusFilter}`;
      attendanceParams = [];
    }

    // matchedPresentDaysCount mirrors the Dashboard Daily Manpower Trend's Present rule
    // (a Present row only counts when attendance_logs.payCode = users.empId) and feeds the
    // stat cards below; logStatus/presentDaysCount keep driving the table rows and filters.
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT l.userId,
               MAX(l.status) as logStatus,
               MAX(l.shift) as logShift,
               MAX(l.[date]) as logDate,
               COUNT(CASE WHEN l.status IN ('P', 'PRESENT', 'Present') THEN 1 END) as presentDaysCount,
               MAX(CASE WHEN l.status IN ('P', 'PRESENT', 'Present')
                        THEN CONVERT(NVARCHAR(510), l.payCode) END) as presentPayCode,
               COUNT(CASE WHEN l.status IN ('P', 'PRESENT', 'Present')
                           AND UPPER(LTRIM(RTRIM(CONVERT(NVARCHAR(510), l.payCode))))
                             = UPPER(LTRIM(RTRIM(CONVERT(NVARCHAR(510), lu.empId))))
                          THEN 1 END) as matchedPresentDaysCount
        FROM attendance_logs l
        LEFT JOIN users lu ON lu.id = l.userId
        ${subqueryWhere}
        GROUP BY l.userId
      ) al ON u.id = al.userId
    `;
  } else {
    // Ensure al alias exists even if no date filter is applied to avoid SQL errors in WHERE clause
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT NULL as logStatus, NULL as logShift, NULL as logDate, 0 as presentDaysCount, NULL as presentPayCode, 0 as matchedPresentDaysCount, NULL as userId
      ) al ON 1=0
    `;
  }

  if (upperStatus === "PRESENT") {
    if (dateFrom && dateTo) {
      whereClauses.push("al.presentDaysCount > 0");
    } else {
      whereClauses.push("al.logStatus IN ('P', 'PRESENT', 'Present')");
    }
  } else if (upperStatus === "ABSENT") {
    if (dateFrom && dateTo) {
      whereClauses.push("(al.userId IS NULL OR al.presentDaysCount = 0)");
    } else {
      whereClauses.push("(al.userId IS NULL OR al.logStatus = 'Absent' OR al.logStatus NOT IN ('P', 'PRESENT', 'Present'))");
    }
  } else if (status) {
    whereClauses.push("u.status = ?");
    params.push(status);
  } else if (req.query.includeLeft !== "true") {
    whereClauses.push("(u.status IS NULL OR u.status != 'LEFT')");
  }

  if (shift) {
    if (dateFrom || date) {
      whereClauses.push("al.logShift = ?");
    } else {
      whereClauses.push("u.shift = ?");
    }
    params.push(shift);
  }

  if (attendanceShift) {
    whereClauses.push("al.logShift = ?");
    params.push(attendanceShift);
  }

  if (scheduleShift) {
    const filterDate = normalizeParam(date) || normalizeParam(dateFrom) || new Date().toISOString().split('T')[0];
    whereClauses.push(`COALESCE(JSON_VALUE(u.shiftSchedule, CONCAT('$."', CAST(? AS VARCHAR(10)), '"')), u.shift) = ?`);
    params.push(filterDate, scheduleShift);
  }

  applyUserScopeRestriction(req, whereClauses, params);

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;

  const includeHandoverMarks = req.query.includeHandoverMarks === "true";
  const marksJoinSQL = includeHandoverMarks ? `
    OUTER APPLY (
      SELECT TOP 1 aq.score, q.questions as quizQuestions
      FROM attempted_quizzes aq
      JOIN quizzes q ON CAST(q.id AS NVARCHAR(255)) = aq.quiz
      WHERE (CAST(u.id AS NVARCHAR(255)) = aq.student OR u.userName = aq.student)
        AND q.isDojo = 1
        AND q.isHandover = 1
        AND (aq.status = 'PASSED' OR aq.status = 'PASS')
      ORDER BY aq.completedAt DESC
    ) mq` : "";
  const marksSelectSQL = includeHandoverMarks ? ", mq.score as quizScore, mq.quizQuestions as quizQuestions" : "";

  const includeEvaluationInfo = req.query.includeEvaluationInfo === "true";
  const evalJoinSQL = includeEvaluationInfo ? `
    OUTER APPLY (
      SELECT TOP 1
        COALESCE(JSON_VALUE(sme.headerData, '$.dateOfEvaluation'), CONVERT(varchar(10), sme.updatedAt, 23)) as lastEvalDate,
        sme.sheetIndex as lastEvalSheetIndex, sme.period as lastEvalPeriod, sme.docData as lastEvalDocData
      FROM skill_matrix_evaluations sme
      WHERE sme.studentId = u.id
      ORDER BY sme.sheetIndex DESC, sme.createdAt DESC
    ) eval_res` : "";
  const evalSelectSQL = includeEvaluationInfo ? ", eval_res.lastEvalDate, eval_res.lastEvalSheetIndex, eval_res.lastEvalPeriod, eval_res.lastEvalDocData" : "";

  // --- NEW: Calculate Present/Absent counts for the cards ---
  const excludeCounts = req.query.excludeCounts === "true";

  // Count-only/aggregate queries only need getHierarchyFilterJoinSQL (department/section/
  // line/sub-section resolution for WHERE clauses) — not getHierarchyDisplayJoinSQL, whose
  // `ma` OUTER APPLY (all-stations UNION ALL + FOR JSON PATH) is display-only and was
  // previously being evaluated per row on these count queries for no reason.
  let countsQueryPromise = Promise.resolve([[]]);
  if (!excludeCounts) {
    // Create a version of where clauses that omits the specific status filter
    const countsWhereClauses = whereClauses.filter(c =>
      !c.includes("al.logStatus") &&
      !c.includes("al.presentDaysCount") &&
      !c.includes("(al.userId IS NULL")
    );
    // Scope the stat cards to the Dashboard Daily Manpower Trend's population
    // (getOperatorPopulationCondition: employees plus CUSTOM-role users, never trainers, real
    // empId), without restricting the underlying user list/table (which still shows all roles).
    // That population is a flag rather than a WHERE condition, so users outside it who still
    // have a Present punch can be reported (notCountedPresent) instead of silently dropped.
    const populationClauses = [];
    if (req.query.isEmployee !== "true") {
      populationClauses.push("(u.isEmployee = 1 OR u.role = 'CUSTOM')");
    }
    if (req.query.isTrainer !== "true") {
      populationClauses.push("ISNULL(u.isTrainer, 0) = 0");
    }
    populationClauses.push("u.empId IS NOT NULL AND LTRIM(RTRIM(CONVERT(NVARCHAR(510), u.empId))) <> ''");
    const countsWhereSQL = `WHERE ${countsWhereClauses.join(' AND ')}`;

    // Fetched as rows, not SQL aggregates: whether a user was on the rolls for the date is
    // decided in Node by the same statusHistory lifecycle rule as the Dashboard
    // (manpowerLifecycle.js), so both pages count the same people as Present/Absent.
    countsQueryPromise = executeQuery(`
      SELECT u.id, u.empId, u.fullName, u.role, u.isTrainer,
             u.status, u.joiningDate, u.leavingDate, u.statusHistory, u.currentEffeciency,
             al.matchedPresentDaysCount, al.presentDaysCount, al.presentPayCode,
             CASE WHEN ${populationClauses.join(' AND ')} THEN 1 ELSE 0 END AS inManpowerPopulation
      FROM users u
      ${getHierarchyFilterJoinSQL}
      ${attendanceJoinSQL}
      ${countsWhereSQL}
    `, [...attendanceParams, ...params], { label: "getAllUsers.counts" });
  }

  // As-of date for the lifecycle check: the end of the attendance window above (dateFrom/dateTo
  // win over the always-defaulted `date`), falling back to today.
  const rawRefDate = dateTo || dateFrom || date;
  const countsRefDate = /^\d{4}-\d{2}-\d{2}$/.test(rawRefDate || "")
    ? rawRefDate
    : formatLocalDate(new Date());

  const cntQueryPromise = executeQuery(`
    SELECT COUNT(*) as total
    FROM users u ${getHierarchyFilterJoinSQL}
    ${attendanceJoinSQL}
    ${whereSQL}
  `, [...attendanceParams, ...params], { label: "getAllUsers.count" });

  // Sorting
  const sortBy = req.query.sortBy || "createdAt";
  const order = req.query.order || "desc";
  const allowedSortFields = {
    createdAt: "u.createdAt",
    fullName: "u.fullName",
    userName: "u.userName",
    empId: "u.empId",
    id: "u.id"
  };
  const sortColumn = allowedSortFields[sortBy] || "u.createdAt";
  const sortOrder = order.toLowerCase() === "asc" ? "ASC" : "DESC";

  const usersQueryPromise = executeQuery(`
    SELECT u.*,
           d.id as actualDeptId, d.deptName, d.deptInstructor,
           s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName, ma.assignments,
           cr.name as customRoleName,
           al.logShift,
           al.logStatus,
           al.logDate${marksSelectSQL}${evalSelectSQL}
    FROM users u
    ${getHierarchyJoinSQL}
    LEFT JOIN custom_roles cr ON u.customRoleId = cr.id
    ${attendanceJoinSQL}
    ${marksJoinSQL}
    ${evalJoinSQL}
    ${whereSQL}
    ORDER BY ${sortColumn} ${sortOrder}, u.id ${sortOrder}
    OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
  `, [...attendanceParams, ...params, offset, limit], { label: "getAllUsers.select" });

  // The 3 queries above share the same WHERE/params but not each other's results, so they
  // run concurrently instead of adding up sequentially (previously ~3x the wall-clock cost).
  const requestStartedAt = Date.now();
  const [[countRows], [cnt], [users]] = await Promise.all([
    countsQueryPromise,
    cntQueryPromise,
    usersQueryPromise,
  ]);
  logger.debug(`[getAllUsers] total=${Date.now() - requestStartedAt}ms rows=${users.length}/${cnt[0].total}`);

  let presentCount = 0;
  let absentCount = 0;
  let leftCount = 0;
  // [sum, count] pairs; a NULL efficiency is skipped, as SQL AVG() did.
  const presentEff = [0, 0];
  const overallEff = [0, 0];
  const systemEff = [0, 0];
  const addEff = (acc, value) => { acc[0] += value; acc[1] += 1; };

  // Users with a Present punch (so they show as Present in the Excel export) that the Present
  // card does not count, with the reason.
  const notCountedPresent = [];
  const addNotCounted = (row, reason) => {
    if (Number(row.presentDaysCount || 0) <= 0) return;
    notCountedPresent.push({
      id: row.id,
      empId: row.empId,
      fullName: row.fullName,
      status: row.status,
      leavingDate: row.leavingDate,
      payCode: row.presentPayCode,
      reason,
    });
  };

  for (const row of countRows || []) {
    if (!row.inManpowerPopulation) {
      const hasEmpId = String(row.empId ?? "").trim() !== "";
      addNotCounted(row, !hasEmpId
        ? "No Emp ID on the user"
        : (row.isTrainer && req.query.isTrainer !== "true")
          ? "Trainer - not counted in manpower"
          : `Not an operator (role ${row.role || "-"})`);
      continue;
    }

    if (String(row.status || "").trim().toUpperCase() === "LEFT") leftCount += 1;
    const preparedUser = prepareManpowerUser(row);
    if (!isUserActiveForManpowerDate(preparedUser, countsRefDate)) {
      addNotCounted(row, getManpowerInactiveReason(preparedUser, countsRefDate));
      continue;
    }

    const isPresent = Number(row.matchedPresentDaysCount || 0) > 0;
    if (isPresent) presentCount += 1;
    else {
      absentCount += 1;
      addNotCounted(row, `Attendance pay code "${row.presentPayCode ?? ""}" does not match Emp ID "${row.empId}"`);
    }

    if (row.currentEffeciency === null || row.currentEffeciency === undefined) continue;
    const efficiency = Number(row.currentEffeciency) || 0;
    addEff(systemEff, efficiency);
    // Overall efficiency counts an absent employee's capacity as 0.
    addEff(overallEff, isPresent ? efficiency : 0);
    if (isPresent) addEff(presentEff, efficiency);
  }

  const presentEfficiency = presentEff[1] ? presentEff[0] / presentEff[1] : 0;
  const overallEfficiency = overallEff[1] ? overallEff[0] / overallEff[1] : 0;
  const systemEfficiency = systemEff[1] ? systemEff[0] / systemEff[1] : 0;
  const totalUsers = cnt[0].total;

  res.json(new ApiResponse(200, {
    users: users.map(formatUser),
    totalUsers,
    presentCount,
    absentCount,
    leftCount,
    notCountedPresentCount: notCountedPresent.length,
    notCountedPresent: notCountedPresent.slice(0, 500),
    presentEfficiency: Math.round(presentEfficiency * 100) / 100,
    overallEfficiency: Math.round(overallEfficiency * 100) / 100,
    systemEfficiency: Math.round(systemEfficiency * 100) / 100,
    totalPages: Math.ceil(totalUsers / limit),
    currentPage: page,
    limit
  }, "Users fetched successfully"));
});

/**
 * Get User by ID
 */
export const getUserById = asyncHandler(async (req, res) => {
  const rawId = String(req.params.id || "");
  const term = rawId.toLowerCase();

  let query = `
    SELECT u.*, 
           d.id as actualDeptId, d.deptName, d.deptInstructor,
           s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName, ma.assignments,
           cr.name as customRoleName, cr.color as customRoleColor, cr.allowedPages as customRoleAllowedPages,
           cr.permissions as customRolePermissions, cr.targetLayout as customRoleTargetLayout,
           c_res.contractorName,
           (
             SELECT MIN(hs.[date])
             FROM handover_sheets hs
             CROSS APPLY OPENJSON(hs.entries) AS entry
             WHERE TRY_CAST(JSON_VALUE(entry.value, '$.studentId') AS INT) = u.id
               AND JSON_VALUE(entry.value, '$.interviewStatus') IN ('APPROVE', 'APPROVED')
           ) AS actualHandoverDate
    FROM users u
    ${getHierarchyJoinSQL}
    LEFT JOIN custom_roles cr ON u.customRoleId = cr.id
    WHERE `;

  let params = [];
  if (!isNaN(rawId)) {
    query += "u.id = ?";
    params.push(rawId);
  } else {
    query += "(u.slug = ? OR u.userName = ? OR u.empId = ?)";
    params.push(term, term, term);
  }

  const [rows] = await executeQuery(query, params);
  if (rows.length === 0) throw new ApiError("User not found!", 404);

  const user = formatUser(rows[0]);
  user.customRole = rows[0].customRoleId ? {
    id: rows[0].customRoleId,
    name: rows[0].customRoleName,
    color: rows[0].customRoleColor,
    allowedPages: parseJSON(rows[0].customRoleAllowedPages, []),
    permissions: parseJSON(rows[0].customRolePermissions, []),
    targetLayout: rows[0].customRoleTargetLayout || null,
  } : null;

  res.json(new ApiResponse(200, user, "User fetched successfully!"));
});

/**
 * Create User
 */
export const createUser = asyncHandler(async (req, res) => {
  const data = req.body;
  data.userName = typeof data.userName === "string" ? data.userName.trim() : data.userName;
  const dbPool = await poolPromise;
  // `unit` (legacy text) or `unitId`; with the database up, a missing one means "my unit".
  if (!data.fullName || !data.userName || !data.password || (!dbPool && !data.unit)) {
    throw new ApiError("Missing required fields (fullName, userName, password, unit)", 400);
  }

  const roleFlags = deriveRoleFlags(data);
  data.role = roleFlags.role;
  data.isAdmin = roleFlags.isAdmin;
  data.isTrainer = roleFlags.isTrainer;
  data.isEmployee = roleFlags.isEmployee;

  if (dbPool) {
    // Non-SuperAdmins always create in their own unit (403 under enforcement if they ask for
    // another); a SuperAdmin picks the unit, falling back to the header unit, then the default.
    const requestedUnitId = data.unitId ?? (data.unit ? (await findUnitByKey(data.unit).catch(() => null))?.id : undefined);
    const writeUnitId = await resolveWriteUnitId(req, requestedUnitId).catch((err) => {
      if (err?.statuscode) throw err;
      return null; // units unavailable: fall back to the legacy text only
    });
    const unit = await resolveUserUnit({ unitId: writeUnitId, unit: data.unit });
    if (unit) {
      data.unitId = unit.id;
      if (!data.unit || (await findUnitByKey(data.unit))?.id !== unit.id) data.unit = legacyUnitText(unit);
    }
    if (!data.unit) throw new ApiError("Missing required fields (fullName, userName, password, unit)", 400);
    await assertDepartmentInScope(req, data.departmentId ?? parseArray(data.departments)[0]);
  }

  if (!dbPool) {
    assertJoiningNotAfterLeaving(data.joiningDate, data.leavingDate);
    const localUser = await createLocalUser({
      ...data,
      empId: normalizeEmpId(data.empId) || data.userName,
    });
    return res.status(201).json(new ApiResponse(201, formatUser(localUser), "User created successfully"));
  }

  // Operator records opt in to the 12 mandatory employee fields; this endpoint also creates
  // admins, trainers and quick-created users, which don't collect them.
  if (data.requireEmployeeFields === true) {
    assertEmployeeFields({
      ...data,
      empId: data.empId || data.userName,
      contractor: data.contractorId || data.contractor,
    });
    const contractorRow = await resolveActiveContractor({ contractorId: data.contractorId, contractor: data.contractor });
    if (!contractorRow) throw new ApiError("Selected contractor does not exist or is inactive.", 400);
    data.contractorId = contractorRow.id;
    data.phoneNumber = normalizePhoneNumber(data.phoneNumber);
    data.gender = normalizeGender(data.gender);
    data.status = parseEmployeeStatus(data.status);
  }

  assertJoiningNotAfterLeaving(data.joiningDate, data.leavingDate);

  data.empId = normalizeEmpId(data.empId);
  await assertEmpIdAvailable(data.empId);

  // Duplicate Check
  let dupQuery = "SELECT id FROM users WHERE userName = ?";
  let dupParams = [data.userName.toLowerCase()];
  if (data.idCard) {
    dupQuery += " OR idCard = ?";
    dupParams.push(data.idCard);
  }
  const [dupes] = await executeQuery(dupQuery, dupParams);
  if (dupes.length > 0) throw new ApiError("Username or ID Card already in use", 400);

  const bcrypt = (await import("bcryptjs")).default;
  const hashedPassword = await bcrypt.hash(data.password, 10);
  const slug = data.userName.toLowerCase().replace(/ /g, '-');

  const departments = parseArray(data.departments);
  const stations = parseArray(data.stations);
  const sections = parseArray(data.sections);
  const lines = parseArray(data.lines);
  const subSections = parseArray(data.subSections);

  if (departments.length > 0 && !data.departmentId) {
    data.departmentId = parseInt(departments[0]);
  }
  if (stations.length > 0 && !data.stationId) {
    data.stationId = parseInt(stations[0]);
  }
  if (sections.length > 0 && !data.sectionId) {
    data.sectionId = parseInt(sections[0]);
  }
  if (lines.length > 0 && !data.lineId) {
    data.lineId = parseInt(lines[0]);
  }
  if (subSections.length > 0 && !data.subSectionId) {
    data.subSectionId = parseInt(subSections[0]);
  }

  // Enforce hierarchy: a NULL parent forces its children to NULL too. Aliasing the array
  // consts onto `data` lets the cascade clear them in place, which also keeps the later
  // machine_assignments/hierarchy-sync loops (which read `stations`/`lines`/`subSections`
  // directly) consistent with the cleared IDs.
  applyHierarchyCascade(Object.assign(data, { lines, subSections, stations }));

  // Sync department name
  let departmentName = data.department;
  if (data.departmentId) {
    const [dept] = await executeQuery("SELECT name FROM departments WHERE id = ?", [data.departmentId]);
    if (dept.length) departmentName = dept[0].name;
  }

  const fields = [
    "fullName", "userName", "slug", "email", "phoneNumber", "role", "customRoleId", "password", "unit", "status",
    "empId", "isEmployee", "isAdmin", "isTrainer", "shift", "idCard", "privileges", "joiningDate", "leavingDate",
    "sectionId", "subSectionId", "lineId", "stationId", "departmentId", "department",
    "targetDeptId", "targetSectionId", "targetLineId", "targetSubSectionId", "targetStationId",
    "fatherHusbandName", "gender", "dob", "education", "district", "state", "pin", "busRoute",
    "reasonOfLeaving", "mentor", "designation", "supervisor", "incharge", "isMentor", "isSupervisor", "isIncharge", "mentorLimit",
    "currentLevel", "isTemporary", "createdAt", "updatedAt", "departments", "stations", "sections", "lines", "subSections", "contractorId", "shiftSchedule", "statusHistory"
  ];
  if (data.unitId) fields.push("unitId");

  const values = fields.map(f => {
    if (f === 'password') return hashedPassword;
    if (f === 'userName' || f === 'email') return data[f] ? data[f].toLowerCase() : null;
    if (f === 'slug') return slug;
    if (f === 'department') return departmentName;
    if (f === 'createdAt' || f === 'updatedAt') return new Date();
    if (f === 'departments') return JSON.stringify(departments);
    if (f === 'stations') return JSON.stringify(stations);
    if (f === 'sections') return JSON.stringify(sections);
    if (f === 'lines') return JSON.stringify(lines);
    if (f === 'subSections') return JSON.stringify(subSections);
    if (f === 'shiftSchedule') return JSON.stringify(typeof data[f] === 'object' && data[f] !== null ? data[f] : {});
    if (f === 'statusHistory') return `[${buildStatusHistoryEntry({
      status: data.status || 'PRESENT',
      joiningDate: data.joiningDate,
      leavingDate: data.leavingDate,
      changedBy: req.user?.id,
      changedByName: req.user?.fullName,
    })}]`;
    if (['isEmployee', 'isAdmin', 'isTrainer', 'isMentor', 'isSupervisor', 'isIncharge', 'isTemporary'].includes(f)) return data[f] ? 1 : 0;
    return data[f] || null;
  });

  const placeholders = fields.map(() => "?").join(",");
  const [result] = await executeQuery(`INSERT INTO users (${fields.join(",")}) OUTPUT INSERTED.id VALUES (${placeholders})`, values);

  const newUserId = result[0].id;

  const isStudentLike = (data.isEmployee ? 1 : 0) || (data.role === 'CUSTOM' && !data.isTrainer);
  if (isStudentLike) {
    logAudit(req.user?.id, "CREATE_STUDENT", { studentId: newUserId, userName: data.userName, fullName: data.fullName, departmentId: data.departmentId }, { resourceType: "User", resourceId: newUserId, req })
      .catch(err => console.error("logAudit(CREATE_STUDENT) failed:", err.message));
  }

  // Sync stations to machine_assignments
  const assignedBy = req.user?.id || null;
  for (const stationId of stations) {
    const parsedStationId = parseInt(stationId);
    if (!isNaN(parsedStationId)) {
      const [existing] = await executeQuery(
        "SELECT id FROM machine_assignments WHERE user_id = ? AND machine_id = ?",
        [newUserId, parsedStationId]
      );
      if (existing.length === 0) {
        await executeQuery(
          "INSERT INTO machine_assignments (user_id, machine_id, assigned_by) VALUES (?, ?, ?)",
          [newUserId, parsedStationId, assignedBy]
        );
      }
    }
  }

  // Trigger Hierarchy Sync for new user
  try {
    const SubSection = (await import("../models/subSection.model.js")).default;
    const Line = (await import("../models/line.model.js")).default;
    const Section = (await import("../models/section.model.js")).default;

    const affectedSubSectionIds = new Set();

    // All directly assigned sub-sections
    subSections.map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedSubSectionIds.add(id));
    if (data.subSectionId) affectedSubSectionIds.add(parseInt(data.subSectionId));

    // Sub-sections from assigned stations
    if (stations.length > 0) {
      const sanitizedStationIds = stations.map(id => parseInt(id)).filter(id => !isNaN(id));
      if (sanitizedStationIds.length > 0) {
        const [machines] = await executeQuery(
          `SELECT DISTINCT subSectionId FROM machines WHERE id IN (${sanitizedStationIds.join(',')})`
        );
        machines.forEach(m => {
          if (m.subSectionId) affectedSubSectionIds.add(m.subSectionId);
        });
      }
    }

    for (const subSecId of affectedSubSectionIds) {
      await SubSection.syncUserList(subSecId);
    }

    // Sync all directly assigned lines
    const affectedLineIds = new Set(lines.map(id => parseInt(id)).filter(id => !isNaN(id)));
    if (data.lineId) affectedLineIds.add(parseInt(data.lineId));
    for (const lineId of affectedLineIds) {
      await Line.syncUserList(lineId);
    }

    // Sync all directly assigned sections
    const affectedSectionIds = new Set(sections.map(id => parseInt(id)).filter(id => !isNaN(id)));
    if (data.sectionId) affectedSectionIds.add(parseInt(data.sectionId));
    for (const sectionId of affectedSectionIds) {
      await Section.syncUserList(sectionId);
    }
  } catch (error) {
    console.error(`Failed to trigger hierarchy sync in createUser: ${error.message}`);
  }

  if (departments.length > 0) {
    await handleInstructorAssignments(newUserId, departments);
  }

  // Fetch created user with joins
  const [newUser] = await executeQuery(`
    SELECT u.*, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName, ma.assignments
    FROM users u ${getHierarchyJoinSQL} WHERE u.id = ?
  `, [newUserId]);

  // user_hierarchy_snapshots has no live reader (see report.controller.js's unwired
  // getUserHierarchySnapshot); kept fresh via the 30-min background sync in
  // UserHierarchySnapshot.init() instead of rebuilding on every mutation.

  res.status(201).json(new ApiResponse(201, formatUser(newUser[0]), "User created successfully"));
});

/**
 * Update User
 */
export const updateUser = asyncHandler(async (req, res) => {
  const userId = req.params.id;
  const data = req.body;

  const dbPool = await poolPromise;
  if (!dbPool) {
    const existingLocal = findLocalUserById(userId);
    if (!existingLocal) throw new ApiError("User not found", 404);
    const patch = { ...data };
    if (typeof patch.userName === "string") patch.userName = patch.userName.trim().toLowerCase();
    if (patch.password) {
      const bcrypt = (await import("bcryptjs")).default;
      patch.password = await bcrypt.hash(String(patch.password), 10);
    } else {
      delete patch.password;
    }
    if (patch.role !== undefined || patch.isAdmin !== undefined || patch.isTrainer !== undefined) {
      const flags = deriveRoleFlags({ ...existingLocal, ...patch });
      patch.role = flags.role;
      patch.isAdmin = flags.isAdmin;
      patch.isSuperAdmin = flags.isSuperAdmin;
      patch.isTrainer = flags.isTrainer;
      patch.isEmployee = flags.isEmployee;
    }
    const updatedLocal = updateLocalUser(userId, patch);
    return res.json(new ApiResponse(200, formatUser(attachLocalCustomRole(updatedLocal)), "User updated successfully"));
  }

  const [rows] = await executeQuery("SELECT * FROM users WHERE id = ?", [userId]);
  if (rows.length === 0) throw new ApiError("User not found", 404);

  // Parse departments, stations, sections, lines, subSections if they exist in request body
  if (data.departments !== undefined) {
    const depts = parseArray(data.departments);
    if (data.departmentId === undefined) {
      data.departmentId = depts.length > 0 ? parseInt(depts[0]) : null;
    }
  }
  if (data.stations !== undefined) {
    const stns = parseArray(data.stations);
    if (data.stationId === undefined) {
      data.stationId = stns.length > 0 ? parseInt(stns[0]) : null;
    }
  }
  if (data.sections !== undefined) {
    const scts = parseArray(data.sections);
    if (data.sectionId === undefined) {
      data.sectionId = scts.length > 0 ? parseInt(scts[0]) : null;
    }
  }
  if (data.lines !== undefined) {
    const lns = parseArray(data.lines);
    if (data.lineId === undefined) {
      data.lineId = lns.length > 0 ? parseInt(lns[0]) : null;
    }
  }
  if (data.subSections !== undefined) {
    const sss = parseArray(data.subSections);
    if (data.subSectionId === undefined) {
      data.subSectionId = sss.length > 0 ? parseInt(sss[0]) : null;
    }
  }

  let updates = ["updatedAt = GETDATE()"];
  let values = [];

  const fieldsToUpdate = [
    "fullName", "userName", "email", "phoneNumber", "role", "status", "unit", "unitId",
    "empId", "isEmployee", "isAdmin", "isTrainer", "shift", "idCard", "privileges", "joiningDate", "leavingDate",
    "sectionId", "subSectionId", "lineId", "stationId", "departmentId",
    "fatherHusbandName", "gender", "dob", "education", "district", "state", "pin", "busRoute",
    "reasonOfLeaving", "reasonOfLeavingByHr", "reasonOfLeavingByDept", "leftDepartmentName",
    "mentor", "designation", "supervisor", "incharge", "isMentor", "isSupervisor", "isIncharge", "mentorLimit",
    "contractor", "contractorId", "expectedHandover",
    "customRoleId", "currentLevel", "currentSkill", "isTemporary",
    "targetDeptId", "targetSectionId", "targetLineId", "targetSubSectionId", "targetStationId",
    "departments", "stations", "sections", "lines", "subSections", "shiftSchedule", "dojoShift"
  ];

  const oldUser = rows[0];

  // Shift scheduling is not allowed for temporary users. Only block when the
  // schedule is actually being changed -- every save from the edit form carries
  // the user's current (possibly unchanged) shiftSchedule along with it, so a
  // presence check alone would block every unrelated edit to a temp user.
  if (data.shiftSchedule !== undefined) {
    const willBeTemporary = data.isTemporary !== undefined ? !!data.isTemporary : !!oldUser.isTemporary;
    if (willBeTemporary) {
      const newScheduleStr = JSON.stringify(data.shiftSchedule || {});
      const oldScheduleStr = JSON.stringify(parseJSON(oldUser.shiftSchedule, {}));
      if (newScheduleStr !== oldScheduleStr) {
        throw new ApiError("Shift scheduling is not allowed for temporary users", 400);
      }
    }
  }

  // Operator records (STUDENT role, incl. Dojo candidates): mandatory employee fields that are
  // already filled in can't be blanked, and changed values must be well-formed.
  if ((data.role ?? oldUser.role) === "STUDENT") {
    const employeeUpdateError = getEmployeeUpdateError(oldUser, data);
    if (employeeUpdateError) throw new ApiError(employeeUpdateError, 400);
    if (data.phoneNumber !== undefined && isValidPhoneNumber(data.phoneNumber)) {
      data.phoneNumber = normalizePhoneNumber(data.phoneNumber);
    }
    if (data.gender) data.gender = normalizeGender(data.gender);
  }

  // Enforce permission to change status
  if (data.status !== undefined && data.status !== oldUser.status) {
    if (!hasPermission(req.user, SYSTEM_PERMISSIONS.USER_CHANGE_STATUS)) {
      throw new ApiError("You do not have permission to change user status", 403);
    }
  }

  // If station is being updated, sync currentLevel with the skill level for that station's sub-section.
  // Never drop an existing currentLevel to null just because the new sub-section has no recorded
  // skill yet (e.g. a Mentor with currentLevel L3 being assigned their first station) — preserve it
  // and seed currentSkill for the new sub-section so the two stay consistent going forward.
  if (data.stationId && data.stationId !== oldUser.stationId) {
    const currentSkillMap = parseJSON(oldUser.currentSkill, {});
    const [machRows] = await executeQuery("SELECT subSectionId FROM machines WHERE id = ?", [data.stationId]);
    const subSecId = machRows.length > 0 ? machRows[0].subSectionId : null;
    
    // If a level was explicitly passed in the request, preserve it and seed it into the new sub-section mapping
    if (data.currentLevel !== undefined && data.currentLevel) {
      if (subSecId) currentSkillMap[subSecId] = data.currentLevel;
    } else {
      // Fall back to resolving the level from the sub-section history or old level
      if (subSecId && currentSkillMap[subSecId]) {
        data.currentLevel = currentSkillMap[subSecId];
      } else if (oldUser.currentLevel) {
        data.currentLevel = oldUser.currentLevel;
        if (subSecId) currentSkillMap[subSecId] = oldUser.currentLevel;
      } else {
        data.currentLevel = null;
      }
    }
    data.currentSkill = currentSkillMap;
  }

  // Auto-set leavingDate if status is changed to LEFT and no date is provided
  if (data.status === "LEFT" && !data.leavingDate && oldUser.status !== "LEFT") {
    data.leavingDate = new Date().toISOString().split('T')[0];
  }

  // Reset leaving details if status is changed from LEFT to an active status (like PRESENT or ON_LEAVE).
  // The rejoining date is always recorded in statusHistory (via rejoiningDate below), but the
  // main joiningDate column is frozen once it has a value -- only backfilled if it was empty --
  // so it keeps reading as the user's original hire date across rejoin cycles.
  // A direct admin edit of the leaving reason (outside the Left Request flow) is effectively the
  // HR-confirmed reason -- mirror it so reasonOfLeavingByHr doesn't go stale against reasonOfLeaving.
  if (data.reasonOfLeaving !== undefined && data.reasonOfLeavingByHr === undefined
      && (data.reasonOfLeaving || null) !== (oldUser.reasonOfLeaving || null)) {
    data.reasonOfLeavingByHr = data.reasonOfLeaving || null;
  }

  let rejoiningDate = null;
  if (data.status !== undefined && data.status !== "LEFT" && oldUser.status === "LEFT") {
    data.leavingDate = null;
    data.reasonOfLeaving = null;
    data.reasonOfLeavingByHr = null;
    data.reasonOfLeavingByDept = null;
    data.leftDepartmentName = null;

    rejoiningDate = await resolveRejoiningDate({
      userId: oldUser.id,
      requestedDate: data.rejoiningDate || data.joiningDate,
      oldJoiningDate: oldUser.joiningDate,
      oldLeavingDate: oldUser.leavingDate,
    });

    if (oldUser.joiningDate) {
      delete data.joiningDate; // preserve the original joining date already on file
    } else {
      data.joiningDate = rejoiningDate;
    }
  }

  // Checked against the *effective* post-update values (incoming value, else what is already
  // on file) so editing only one of the two dates can't slip past, and placed after the
  // auto-set/clear logic above so it sees the leavingDate that will actually be written.
  assertJoiningNotAfterLeaving(
    data.joiningDate !== undefined ? data.joiningDate : oldUser.joiningDate,
    data.leavingDate !== undefined ? data.leavingDate : oldUser.leavingDate
  );

  const cleanId =(val) => (val === "0" || val === 0 || !val || val === 'null' || val === 'undefined') ? null : parseInt(val);

  // Clean IDs in request data
  if (data.departmentId !== undefined) data.departmentId = cleanId(data.departmentId);
  if (data.sectionId !== undefined) data.sectionId = cleanId(data.sectionId);
  if (data.lineId !== undefined) data.lineId = cleanId(data.lineId);
  if (data.subSectionId !== undefined) data.subSectionId = cleanId(data.subSectionId);
  if (data.stationId !== undefined) data.stationId = cleanId(data.stationId);
  if (data.expectedHandover !== undefined) {
    data.expectedHandover = (data.expectedHandover === "" || !data.expectedHandover) ? null : data.expectedHandover;
  }

  // Promotion Logic: If transitioning from temporary to permanent
  if (oldUser.isTemporary && data.isTemporary === false) {
    // Copy target values to actual fields if they are not being explicitly overridden in the request
    data.departmentId = data.departmentId !== null && data.departmentId !== undefined ? data.departmentId : oldUser.targetDeptId;
    data.sectionId = data.sectionId !== null && data.sectionId !== undefined ? data.sectionId : oldUser.targetSectionId;
    data.lineId = data.lineId !== null && data.lineId !== undefined ? data.lineId : oldUser.targetLineId;
    data.subSectionId = data.subSectionId !== null && data.subSectionId !== undefined ? data.subSectionId : oldUser.targetSubSectionId;
    data.stationId = data.stationId !== null && data.stationId !== undefined ? data.stationId : oldUser.targetStationId;

    // Clear target fields
    data.targetDeptId = null;
    data.targetSectionId = null;
    data.targetLineId = null;
    data.targetSubSectionId = null;
    data.targetStationId = null;
  } else if (data.isTemporary || (data.isTemporary === undefined && oldUser.isTemporary)) {
    // If user is/remains temporary, ensure assignments go to target fields
    if (data.departmentId !== undefined) { data.targetDeptId = data.departmentId; data.departmentId = null; }
    if (data.sectionId !== undefined) { data.targetSectionId = data.sectionId; data.sectionId = null; }
    if (data.lineId !== undefined) { data.targetLineId = data.lineId; data.lineId = null; }
    if (data.subSectionId !== undefined) { data.targetSubSectionId = data.subSectionId; data.subSectionId = null; }
    if (data.stationId !== undefined) { data.targetStationId = data.stationId; data.stationId = null; }
  }

  // Enforce hierarchy cascade: if a parent level ends up NULL, its children must be NULL too.
  // This is a partial-update (PATCH) endpoint, so `data` may omit fields entirely — cascade
  // against the *effective* post-update state (falling back to oldUser for anything `data`
  // doesn't touch), then write back only what the cascade actually changed so it's picked up
  // by the fieldsToUpdate loop below.
  const effective = {
    sectionId: data.sectionId !== undefined ? data.sectionId : oldUser.sectionId,
    lineId: data.lineId !== undefined ? data.lineId : oldUser.lineId,
    subSectionId: data.subSectionId !== undefined ? data.subSectionId : oldUser.subSectionId,
    stationId: data.stationId !== undefined ? data.stationId : oldUser.stationId,
    lines: data.lines !== undefined ? parseArray(data.lines) : parseArray(oldUser.lines),
    subSections: data.subSections !== undefined ? parseArray(data.subSections) : parseArray(oldUser.subSections),
    stations: data.stations !== undefined ? parseArray(data.stations) : parseArray(oldUser.stations),
    targetSectionId: data.targetSectionId !== undefined ? data.targetSectionId : oldUser.targetSectionId,
    targetLineId: data.targetLineId !== undefined ? data.targetLineId : oldUser.targetLineId,
    targetSubSectionId: data.targetSubSectionId !== undefined ? data.targetSubSectionId : oldUser.targetSubSectionId,
    targetStationId: data.targetStationId !== undefined ? data.targetStationId : oldUser.targetStationId,
  };
  const before = { ...effective, lines: [...effective.lines], subSections: [...effective.subSections], stations: [...effective.stations] };
  applyHierarchyCascade(effective);

  if (effective.lineId !== before.lineId) { data.lineId = effective.lineId; data.lines = effective.lines; }
  if (effective.subSectionId !== before.subSectionId) { data.subSectionId = effective.subSectionId; data.subSections = effective.subSections; }
  if (effective.stationId !== before.stationId) { data.stationId = effective.stationId; data.stations = effective.stations; }
  if (effective.targetLineId !== before.targetLineId) data.targetLineId = effective.targetLineId;
  if (effective.targetSubSectionId !== before.targetSubSectionId) data.targetSubSectionId = effective.targetSubSectionId;
  if (effective.targetStationId !== before.targetStationId) data.targetStationId = effective.targetStationId;

  // If the admin is directly editing currentLevel (not via the station-change sync above, which
  // already keeps currentSkill in step), mirror the new level into currentSkill for whichever
  // sub-section is currently active — same resolution formatUser uses (subSectionId, else
  // targetSubSectionId for temporary users) — so a manual level bump doesn't drift out of sync
  // with the per-station skill map. Users with no active sub-section (e.g. Mentors) have nothing
  // to write into, so currentLevel alone remains the source of truth for them.
  const stationChanged = data.stationId && data.stationId !== oldUser.stationId;
  if (!stationChanged && data.currentLevel !== undefined && data.currentLevel && data.currentLevel !== oldUser.currentLevel) {
    const activeSubSecId = effective.subSectionId || effective.targetSubSectionId;
    if (activeSubSecId) {
      const currentSkillMap = data.currentSkill !== undefined ? parseJSON(data.currentSkill, {}) : parseJSON(oldUser.currentSkill, {});
      currentSkillMap[activeSubSecId] = data.currentLevel;
      data.currentSkill = currentSkillMap;
    }
  }

  // Checked against the *effective* post-update values, since status===LEFT auto-sets/
  // clears leavingDate above. Transitioning into LEFT (or a plain date correction) updates
  // the last history entry in place; rejoining from LEFT appends a new one.
  const updatedStatusHistory = getUpdatedStatusHistory(
    oldUser.statusHistory,
    { status: oldUser.status, joiningDate: oldUser.joiningDate, leavingDate: oldUser.leavingDate },
    // rejoiningDate (set above when LEFT -> active) always wins here, even when the main
    // joiningDate column itself was frozen/deleted from `data`.
    { status: data.status, joiningDate: rejoiningDate ?? data.joiningDate, leavingDate: data.leavingDate },
    { changedBy: req.user?.id, changedByName: req.user?.fullName }
  );
  if (updatedStatusHistory) {
    updates.push("statusHistory = ?");
    values.push(JSON.stringify(updatedStatusHistory));
  }

  // Unit: keep unitId and the legacy `unit` text in step. Under enforcement only the SuperAdmin
  // may change a user's unit, and only when the user's department belongs to the new unit
  // (otherwise the Units page transfer, which clears the old unit's hierarchy, is the way).
  if (data.unit !== undefined || data.unitId !== undefined) {
    const newUnit = await resolveUserUnit({ unitId: data.unitId, unit: data.unit ?? oldUser.unit });
    const oldUnitId = oldUser.unitId === null || oldUser.unitId === undefined ? null : Number(oldUser.unitId);
    if (!newUnit || newUnit.id === oldUnitId) {
      delete data.unitId;
      if (newUnit && data.unit !== undefined && (await findUnitByKey(data.unit))?.id !== newUnit.id) delete data.unit;
    } else {
      if (isUnitIsolationEnforced()) {
        if (!isSuperAdmin(req.user)) throw new ApiError("Only the SuperAdmin can move a user to another unit.", 403);
        const effectiveDeptId = data.departmentId !== undefined ? data.departmentId : oldUser.departmentId;
        if (effectiveDeptId && (await getDepartmentUnitId(effectiveDeptId)) !== newUnit.id) {
          throw new ApiError(`This user's department is not in ${newUnit.name}. Use Units > move user, which also clears the old unit's assignments.`, 400);
        }
      }
      data.unitId = newUnit.id;
      data.unit = legacyUnitText(newUnit);
    }
  }

  for (const f of fieldsToUpdate) {
    if (data[f] !== undefined) {
      if (f === "userName") {
        const [ex] = await executeQuery("SELECT id FROM users WHERE userName = ? AND id != ?", [data[f].toLowerCase(), userId]);
        if (ex.length) throw new ApiError("Username already in use", 400);
        updates.push("userName = ?"); values.push(data[f].toLowerCase());
      } else if (f === "phoneNumber" && data[f]) {
        updates.push("phoneNumber = ?"); values.push(data[f]);
      } else if (f === "phoneNumber" && !data[f]) {
        updates.push("phoneNumber = NULL");
      } else if (f === "idCard" && data[f]) {
        const [ex] = await executeQuery("SELECT id FROM users WHERE idCard = ? AND id != ?", [data[f], userId]);
        if (ex.length) throw new ApiError("ID Card already in use", 400);
        updates.push("idCard = ?"); values.push(data[f]);
      } else if (f === "idCard" && !data[f]) {
        updates.push("idCard = NULL");
      } else if (f === "email") {
        const emailVal = (data[f] && data[f].trim()) ? data[f].trim().toLowerCase() : null;
        if (emailVal) {
          updates.push("email = ?");
          values.push(emailVal);
        } else {
          updates.push("email = NULL");
        }
      } else if (f === "departmentId") {
        updates.push("departmentId = ?"); values.push(data[f] || null);
        if (data[f]) {
          const [dept] = await executeQuery("SELECT name FROM departments WHERE id = ?", [data[f]]);
          if (dept.length) { updates.push("department = ?"); values.push(dept[0].name); }
        } else {
          updates.push("department = NULL");
        }
      } else if (f === "sectionId") {
        updates.push("sectionId = ?"); values.push(data[f] || null);
        if (data[f]) {
          const [sec] = await executeQuery("SELECT name FROM [sections] WHERE id = ?", [data[f]]);
          if (sec.length) { updates.push("section = ?"); values.push(sec[0].name); }
        } else {
          updates.push("section = NULL");
        }
      } else if (f === "lineId") {
        updates.push("lineId = ?"); values.push(data[f] || null);
        if (data[f]) {
          const [ln] = await executeQuery("SELECT name FROM [lines] WHERE id = ?", [data[f]]);
          if (ln.length) { updates.push("line = ?"); values.push(ln[0].name); }
        } else {
          updates.push("line = NULL");
        }
      } else if (f === "subSectionId") {
        updates.push("subSectionId = ?"); values.push(data[f] || null);
        if (data[f]) {
          const [ss] = await executeQuery("SELECT name FROM sub_sections WHERE id = ?", [data[f]]);
          if (ss.length) { updates.push("sub_section = ?"); values.push(ss[0].name); }
        } else {
          updates.push("sub_section = NULL");
        }
      } else if (f === "stationId") {
        updates.push("stationId = ?"); values.push(data[f] || null);
        if (data[f]) {
          const [st] = await executeQuery("SELECT name FROM machines WHERE id = ?", [data[f]]);
          if (st.length) { updates.push("stationNo = ?"); values.push(st[0].name); }
        } else {
          updates.push("stationNo = NULL");
        }
      } else if (f === "departments") {
        updates.push("departments = ?");
        values.push(JSON.stringify(parseArray(data[f])));
      } else if (f === "stations") {
        updates.push("stations = ?");
        values.push(JSON.stringify(parseArray(data[f])));
      } else if (f === "sections") {
        updates.push("sections = ?");
        values.push(JSON.stringify(parseArray(data[f])));
      } else if (f === "lines") {
        updates.push("lines = ?");
        values.push(JSON.stringify(parseArray(data[f])));
      } else if (f === "subSections") {
        updates.push("subSections = ?");
        values.push(JSON.stringify(parseArray(data[f])));
      } else if (f === "shiftSchedule") {
        updates.push("shiftSchedule = ?");
        values.push(JSON.stringify(typeof data[f] === 'object' && data[f] !== null ? data[f] : {}));
      } else if (f === "currentSkill") {
        updates.push("currentSkill = ?");
        values.push(JSON.stringify(parseJSON(data[f], {})));
      } else {
        updates.push(`${f} = ?`);
        values.push(['isEmployee', 'isAdmin', 'isTrainer', 'isMentor', 'isSupervisor', 'isIncharge', 'isTemporary'].includes(f) ? (data[f] ? 1 : 0) : (data[f] === undefined ? null : data[f]));
      }
    }
  }

  if (updates.length > 1) {
    await executeQuery(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, [...values, userId]);

    const resultIsEmployee = data.isEmployee !== undefined ? (data.isEmployee ? 1 : 0) : oldUser.isEmployee;
    const resultRole = data.role !== undefined ? data.role : oldUser.role;
    const resultIsTrainer = data.isTrainer !== undefined ? (data.isTrainer ? 1 : 0) : oldUser.isTrainer;
    const isStudentLike = resultIsEmployee || (resultRole === 'CUSTOM' && !resultIsTrainer);
    if (isStudentLike) {
      const changedFields = fieldsToUpdate.filter(f => data[f] !== undefined);
      logAudit(req.user?.id, "UPDATE_STUDENT", { studentId: userId, changedFields }, { resourceType: "User", resourceId: userId, req })
        .catch(err => console.error("logAudit(UPDATE_STUDENT) failed:", err.message));
    }
  }

  // Keep dojo_stage_history current when a change could affect Dojo Temporary metrics — status,
  // joining/leaving dates, department, gender, or the isTemporary flag itself. Non-blocking so it
  // never adds to this request's latency. Syncs today plus every joiningDate/leavingDate value
  // written or overwritten, so both a live status change and a retroactive date correction land.
  const dojoRelevantFields = ['status', 'leavingDate', 'joiningDate', 'isTemporary', 'targetDeptId', 'gender'];
  const wasOrIsTemporary = !!oldUser.isTemporary || data.isTemporary === true || data.isTemporary === 1;
  if (wasOrIsTemporary && dojoRelevantFields.some(f => data[f] !== undefined)) {
    const toDateStr = (d) => (typeof d === 'string' ? d.split('T')[0] : new Date(d).toISOString().split('T')[0]);
    const datesToSync = new Set([new Date().toISOString().split('T')[0]]);
    [data.joiningDate, oldUser.joiningDate, data.leavingDate, oldUser.leavingDate].forEach(d => {
      if (d) datesToSync.add(toDateStr(d));
    });
    for (const d of datesToSync) {
      DojoStageHistory.syncDate(d, { syncedBy: 'updateUser' })
        .catch(err => logger.error(`[updateUser] DojoStageHistory.syncDate(${d}) failed`, err));
    }
  }

  // Trigger Hierarchy Sync
  // Note: status is intentionally excluded — sync queries below only filter on isDeleted/role,
  // never on status, so a status-only change (e.g. Mark as Left) has nothing to resync and
  // running this cascade for it was pure wasted latency.
  if (data.lineId || data.subSectionId || data.stationId || data.lines !== undefined || data.subSections !== undefined || data.sections !== undefined || data.isDeleted !== undefined) {
    try {
      const SubSection = (await import("../models/subSection.model.js")).default;
      const Line = (await import("../models/line.model.js")).default;
      const Section = (await import("../models/section.model.js")).default;

      const [u] = await executeQuery(
        "SELECT lineId, subSectionId, sectionId, lines, subSections, sections FROM users WHERE id = ?",
        [userId]
      );

      if (u.length > 0) {
        const affectedSubSectionIds = new Set();
        const affectedLineIds = new Set();
        const affectedSectionIds = new Set();

        if (u[0].subSectionId) affectedSubSectionIds.add(u[0].subSectionId);
        if (u[0].lineId) affectedLineIds.add(u[0].lineId);
        if (u[0].sectionId) affectedSectionIds.add(u[0].sectionId);

        // Include all IDs from the new JSON arrays
        parseArray(u[0].subSections).map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedSubSectionIds.add(id));
        parseArray(u[0].lines).map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedLineIds.add(id));
        parseArray(u[0].sections).map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedSectionIds.add(id));

        // Also sync old values from before the update (oldUser)
        if (oldUser.subSectionId) affectedSubSectionIds.add(parseInt(oldUser.subSectionId));
        if (oldUser.lineId) affectedLineIds.add(parseInt(oldUser.lineId));
        if (oldUser.sectionId) affectedSectionIds.add(parseInt(oldUser.sectionId));
        parseArray(oldUser.subSections).map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedSubSectionIds.add(id));
        parseArray(oldUser.lines).map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedLineIds.add(id));
        parseArray(oldUser.sections).map(id => parseInt(id)).filter(id => !isNaN(id)).forEach(id => affectedSectionIds.add(id));

        for (const subSecId of affectedSubSectionIds) {
          await SubSection.syncUserList(subSecId);
        }
        for (const lineId of affectedLineIds) {
          await Line.syncUserList(lineId);
        }
        for (const sectionId of affectedSectionIds) {
          await Section.syncUserList(sectionId);
        }
      }
    } catch (error) {
      console.error(`Failed to trigger hierarchy sync in updateUser: ${error.message}`);
    }
  }

  // Sync stations to machine_assignments
  if (data.stations !== undefined) {
    try {
      const stations = parseArray(data.stations);
      const targetStationIds = stations.map(id => parseInt(id)).filter(id => !isNaN(id));
      
      const [existingAssignments] = await executeQuery(
        "SELECT machine_id FROM machine_assignments WHERE user_id = ?",
        [userId]
      );
      const existingStationIds = existingAssignments.map(a => a.machine_id);
      
      const toInsert = targetStationIds.filter(id => !existingStationIds.includes(id));
      const toDelete = existingStationIds.filter(id => !targetStationIds.includes(id));
      
      const affectedSubSectionIds = new Set();
      const allStationIdsToCheck = [...new Set([...targetStationIds, ...existingStationIds])];
      if (allStationIdsToCheck.length > 0) {
        const [machines] = await executeQuery(
          `SELECT id, subSectionId FROM machines WHERE id IN (${allStationIdsToCheck.join(',')})`
        );
        machines.forEach(m => {
          if (m.subSectionId) affectedSubSectionIds.add(m.subSectionId);
        });
      }
      
      const assignedBy = req.user?.id || null;
      for (const stationId of toInsert) {
        await executeQuery(
          "INSERT INTO machine_assignments (user_id, machine_id, assigned_by) VALUES (?, ?, ?)",
          [userId, stationId, assignedBy]
        );
      }
      
      if (toDelete.length > 0) {
        await executeQuery(
          `DELETE FROM machine_assignments WHERE user_id = ? AND machine_id IN (${toDelete.join(',')})`,
          [userId]
        );
      }
      
      const SubSection = (await import("../models/subSection.model.js")).default;
      for (const subSecId of affectedSubSectionIds) {
        await SubSection.syncUserList(subSecId);
      }
    } catch (e) {
      console.error("Error syncing stations in updateUser:", e.message);
    }
  } else if (data.stationId) {
    // Legacy single assignment fallback
    try {
      const [existing] = await executeQuery(
        "SELECT id FROM machine_assignments WHERE user_id = ? AND machine_id = ?",
        [userId, data.stationId]
      );
      if (existing.length === 0) {
        await executeQuery(
          "INSERT INTO machine_assignments (user_id, machine_id, assigned_by) VALUES (?, ?, ?)",
          [userId, data.stationId, req.user?.id || null]
        );
      }
      
      const [machineInfo] = await executeQuery("SELECT subSectionId FROM machines WHERE id = ?", [data.stationId]);
      if (machineInfo.length > 0 && machineInfo[0].subSectionId) {
        const SubSection = (await import("../models/subSection.model.js")).default;
        await SubSection.syncUserList(machineInfo[0].subSectionId);
      }
    } catch (e) {
      console.error("Error syncing station assignment in updateUser:", e.message);
    }
  }

  if (data.departments) {
    const departments = parseArray(data.departments);
    await handleInstructorAssignments(userId, departments);
  }

  const [updated] = await executeQuery(`
    SELECT u.*, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName, ma.assignments,
           cr.name as customRoleName, cr.color as customRoleColor, cr.allowedPages as customRoleAllowedPages
    FROM users u 
    ${getHierarchyJoinSQL}
    LEFT JOIN custom_roles cr ON u.customRoleId = cr.id
    WHERE u.id = ?
  `, [userId]);

  const finalUser = formatUser(updated[0]);
  if (updated[0].customRoleId) {
    finalUser.customRole = {
      id: updated[0].customRoleId,
      name: updated[0].customRoleName,
      color: updated[0].customRoleColor,
      allowedPages: parseJSON(updated[0].customRoleAllowedPages, []),
    };
  }

  // user_hierarchy_snapshots has no live reader (see report.controller.js's unwired
  // getUserHierarchySnapshot); kept fresh via the 30-min background sync in
  // UserHierarchySnapshot.init() instead of rebuilding on every mutation.

  res.json(new ApiResponse(200, finalUser, "User updated successfully"));
});

/**
 * Admin Change Password (admin resets another user's password without knowing the current one)
 */
export const adminChangePassword = asyncHandler(async (req, res) => {
  if (!(req.user?.isAdmin === 1 || req.user?.isAdmin === true || req.user?.role === 'SUPERADMIN')) {
    throw new ApiError("You do not have permission to reset user passwords", 403);
  }

  const { newPassword, confirmPassword } = req.body;

  if (!newPassword || !confirmPassword) {
    throw new ApiError("New password and confirm password are required", 400);
  }
  if (newPassword.length < 6) {
    throw new ApiError("New password must be at least 6 characters long", 400);
  }
  if (newPassword !== confirmPassword) {
    throw new ApiError("New password and confirm password do not match", 400);
  }

  const dbPool = await poolPromise;
  if (!dbPool) {
    const existingLocal = findLocalUserById(req.params.id);
    if (!existingLocal) throw new ApiError("User not found", 404);
    const bcrypt = (await import("bcryptjs")).default;
    const hashedPassword = await bcrypt.hash(String(newPassword), 10);
    updateLocalUser(req.params.id, { password: hashedPassword, refreshToken: null });
    return res.json(new ApiResponse(200, null, "Password reset successfully"));
  }

  const User = (await import("../models/auth.model.js")).default;
  const targetUser = await User.findById(req.params.id);
  if (!targetUser) throw new ApiError("User not found", 404);

  targetUser.password = newPassword;
  targetUser.refreshToken = null;
  await targetUser.save();

  logAudit(req.user.id, "ADMIN_CHANGE_PASSWORD", { targetUserId: targetUser.id, targetUserName: targetUser.userName }, { resourceType: "User", resourceId: targetUser.id, req })
    .catch(err => console.error("logAudit(ADMIN_CHANGE_PASSWORD) failed:", err.message));

  res.json(new ApiResponse(200, null, "Password reset successfully"));
});

/**
 * Delete User
 */
export const deleteUser = asyncHandler(async (req, res) => {
  const userId = req.params.id;

  const [rows] = await executeQuery("SELECT id, avatar, role, isEmployee, isTrainer, fullName FROM users WHERE id = ?", [userId]);
  if (rows.length === 0) throw new ApiError("User not found", 404);

  const avatar = parseJSON(rows[0].avatar);
  if (avatar?.url && avatar.url.startsWith('/uploads/')) {
    await deleteFromLocal(avatar.url);
  }

  const isStudentLike = rows[0].isEmployee || (rows[0].role === 'CUSTOM' && !rows[0].isTrainer);
  const targetFullName = rows[0].fullName;

  if (req.user.role === "SUPERADMIN" || req.user.role === "ADMIN") {
    // Before permanent delete, get hierarchy assignments to cleanup
    const [user] = await executeQuery(
      "SELECT departmentId, sectionId, lineId, subSectionId, sections, lines, subSections, stations FROM users WHERE id = ?",
      [userId]
    );

    const { affectedSubSectionIds, affectedLineIds, affectedSectionIds } = await collectHierarchySyncTargets(user[0]);

    // machine_assignments has no FK to users, so it doesn't cascade on delete - clean it up explicitly
    await executeQuery("DELETE FROM machine_assignments WHERE user_id = ?", [userId]);
    await executeQuery("DELETE FROM users WHERE id = ?", [userId]);
    await logAudit(req.user.id, "DELETE_USER_PERMANENT", { userId }, { req });
    if (isStudentLike) {
      logAudit(req.user.id, "DELETE_STUDENT_PERMANENT", { studentId: userId, fullName: targetFullName }, { resourceType: "User", resourceId: userId, req })
        .catch(err => console.error("logAudit(DELETE_STUDENT_PERMANENT) failed:", err.message));
    }

    await removeUsersFromDepartmentAssignments([userId]);
    await syncHierarchyUserLists(affectedSubSectionIds, affectedLineIds, affectedSectionIds);
  } else {
    const [user] = await executeQuery(
      "SELECT sectionId, lineId, subSectionId, sections, lines, subSections, stations FROM users WHERE id = ?",
      [userId]
    );
    const { affectedSubSectionIds, affectedLineIds, affectedSectionIds } = await collectHierarchySyncTargets(user[0]);

    await executeQuery("UPDATE users SET isDeleted = 1 WHERE id = ?", [userId]);
    await logAudit(req.user.id, "DELETE_USER_SOFT", { userId }, { req });
    if (isStudentLike) {
      logAudit(req.user.id, "DELETE_STUDENT_SOFT", { studentId: userId, fullName: targetFullName }, { resourceType: "User", resourceId: userId, req })
        .catch(err => console.error("logAudit(DELETE_STUDENT_SOFT) failed:", err.message));
    }

    // A soft-deleted user must drop out of department/section/line/sub-section membership too
    await removeUsersFromDepartmentAssignments([userId]);
    await syncHierarchyUserLists(affectedSubSectionIds, affectedLineIds, affectedSectionIds);
  }

  // user_hierarchy_snapshots has no live reader (see report.controller.js's unwired
  // getUserHierarchySnapshot); kept fresh via the 30-min background sync in
  // UserHierarchySnapshot.init() instead of rebuilding on every mutation.

  res.json(new ApiResponse(200, null, "User deleted successfully"));
});

/**
 * Update Profile (Self)
 */
export const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phoneNumber, email } = req.body;
  const userId = req.user.id;

  const [rows] = await executeQuery("SELECT id, phoneNumber FROM users WHERE id = ?", [userId]);
  if (rows.length === 0) throw new ApiError("User not found", 404);

  let updates = ["updatedAt = GETDATE()"];
  let values = [];
  if (fullName) { updates.push("fullName = ?"); values.push(fullName); }
  if (phoneNumber !== undefined) { updates.push("phoneNumber = ?"); values.push(phoneNumber || null); }
  if (email && validator.isEmail(email)) { updates.push("email = ?"); values.push(email.toLowerCase()); }

  if (updates.length > 1) {
    await executeQuery(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, [...values, userId]);
  }

  const [updated] = await executeQuery("SELECT id, fullName, email, phoneNumber, role, department, createdAt, avatar FROM users WHERE id = ?", [userId]);
  res.json(new ApiResponse(200, formatUser(updated[0]), "Profile updated successfully!"));
});

/**
 * Update Avatar
 */
export const updateAvatar = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [rows] = await executeQuery("SELECT id, avatar FROM users WHERE id = ?", [userId]);
  if (rows.length === 0) throw new ApiError("User not found", 404);

  let user = rows[0];
  const oldAvatar = parseJSON(user.avatar);

  if (req.file) {
    if (oldAvatar?.url && oldAvatar.url.startsWith('/uploads/')) {
      await deleteFromLocal(oldAvatar.url);
    }

    const result = await saveToLocal(req.file, 'avatars');
    if (!result.success) throw new ApiError(result.error, 500);

    const newAvatar = { url: result.url };
    await executeQuery("UPDATE users SET avatar = ? WHERE id = ?", [JSON.stringify(newAvatar), userId]);

    res.json(new ApiResponse(200, { avatar: newAvatar }, "Avatar updated successfully"));
  } else {
    throw new ApiError("No file provided", 400);
  }
});

/**
 * Get All Instructors
 */
export const getAllInstructors = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const offset = (page - 1) * limit;

  let whereClauses = ["u.isTrainer = 1", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
  let params = [];
  const { dateFrom, dateTo, status, shift, date } = req.query;

  const upperStatus = (status || "").toUpperCase();

  let attendanceJoinSQL = "";
  let attendanceParams = [];

  if (dateFrom || dateTo || (date && date !== "all")) {
    let start = dateFrom || dateTo || date;
    let end = dateTo || dateFrom || date;

    // Optimization: Push status filter into subquery
    const subqueryStatusFilter = upperStatus === "PRESENT" ? "AND status IN ('P', 'PRESENT', 'Present')" : "";

    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT userId, 
               MAX(status) as logStatus, 
               MAX(shift) as logShift,
               MAX([date]) as logDate,
               COUNT(CASE WHEN status IN ('P', 'PRESENT', 'Present') THEN 1 END) as presentDaysCount
        FROM attendance_logs 
        WHERE [date] BETWEEN ? AND ? ${subqueryStatusFilter}
        GROUP BY userId
      ) al ON u.id = al.userId
    `;
    attendanceParams = [start, end];
  } else {
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT NULL as logStatus, NULL as logShift, NULL as logDate, 0 as presentDaysCount, NULL as userId
      ) al ON 1=0
    `;
  }

  if (upperStatus === "PRESENT") {
    if (dateFrom && dateTo) whereClauses.push("al.presentDaysCount > 0");
    else whereClauses.push("al.logStatus IN ('P', 'PRESENT', 'Present')");
  } else if (upperStatus === "ABSENT") {
    if (dateFrom && dateTo) whereClauses.push("(al.userId IS NULL OR al.presentDaysCount = 0)");
    else whereClauses.push("(al.userId IS NULL OR al.logStatus = 'Absent' OR al.logStatus NOT IN ('P', 'PRESENT', 'Present'))");
  } else if (status) {
    whereClauses.push("u.status = ?");
    params.push(status);
  }

  if (shift) {
    if (dateFrom || date) whereClauses.push("al.logShift = ?");
    else whereClauses.push("u.shift = ?");
    params.push(shift);
  }

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;

  const [cnt] = await executeQuery(`SELECT COUNT(*) as total FROM users u ${getHierarchyJoinSQL} ${attendanceJoinSQL} ${whereSQL}`, [...attendanceParams, ...params]);
  const [instructors] = await executeQuery(`
    SELECT u.*, d.id as actualDeptId, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName,
           al.logShift, al.logStatus, al.logDate
    FROM users u ${getHierarchyJoinSQL} ${attendanceJoinSQL} ${whereSQL}
    ORDER BY u.createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
  `, [...attendanceParams, ...params, offset, limit]);

  res.json(new ApiResponse(200, {
    users: instructors.map(formatUser),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit)
  }, "Instructors fetched successfully"));
});

/**
 * Get All Students/Operators
 */
export const getAllStudents = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 3000);
  const offset = (page - 1) * limit;

  const dbPool = await poolPromise;
  if (!dbPool) { return res.status(503).json({ success: false, message: "Database unavailable. Please try again later." }); }

  let whereClauses = [
    "((u.isEmployee = 1) OR (u.role = 'CUSTOM' AND (u.isTrainer = 0 OR u.isTrainer IS NULL)))",
    "(u.isTrainer = 0 OR u.isTrainer IS NULL)"
  ];
  if (req.query.includeDeleted !== "true") {
    whereClauses.push("(u.isDeleted = 0 OR u.isDeleted IS NULL)");
  }
  let params = [];
  if (req.query.ignoreShutter !== "true") {
    whereClauses.push(
      `(u.designation IS NULL OR u.designation = '' OR u.isTemporary = 1 OR ${getDesignationShutterExclusionCondition("u")})`
    );
  }
  if (req.query.dojoHandoverPassedOnly === "true") {
    const dojoClause = await buildDojoHandoverPassedClause(req.query.departmentId);
    whereClauses.push(dojoClause.sql);
    params.push(...dojoClause.params);
  }

  const isDojoVal = req.query.isDojo === "true" || req.query.isDojo === true;
  if (isDojoVal) {
    whereClauses.push("(u.isTemporary = 1)");
    const quizTargetSections = parseIdArray(req.query.quizTargetSections);
    const quizTargetDepts = parseIdArray(req.query.quizTargetDepts);
    if (quizTargetSections.length) {
      const ph = quizTargetSections.map(() => "?").join(",");
      whereClauses.push(`u.targetSectionId IN (${ph})`);
      params.push(...quizTargetSections);
    } else if (quizTargetDepts.length) {
      const ph = quizTargetDepts.map(() => "?").join(",");
      whereClauses.push(`u.targetDeptId IN (${ph})`);
      params.push(...quizTargetDepts);
    }
  } else {
    if (req.query.includeTemporary === "true") {
      whereClauses.push("((u.isTemporary = 0 OR u.isTemporary IS NULL) OR u.isTemporary = 1)");
    } else if (req.query.includeTemporary === "only") {
      whereClauses.push("(u.isTemporary = 1)");
    } else {
      if (req.query.ojtApprovedOnly === "true" || req.query.ojtApprovedToday === "true" || req.query.dojoHandoverPassedOnly === "true") {
        whereClauses.push("((u.isTemporary = 0 OR u.isTemporary IS NULL) OR u.isTemporary = 1)");
      } else {
        whereClauses.push("(u.isTemporary = 0 OR u.isTemporary IS NULL)");
      }
    }
  }
  if (req.query.search) {
    const term = req.query.search.trim();
    whereClauses.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(`%${term}%`, `${term}%`, `${term}%`);
  }
  const deptIds = toIdList(req.query.departmentId);
  const sectIds = toIdList(req.query.sectionId);
  const lnIds = toIdList(req.query.lineId);
  const subSectIds = toIdList(req.query.subSectionId);
  const stnIds = toIdList(req.query.stationId);

  if (deptIds.length) {
    const ph = deptIds.map(() => "?").join(",");
    whereClauses.push(`d.id IN (${ph})`);
    params.push(...deptIds);
  }
  if (sectIds.length) {
    const ph = sectIds.map(() => "?").join(",");
    whereClauses.push(`s_res.sectionId IN (${ph})`);
    params.push(...sectIds);
  }
  if (lnIds.length) {
    const ph = lnIds.map(() => "?").join(",");
    whereClauses.push(`l_res.lineId IN (${ph})`);
    params.push(...lnIds);
  }
  if (subSectIds.length) {
    const ph = subSectIds.map(() => "?").join(",");
    whereClauses.push(`ss_res.subSectionId IN (${ph})`);
    params.push(...subSectIds);
  }
  if (stnIds.length) {
    const ph = stnIds.map(() => "?").join(",");
    whereClauses.push(`u.stationId IN (${ph})`);
    params.push(...stnIds);
  }
  if (req.query.sixteenDayApprovedOnly === "true") {
    whereClauses.push(`EXISTS (
      SELECT 1 FROM (
        SELECT studentId, approvedBy, verifiedBy,
               ROW_NUMBER() OVER (PARTITION BY studentId ORDER BY attemptNumber DESC, createdAt DESC) as rn
        FROM sixteen_day_monitorings
      ) latest_sdm
      WHERE latest_sdm.studentId = u.id
        AND latest_sdm.rn = 1
        AND latest_sdm.approvedBy LIKE '%Approved%'
        AND latest_sdm.approvedBy NOT LIKE '%Rejected%'
    )`);
  }
  if (req.query.ojtApprovedOnly === "true") {
    whereClauses.push(`(
      (u.ojt LIKE '%Pass%' OR u.ojt LIKE '%Approved%')
      OR EXISTS (
        SELECT 1 FROM on_job_trainings ojt
        WHERE (
          ojt.student = CAST(u.id AS NVARCHAR(50))
          OR (ojt.attendanceRecords LIKE '%' + u.empId + '%' AND u.empId IS NOT NULL AND u.empId != '')
          OR (ojt.attendanceRecords LIKE '%' + u.userName + '%' AND u.userName IS NOT NULL AND u.userName != '')
        )
        AND (ojt.result = 'Pass' OR ojt.result = 'Approved')
      )
    )`);
  }

  if (req.query.ojtApprovedToday === "true") {
    whereClauses.push(`EXISTS (
      SELECT 1 FROM OPENJSON(ISNULL(u.ojt, '[]'))
      WITH (
        result NVARCHAR(50) '$.result',
        approvedAt DATETIME '$.approvedAt'
      ) AS ojt_item
      WHERE (ojt_item.result = 'Pass' OR ojt_item.result = 'Approved')
        AND CAST(ojt_item.approvedAt AS DATE) = CAST(GETDATE() AS DATE)
    )`);
  }

  if (req.query.designation) {
    const designations = req.query.designation.split(",").map(d => d.trim()).filter(Boolean);
    if (designations.length > 0) {
      whereClauses.push(`u.designation IN (${designations.map(() => "?").join(",")})`);
      params.push(...designations);
    }
  }
  const passedTestPaperClauseStudents = buildPassedTestPaperClause(req);
  if (passedTestPaperClauseStudents) {
    whereClauses.push(passedTestPaperClauseStudents.sql);
    params.push(...passedTestPaperClauseStudents.params);
  }

  if (req.query.filterMultiSkillingLevels === "true") {
    const activeConfig = await CourseLevelConfig.getActiveConfig();
    if (activeConfig && activeConfig.levels) {
      const allowedLevels = activeConfig.levels
        .filter(l => l.includeInMultiSkilling === true || l.includeInMultiSkilling === 'true')
        .map(l => l.name);

      if (allowedLevels.length > 0) {
        const placeholders = allowedLevels.map(() => "?").join(",");
        // Mirror formatUser's level resolution: currentSkill[subSectionId] takes
        // precedence over the currentLevel column, which is only synced on station change.
        whereClauses.push(`
          COALESCE(
            JSON_VALUE(u.currentSkill, CONCAT('$."', COALESCE(u.subSectionId, u.targetSubSectionId), '"')),
            u.currentLevel
          ) IN (${placeholders})
        `);
        params.push(...allowedLevels);
      }
    }
  }

  const { dateFrom, dateTo, status, shift, date, joiningDateFrom, joiningDateTo, leavingDateFrom, leavingDateTo } = req.query;

  // "Present"/"Absent" (title-case) come from the Filters panel's attendance-based status
  // dropdown and mean "logged present/absent on this date/range" — distinct from "PRESENT"
  // (all-caps, from the tab bar and the employee-status dropdown), which means the user's
  // own `status` column reads PRESENT (or is unset), independent of attendance logs.
  const isAttendancePresent = status === "Present";
  const isAttendanceAbsent = status === "Absent";

  let attendanceJoinSQL = "";
  let attendanceParams = [];

  if (dateFrom || dateTo || (date && date !== "all")) {
    let start = dateFrom || dateTo || date;
    let end = dateTo || dateFrom || date;

    // Optimization: Push status filter into subquery
    const subqueryStatusFilter = isAttendancePresent ? "AND status IN ('P', 'PRESENT', 'Present')" : "";

    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT userId,
               MAX(status) as logStatus,
               MAX(shift) as logShift,
               MAX([date]) as logDate,
               COUNT(CASE WHEN status IN ('P', 'PRESENT', 'Present') THEN 1 END) as presentDaysCount
        FROM attendance_logs
        WHERE [date] BETWEEN ? AND ? ${subqueryStatusFilter}
        GROUP BY userId
      ) al ON u.id = al.userId
    `;
    attendanceParams = [start, end];
  } else {
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT NULL as logStatus, NULL as logShift, NULL as logDate, 0 as presentDaysCount, NULL as userId
      ) al ON 1=0
    `;
  }

  // Filter by the user's own joiningDate/leavingDate columns, independent of the
  // attendance-log dateFrom/dateTo range above.
  if (joiningDateFrom || joiningDateTo) {
    whereClauses.push("u.joiningDate BETWEEN ? AND ?");
    params.push(joiningDateFrom || "1900-01-01", joiningDateTo || "9999-12-31");
  }
  if (leavingDateFrom || leavingDateTo) {
    whereClauses.push("u.leavingDate BETWEEN ? AND ?");
    params.push(leavingDateFrom || "1900-01-01", leavingDateTo || "9999-12-31");
  }

  let statusParamAdded = false;
  let statusParamIndex = -1;

  if (isAttendancePresent) {
    if (dateFrom && dateTo) whereClauses.push("al.presentDaysCount > 0");
    else whereClauses.push("al.logStatus IN ('P', 'PRESENT', 'Present')");
  } else if (isAttendanceAbsent) {
    if (dateFrom && dateTo) whereClauses.push("(al.userId IS NULL OR al.presentDaysCount = 0)");
    else whereClauses.push("(al.userId IS NULL OR al.logStatus = 'Absent' OR al.logStatus NOT IN ('P', 'PRESENT', 'Present'))");
  } else if (status === "PRESENT") {
    // Employee-status "present": same definition as the Present Operators stat card
    // (counts/presentCount below) — anyone not LEFT/ON_LEAVE, treating unset status as present.
    whereClauses.push("(u.status IS NULL OR (u.status != 'LEFT' AND u.status != 'ON_LEAVE'))");
  } else if (status) {
    whereClauses.push("u.status = ?");
    params.push(status);
    statusParamAdded = true;
    statusParamIndex = params.length - 1;
  } else if (req.query.includeLeft !== "true" && req.query.isRejoin !== "true") {
    whereClauses.push("(u.status IS NULL OR u.status != 'LEFT')");
  }

  if (req.query.reasonOfLeaving === "Other") {
    const ph = PREDEFINED_LEAVING_REASONS.map(() => "?").join(",");
    whereClauses.push(`(u.reasonOfLeaving IS NOT NULL AND u.reasonOfLeaving != '' AND u.reasonOfLeaving NOT IN (${ph}))`);
    params.push(...PREDEFINED_LEAVING_REASONS);
  } else if (req.query.reasonOfLeaving) {
    whereClauses.push("u.reasonOfLeaving = ?");
    params.push(req.query.reasonOfLeaving);
  }

  if (shift) {
    const filterDate = normalizeParam(date) || normalizeParam(dateFrom);
    if (filterDate) {
      whereClauses.push(`COALESCE(JSON_VALUE(u.shiftSchedule, CONCAT('$."', CAST(? AS VARCHAR(10)), '"')), u.shift) = ?`);
      params.push(filterDate, shift);
    } else {
      whereClauses.push("u.shift = ?");
      params.push(shift);
    }
  }

  if (req.user.role === "INSTRUCTOR") {
    const [iDepts] = await executeQuery("SELECT id FROM departments WHERE instructor = ?", [req.user.id]);
    if (iDepts.length) {
      const ids = iDepts.map(d => d.id).join(',');
      whereClauses.push(`(u.departmentId IN (${ids}) OR u.department IN (${ids}) OR (u.isTemporary = 1 AND (u.targetDeptId IN (${ids}) OR u.targetDeptId IS NULL)))`);
    } else whereClauses.push("1=0");
  } else if (req.user.role === "CUSTOM") {
    const customTargetLayout = String(req.user.customRole?.targetLayout || '').toLowerCase();
    const isFullAccessLayout = ['admin', 'superadmin', 'trainer', 'instructor'].includes(customTargetLayout);
    // Users with this permission see every department regardless of their own
    // department assignment(s) -- explicit departmentId/sectionId filters above still apply.
    const hasAccessAllPermission = req.user.customRole?.permissions?.includes('user:access_all');

    // Resolve the set of departments this custom user is allowed to see
    let allowedDepts = [];
    if (req.user.departmentId) allowedDepts.push(String(req.user.departmentId));
    try {
      const parsedDepts = typeof req.user.departments === 'string' ? JSON.parse(req.user.departments) : (req.user.departments || []);
      if (Array.isArray(parsedDepts)) parsedDepts.forEach(d => allowedDepts.push(String(d)));
    } catch (e) { }
    allowedDepts = [...new Set(allowedDepts)].filter(Boolean);

    if (hasAccessAllPermission || (isFullAccessLayout && allowedDepts.length === 0)) {
      // Full access, no department restriction
    } else if (allowedDepts.length > 0) {
      // Restricted to assigned departments (applies to both layouts when depts are assigned)
      const placeholders = allowedDepts.map(() => '?').join(',');
      whereClauses.push(`(
        u.departmentId IN (${placeholders})
        OR u.department IN (${placeholders})
        OR u.isTemporary = 1
        OR EXISTS (
          SELECT 1 FROM OPENJSON(ISNULL(u.departments, '[]'))
          WITH (deptId INT '$')
          WHERE deptId IN (${placeholders})
        )
      )`);
      params.push(...allowedDepts, ...allowedDepts, ...allowedDepts);
    } else {
      // Non-admin layout with no assigned departments: block all access
      whereClauses.push("1=0");
    }
  }

  const assignmentClause = buildAssignmentClause(req.query.assignmentStatus, req.query.assignmentType);
  if (assignmentClause) whereClauses.push(assignmentClause);

  const isRejoinVal = req.query.isRejoin === "true";
  const rejoinClause = buildRejoinHistoryClause("u.statusHistory");
  if (isRejoinVal) whereClauses.push(rejoinClause);

  // Build counts query: same scope (search, hierarchy, role) but without status/shift/attendance filters
  const countsWhereClauses = whereClauses.filter(c =>
    c !== "u.status = ?" &&
    c !== "(u.status IS NULL OR u.status != 'LEFT')" &&
    c !== "(u.status IS NULL OR (u.status != 'LEFT' AND u.status != 'ON_LEAVE'))" &&
    c !== rejoinClause &&
    !c.includes("al.")
  );
  const countsParams = statusParamAdded
    ? [...params.slice(0, statusParamIndex), ...params.slice(statusParamIndex + 1)]
    : [...params];
  const countsWhereSQL = `WHERE ${countsWhereClauses.join(' AND ')}`;

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;

  const includeHandoverMarks = req.query.includeHandoverMarks === "true";
  const marksJoinSQL = includeHandoverMarks ? `
    OUTER APPLY (
      SELECT TOP 1 aq.score, q.questions as quizQuestions
      FROM attempted_quizzes aq
      JOIN quizzes q ON CAST(q.id AS NVARCHAR(255)) = aq.quiz
      WHERE (CAST(u.id AS NVARCHAR(255)) = aq.student OR u.userName = aq.student)
        AND q.isDojo = 1
        AND q.isHandover = 1
        AND (aq.status = 'PASSED' OR aq.status = 'PASS')
      ORDER BY aq.completedAt DESC
    ) mq` : "";
  const marksSelectSQL = includeHandoverMarks ? ", mq.score as quizScore, mq.quizQuestions as quizQuestions" : "";

  // Count-only/aggregate queries only need getHierarchyFilterJoinSQL — see comment on that
  // constant. Only the paginated select needs the display join (station/contractor/assignments).
  const cntQueryPromise = executeQuery(`
    SELECT COUNT(*) as total
    FROM users u ${getHierarchyFilterJoinSQL}
    ${attendanceJoinSQL}
    ${whereSQL}
  `, [...attendanceParams, ...params], { label: "getAllStudents.count" });

  const studentsQueryPromise = executeQuery(`
    SELECT u.*, d.id as actualDeptId, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName,
           al.logShift, al.logStatus, al.logDate, c_res.contractorName${marksSelectSQL}
    FROM users u ${getHierarchyJoinSQL}
    ${attendanceJoinSQL}
    ${marksJoinSQL}
    ${whereSQL}
    ORDER BY u.createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
  `, [...attendanceParams, ...params, offset, limit], { label: "getAllStudents.select" });

  const statusCountsQueryPromise = executeQuery(`
    SELECT
      COUNT(*) as totalHeadcount,
      SUM(CASE WHEN u.status = 'LEFT' THEN 1 ELSE 0 END) as leftCount,
      SUM(CASE WHEN u.status = 'ON_LEAVE' THEN 1 ELSE 0 END) as onLeaveCount,
      SUM(CASE WHEN (u.status IS NULL OR (u.status != 'LEFT' AND u.status != 'ON_LEAVE')) THEN 1 ELSE 0 END) as presentCount,
      SUM(CASE WHEN ${buildRejoinHistoryClause("u.statusHistory")} THEN 1 ELSE 0 END) as rejoinCount
    FROM users u ${getHierarchyFilterJoinSQL}
    ${countsWhereSQL}
  `, countsParams, { label: "getAllStudents.statusCounts" });

  // None of these 3 queries depend on each other's results, only the same WHERE/params —
  // run concurrently instead of sequentially (previously ~3x the wall-clock cost per request).
  const requestStartedAt = Date.now();
  const [[cnt], [students], [statusCountsData]] = await Promise.all([
    cntQueryPromise,
    studentsQueryPromise,
    statusCountsQueryPromise,
  ]);
  logger.debug(`[getAllStudents] total=${Date.now() - requestStartedAt}ms rows=${students.length}/${cnt[0].total}`);

  res.json(new ApiResponse(200, {
    users: students.map(formatUser),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit),
    counts: {
      totalHeadcount: statusCountsData[0]?.totalHeadcount || 0,
      presentCount: statusCountsData[0]?.presentCount || 0,
      onLeaveCount: statusCountsData[0]?.onLeaveCount || 0,
      leftCount: statusCountsData[0]?.leftCount || 0,
      rejoinCount: statusCountsData[0]?.rejoinCount || 0,
    }
  }, "Students fetched successfully"));
});

// Other specialized fetches (Mentors, Supervisors, Incharges) can be added similarly using formatUser

// Aggregates HandoverSheet entries into a per-mentor mentee list. Entries store the
// mentor as a free-text name (not a user id), so matching is done by normalized name.
const normalizeMentorName = (name) => String(name || '').trim().toLowerCase();

// Parses a "YYYY-MM" month string into inclusive start/end date strings for a
// SQL `BETWEEN` clause. Returns null for a missing/invalid month or "ALL" (no filter).
const getMonthDateRange = (month) => {
  const match = /^(\d{4})-(\d{2})$/.exec(month || '');
  if (!match) return null;
  const [, year, mon] = match;
  const lastDay = new Date(Number(year), Number(mon), 0).getDate();
  return { start: `${year}-${mon}-01`, end: `${year}-${mon}-${String(lastDay).padStart(2, '0')}` };
};

// Scoped to just the mentor names being displayed (one page's worth, <=100) so the
// JSON shred runs server-side in SQL and only for names that matter, instead of
// pulling every handover_sheets row's entries blob to Node on every request.
// `dateRange` (from getMonthDateRange) optionally restricts entries to a specific month.
const getMentorAssignmentMap = async (mentorNames = [], dateRange = null) => {
  const names = [...new Set(mentorNames.map(n => (n || '').trim()).filter(Boolean))];
  if (names.length === 0) return new Map();

  const placeholders = names.map(() => '?').join(',');
  const dateClause = dateRange ? "AND hs.date BETWEEN ? AND ?" : "";
  const [rows] = await executeQuery(`
    SELECT
      JSON_VALUE(entry.value, '$.mentor') as mentor,
      JSON_VALUE(entry.value, '$.studentId') as studentId,
      JSON_VALUE(entry.value, '$.employeeName') as employeeName
    FROM handover_sheets hs
    CROSS APPLY OPENJSON(hs.entries) as entry
    WHERE JSON_VALUE(entry.value, '$.mentor') IN (${placeholders})
      AND JSON_VALUE(entry.value, '$.studentId') IS NOT NULL
      ${dateClause}
  `, dateRange ? [...names, dateRange.start, dateRange.end] : names);

  const menteesByMentor = new Map();
  for (const row of rows) {
    const key = normalizeMentorName(row.mentor);
    if (!key || !row.studentId) continue;
    if (!menteesByMentor.has(key)) menteesByMentor.set(key, new Map());
    menteesByMentor.get(key).set(String(row.studentId), row.employeeName || '');
  }

  const result = new Map();
  for (const [key, menteeMap] of menteesByMentor.entries()) {
    result.set(key, {
      count: menteeMap.size,
      mentees: Array.from(menteeMap.entries()).map(([studentId, employeeName]) => ({ studentId, employeeName }))
    });
  }
  return result;
};

export const getAllMentors = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const offset = (page - 1) * limit;

  let whereClauses = ["u.isMentor = 1", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
  let params = [];
  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(t, t, t);
  }
  if (normalizeParam(req.query.departmentId)) {
    whereClauses.push("u.departmentId = ?");
    params.push(req.query.departmentId);
  }
  if (normalizeParam(req.query.sectionId)) {
    whereClauses.push("u.sectionId = ?");
    params.push(req.query.sectionId);
  }

  const { dateFrom, dateTo, status, shift, date } = req.query;

  const upperStatus = (status || "").toUpperCase();

  let attendanceJoinSQL = "";
  let attendanceParams = [];

  if (dateFrom || dateTo || (date && date !== "all")) {
    let start = dateFrom || dateTo || date;
    let end = dateTo || dateFrom || date;

    // Optimization: Push status filter into subquery
    const subqueryStatusFilter = upperStatus === "PRESENT" ? "AND status IN ('P', 'PRESENT', 'Present')" : "";

    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT userId,
               MAX(status) as logStatus,
               MAX(shift) as logShift,
               MAX([date]) as logDate,
               COUNT(CASE WHEN status IN ('P', 'PRESENT', 'Present') THEN 1 END) as presentDaysCount
        FROM attendance_logs
        WHERE [date] BETWEEN ? AND ? ${subqueryStatusFilter}
        GROUP BY userId
      ) al ON u.id = al.userId
    `;
    attendanceParams = [start, end];
  } else {
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT NULL as logStatus, NULL as logShift, NULL as logDate, 0 as presentDaysCount, NULL as userId
      ) al ON 1=0
    `;
  }

  if (upperStatus === "PRESENT") {
    if (dateFrom && dateTo) whereClauses.push("al.presentDaysCount > 0");
    else whereClauses.push("al.logStatus IN ('P', 'PRESENT', 'Present')");
  } else if (upperStatus === "ABSENT") {
    if (dateFrom && dateTo) whereClauses.push("(al.userId IS NULL OR al.presentDaysCount = 0)");
    else whereClauses.push("(al.userId IS NULL OR al.logStatus = 'Absent' OR al.logStatus NOT IN ('P', 'PRESENT', 'Present'))");
  } else if (status) {
    whereClauses.push("u.status = ?");
    params.push(status);
  }

  if (shift) {
    if (dateFrom || date) whereClauses.push("al.logShift = ?");
    else whereClauses.push("u.shift = ?");
    params.push(shift);
  }

  applyUserScopeRestriction(req, whereClauses, params);

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
  const [[cnt], [users]] = await Promise.all([
    executeQuery(`SELECT COUNT(*) as total FROM users u ${getHierarchyFilterJoinSQL} ${attendanceJoinSQL} ${whereSQL}`, [...attendanceParams, ...params], { label: "getAllMentors.count" }),
    executeQuery(`
      SELECT u.*, d.id as actualDeptId, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName,
             al.logShift, al.logStatus, al.logDate
      FROM users u ${getHierarchyJoinSQL} ${attendanceJoinSQL} ${whereSQL}
      ORDER BY u.createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
    `, [...attendanceParams, ...params, offset, limit], { label: "getAllMentors.select" }),
  ]);

  // Resolve the selected month ("YYYY-MM" or "ALL"), defaulting to the current month.
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = normalizeParam(req.query.month) || defaultMonth;
  const isAllTime = month.toUpperCase() === "ALL";
  const dateRange = isAllTime ? null : getMonthDateRange(month);

  const formattedUsers = users.map(formatUser);
  const mentorAssignments = await getMentorAssignmentMap(formattedUsers.map(u => u.fullName), dateRange);

  // --- Monthly assignment stats, computed across ALL mentors matching the current
  // filters (not just this page), so the cards reflect the whole filtered set.
  const [allMatchingMentors] = await executeQuery(`
    SELECT u.id, u.fullName, u.mentorLimit, d.deptName
    FROM users u ${getHierarchyJoinSQL} ${attendanceJoinSQL} ${whereSQL}
  `, [...attendanceParams, ...params]);

  const statsNames = [...new Set(allMatchingMentors.map(m => m.fullName).filter(Boolean))];
  const statsAssignmentMap = await getMentorAssignmentMap(statsNames, dateRange);

  let topMentor = null;
  for (const m of allMatchingMentors) {
    const count = statsAssignmentMap.get(normalizeMentorName(m.fullName))?.count || 0;
    if (count > 0 && (!topMentor || count > topMentor.assignedCount)) {
      topMentor = {
        _id: String(m.id),
        fullName: m.fullName,
        department: m.deptName || null,
        assignedCount: count,
        mentorLimit: m.mentorLimit != null ? Number(m.mentorLimit) : 0,
      };
    }
  }

  let totalMenteesAssigned = 0;
  if (statsNames.length > 0) {
    const placeholders = statsNames.map(() => '?').join(',');
    const dateClause = dateRange ? "AND hs.date BETWEEN ? AND ?" : "";
    const [totalRows] = await executeQuery(`
      SELECT COUNT(DISTINCT JSON_VALUE(entry.value, '$.studentId')) as totalDistinct
      FROM handover_sheets hs
      CROSS APPLY OPENJSON(hs.entries) as entry
      WHERE JSON_VALUE(entry.value, '$.mentor') IN (${placeholders})
        AND JSON_VALUE(entry.value, '$.studentId') IS NOT NULL
        ${dateClause}
    `, dateRange ? [...statsNames, dateRange.start, dateRange.end] : statsNames);
    totalMenteesAssigned = totalRows[0]?.totalDistinct || 0;
  }

  const totalMentorsCount = allMatchingMentors.length;
  const avgMenteesPerMentor = totalMentorsCount > 0
    ? Math.round((totalMenteesAssigned / totalMentorsCount) * 10) / 10
    : 0;

  const stats = {
    month: isAllTime ? "ALL" : month,
    totalMentors: totalMentorsCount,
    totalMenteesAssigned,
    avgMenteesPerMentor,
    topMentor,
  };

  res.json(new ApiResponse(200, {
    users: formattedUsers.map(u => {
      const assignment = mentorAssignments.get(normalizeMentorName(u.fullName));
      return {
        ...u,
        assignedCount: assignment?.count || 0,
        assignedMentees: assignment?.mentees || []
      };
    }),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit),
    currentPage: page,
    limit,
    stats,
  }, "Mentors fetched successfully"));
});

// Detail view for a single mentor: their own profile plus the full list of mentees
// assigned to them via HandoverSheet entries (matched by name, same as getAllMentors).
export const getMentorMentees = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const [mentorRows] = await executeQuery(
    "SELECT id, fullName, mentorLimit FROM users WHERE id = ? AND isMentor = 1 AND (isDeleted = 0 OR isDeleted IS NULL)",
    [id]
  );
  if (mentorRows.length === 0) throw new ApiError("Mentor not found", 404);
  const mentor = mentorRows[0];

  const [entryRows] = await executeQuery(`
    SELECT
      JSON_VALUE(entry.value, '$.studentId') as studentId,
      JSON_VALUE(entry.value, '$.employeeName') as employeeName,
      JSON_VALUE(entry.value, '$.process') as process,
      JSON_VALUE(entry.value, '$.marks') as marks,
      JSON_VALUE(entry.value, '$.interview1') as interview1,
      JSON_VALUE(entry.value, '$.interview2') as interview2,
      hs.date as sheetDate
    FROM handover_sheets hs
    CROSS APPLY OPENJSON(hs.entries) as entry
    WHERE JSON_VALUE(entry.value, '$.mentor') = ?
      AND JSON_VALUE(entry.value, '$.studentId') IS NOT NULL
    ORDER BY hs.date DESC
  `, [mentor.fullName]);

  // Entries are ordered by sheet date descending, so the first entry seen per
  // studentId is the most recent one -- keep that and drop older duplicates.
  const latestByStudent = new Map();
  for (const row of entryRows) {
    if (!latestByStudent.has(row.studentId)) latestByStudent.set(row.studentId, row);
  }
  const studentIds = [...latestByStudent.keys()].filter(Boolean);

  let studentsById = new Map();
  if (studentIds.length > 0) {
    const placeholders = studentIds.map(() => '?').join(',');
    const [students] = await executeQuery(`
      SELECT u.id, u.fullName, u.empId, u.status, u.designation, u.avatar,
             d.name as deptName, s.name as sectionName
      FROM users u
      LEFT JOIN departments d ON u.departmentId = d.id
      LEFT JOIN [sections] s ON u.sectionId = s.id
      WHERE u.id IN (${placeholders})
    `, studentIds);
    studentsById = new Map(students.map(s => [String(s.id), s]));
  }

  const mentees = [...latestByStudent.entries()].map(([studentId, entry]) => {
    const student = studentsById.get(String(studentId));
    return {
      studentId,
      employeeName: student?.fullName || entry.employeeName || '',
      empId: student?.empId || null,
      status: student?.status || null,
      designation: student?.designation || null,
      department: student?.deptName || null,
      section: student?.sectionName || null,
      avatar: student?.avatar ? parseJSON(student.avatar) : null,
      process: entry.process || null,
      marks: entry.marks || null,
      interview1: entry.interview1 || null,
      interview2: entry.interview2 || null,
      sheetDate: entry.sheetDate instanceof Date ? formatLocalDate(entry.sheetDate) : entry.sheetDate,
    };
  });

  res.json(new ApiResponse(200, {
    mentor: { _id: String(mentor.id), fullName: mentor.fullName, mentorLimit: mentor.mentorLimit ?? 0 },
    mentees,
    assignedCount: mentees.length
  }, "Mentor mentees fetched successfully"));
});

const MAX_MENTOR_ASSIGN_BATCH = 200;

// Security filters shared by the "Assign Mentor" candidate list and the assign/unassign
// writes, so a caller can never promote/demote a user the list would have refused to show
// them: temporary (DOJO) candidates are never eligible, non-admin callers can't touch admin
// accounts, and CUSTOM-role callers stay confined to their assigned departments/sections.
// Requires the query to alias users as `u` and join getHierarchyFilterJoinSQL.
const buildMentorAssignScope = (req) => {
  const whereClauses = [
    "(u.isDeleted = 0 OR u.isDeleted IS NULL)",
    "(u.isTemporary = 0 OR u.isTemporary IS NULL)",
  ];
  const params = [];

  const callerIsAdmin = ['SUPERADMIN', 'ADMIN'].includes(req.user?.role) || !!req.user?.isAdmin;
  if (!callerIsAdmin) {
    whereClauses.push("((u.isAdmin = 0 OR u.isAdmin IS NULL) AND (u.role IS NULL OR u.role NOT IN ('ADMIN', 'SUPERADMIN')))");
  }

  applyUserScopeRestriction(req, whereClauses, params);
  return { whereClauses, params };
};

// Slim candidate list for the "Assign Mentor" dialog. Deliberately returns only what the
// dialog renders (no contact/personal fields), so mentor:assign doesn't double as a way to
// read full operator profiles the way GET /api/users would.
export const getMentorCandidates = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 10, 100);
  const offset = (page - 1) * limit;

  const { whereClauses, params } = buildMentorAssignScope(req);

  whereClauses.push("(u.status IS NULL OR u.status != 'LEFT')");
  whereClauses.push(`(u.designation IS NULL OR u.designation = '' OR ${getDesignationShutterExclusionCondition("u")})`);

  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(t, t, t);
  }

  // Same department/section matching as getAllUsers, so the dialog's filters keep returning
  // the users they did when it was backed by that endpoint.
  const deptIds = toIdList(req.query.departmentId);
  const sectIds = toIdList(req.query.sectionId);
  if (deptIds.length) {
    const ph = deptIds.map(() => "?").join(",");
    whereClauses.push(`(u.departmentId IN (${ph}) OR u.id IN (SELECT DISTINCT CAST(u_inner.[value] AS INT) FROM [sections] s2 CROSS APPLY OPENJSON(ISNULL(s2.users, '[]')) u_inner WHERE s2.departmentId IN (${ph})))`);
    params.push(...deptIds, ...deptIds);
  }
  if (sectIds.length) {
    const ph = sectIds.map(() => "?").join(",");
    whereClauses.push(`u.id IN (SELECT DISTINCT CAST(u_inner.[value] AS INT) FROM [sections] s2 CROSS APPLY OPENJSON(ISNULL(s2.users, '[]')) u_inner WHERE s2.id IN (${ph}))`);
    params.push(...sectIds);
  }

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
  const [[cnt], [users]] = await Promise.all([
    executeQuery(`SELECT COUNT(*) as total FROM users u ${getHierarchyFilterJoinSQL} ${whereSQL}`, params, { label: "getMentorCandidates.count" }),
    executeQuery(`
      SELECT u.id, u.fullName, u.empId, u.designation, u.status, u.avatar, u.isMentor,
             u.departmentId, u.department, u.section, d.id as actualDeptId, d.deptName, s_res.sectionName
      FROM users u ${getHierarchyFilterJoinSQL} ${whereSQL}
      ORDER BY u.createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
    `, [...params, offset, limit], { label: "getMentorCandidates.select" }),
  ]);

  res.json(new ApiResponse(200, {
    users: users.map(u => ({
      _id: u.id,
      fullName: u.fullName,
      empId: u.empId,
      designation: u.designation,
      status: u.status,
      avatar: parseJSON(u.avatar),
      isMentor: !!u.isMentor,
      department: u.deptName
        ? { _id: String(u.actualDeptId || u.departmentId), name: u.deptName }
        : (sanitize(u.department) ? { _id: String(u.department), name: u.department } : null),
      sectionName: u.sectionName || sanitize(u.section) || "",
    })),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit),
    currentPage: page,
    limit,
  }, "Mentor candidates fetched successfully"));
});

// Flips isMentor for a batch of users, touching nothing else on the record apart from
// isEmployee = 1 (a mentor is an operator, and an un-assigned mentor goes back to the
// Operators page rather than dropping out of user management). All-or-nothing: if any
// requested id falls outside what the caller may assign, nothing is written.
const setMentorFlag = async (req, res, makeMentor) => {
  const rawIds = req.body?.userIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new ApiError("userIds must be a non-empty array", 400);
  }
  if (rawIds.length > MAX_MENTOR_ASSIGN_BATCH) {
    throw new ApiError(`Cannot update more than ${MAX_MENTOR_ASSIGN_BATCH} users at once`, 400);
  }
  const ids = [...new Set(rawIds.map(Number))];
  if (ids.some(id => !Number.isInteger(id) || id <= 0)) {
    throw new ApiError("userIds must contain valid user ids", 400);
  }

  const { whereClauses, params } = buildMentorAssignScope(req);
  const idPlaceholders = ids.map(() => "?").join(",");
  whereClauses.push(`u.id IN (${idPlaceholders})`);

  const [rows] = await executeQuery(
    `SELECT DISTINCT u.id, u.isMentor FROM users u ${getHierarchyFilterJoinSQL} WHERE ${whereClauses.join(' AND ')}`,
    [...params, ...ids]
  );
  if (rows.length !== ids.length) {
    throw new ApiError(
      `One or more selected users cannot be ${makeMentor ? "assigned as" : "removed from"} Mentor with your permissions`,
      403
    );
  }

  const changedIds = rows.filter(r => !!r.isMentor !== makeMentor).map(r => r.id);
  if (changedIds.length > 0) {
    await executeQuery(
      `UPDATE users SET isMentor = ?, isEmployee = 1, updatedAt = GETDATE() WHERE id IN (${changedIds.map(() => "?").join(",")})`,
      [makeMentor ? 1 : 0, ...changedIds]
    );
    logAudit(req.user?.id, makeMentor ? "ASSIGN_MENTOR" : "UNASSIGN_MENTOR", { userIds: changedIds }, { resourceType: "User", req })
      .catch(err => console.error("logAudit(mentor assignment) failed:", err.message));
  }

  res.json(new ApiResponse(200, { updatedCount: changedIds.length, userIds: changedIds },
    makeMentor ? "Mentors assigned successfully" : "Mentors removed successfully"));
};

export const assignMentors = asyncHandler((req, res) => setMentorFlag(req, res, true));
export const unassignMentors = asyncHandler((req, res) => setMentorFlag(req, res, false));

export const getAllSupervisors = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const offset = (page - 1) * limit;

  let whereClauses = ["u.isSupervisor = 1", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
  let params = [];
  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(t, t, t);
  }
  if (normalizeParam(req.query.departmentId)) {
    whereClauses.push("u.departmentId = ?");
    params.push(req.query.departmentId);
  }
  if (normalizeParam(req.query.sectionId)) {
    whereClauses.push("u.sectionId = ?");
    params.push(req.query.sectionId);
  }

  const { dateFrom, dateTo, status, shift, date } = req.query;

  const upperStatus = (status || "").toUpperCase();

  let attendanceJoinSQL = "";
  let attendanceParams = [];

  if (dateFrom || dateTo || (date && date !== "all")) {
    let start = dateFrom || dateTo || date;
    let end = dateTo || dateFrom || date;

    // Optimization: Push status filter into subquery
    const subqueryStatusFilter = upperStatus === "PRESENT" ? "AND status IN ('P', 'PRESENT', 'Present')" : "";

    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT userId,
               MAX(status) as logStatus,
               MAX(shift) as logShift,
               MAX([date]) as logDate,
               COUNT(CASE WHEN status IN ('P', 'PRESENT', 'Present') THEN 1 END) as presentDaysCount
        FROM attendance_logs
        WHERE [date] BETWEEN ? AND ? ${subqueryStatusFilter}
        GROUP BY userId
      ) al ON u.id = al.userId
    `;
    attendanceParams = [start, end];
  } else {
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT NULL as logStatus, NULL as logShift, NULL as logDate, 0 as presentDaysCount, NULL as userId
      ) al ON 1=0
    `;
  }

  if (upperStatus === "PRESENT") {
    if (dateFrom && dateTo) whereClauses.push("al.presentDaysCount > 0");
    else whereClauses.push("al.logStatus IN ('P', 'PRESENT', 'Present')");
  } else if (upperStatus === "ABSENT") {
    if (dateFrom && dateTo) whereClauses.push("(al.userId IS NULL OR al.presentDaysCount = 0)");
    else whereClauses.push("(al.userId IS NULL OR al.logStatus = 'Absent' OR al.logStatus NOT IN ('P', 'PRESENT', 'Present'))");
  } else if (status) {
    whereClauses.push("u.status = ?");
    params.push(status);
  }

  if (shift) {
    if (dateFrom || date) whereClauses.push("al.logShift = ?");
    else whereClauses.push("u.shift = ?");
    params.push(shift);
  }

  applyUserScopeRestriction(req, whereClauses, params);

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
  const [[cnt], [users]] = await Promise.all([
    executeQuery(`SELECT COUNT(*) as total FROM users u ${getHierarchyFilterJoinSQL} ${attendanceJoinSQL} ${whereSQL}`, [...attendanceParams, ...params], { label: "getAllSupervisors.count" }),
    executeQuery(`
      SELECT u.*, d.id as actualDeptId, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName,
             al.logShift, al.logStatus, al.logDate
      FROM users u ${getHierarchyJoinSQL} ${attendanceJoinSQL} ${whereSQL}
      ORDER BY u.createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
    `, [...attendanceParams, ...params, offset, limit], { label: "getAllSupervisors.select" }),
  ]);

  res.json(new ApiResponse(200, {
    users: users.map(formatUser),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit),
    currentPage: page,
    limit
  }, "Supervisors fetched successfully"));
});

export const getAllIncharges = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const offset = (page - 1) * limit;

  let whereClauses = ["u.isIncharge = 1", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
  let params = [];
  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(t, t, t);
  }
  if (normalizeParam(req.query.departmentId)) {
    whereClauses.push("u.departmentId = ?");
    params.push(req.query.departmentId);
  }
  if (normalizeParam(req.query.sectionId)) {
    whereClauses.push("u.sectionId = ?");
    params.push(req.query.sectionId);
  }

  const { dateFrom, dateTo, status, shift, date } = req.query;

  const upperStatus = (status || "").toUpperCase();

  let attendanceJoinSQL = "";
  let attendanceParams = [];

  if (dateFrom || dateTo || (date && date !== "all")) {
    let start = dateFrom || dateTo || date;
    let end = dateTo || dateFrom || date;

    // Optimization: Push status filter into subquery
    const subqueryStatusFilter = upperStatus === "PRESENT" ? "AND status IN ('P', 'PRESENT', 'Present')" : "";

    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT userId,
               MAX(status) as logStatus,
               MAX(shift) as logShift,
               MAX([date]) as logDate,
               COUNT(CASE WHEN status IN ('P', 'PRESENT', 'Present') THEN 1 END) as presentDaysCount
        FROM attendance_logs
        WHERE [date] BETWEEN ? AND ? ${subqueryStatusFilter}
        GROUP BY userId
      ) al ON u.id = al.userId
    `;
    attendanceParams = [start, end];
  } else {
    attendanceJoinSQL = `
      LEFT JOIN (
        SELECT NULL as logStatus, NULL as logShift, NULL as logDate, 0 as presentDaysCount, NULL as userId
      ) al ON 1=0
    `;
  }

  if (upperStatus === "PRESENT") {
    if (dateFrom && dateTo) whereClauses.push("al.presentDaysCount > 0");
    else whereClauses.push("al.logStatus IN ('P', 'PRESENT', 'Present')");
  } else if (upperStatus === "ABSENT") {
    if (dateFrom && dateTo) whereClauses.push("(al.userId IS NULL OR al.presentDaysCount = 0)");
    else whereClauses.push("(al.userId IS NULL OR al.logStatus = 'Absent' OR al.logStatus NOT IN ('P', 'PRESENT', 'Present'))");
  } else if (status) {
    whereClauses.push("u.status = ?");
    params.push(status);
  }

  if (shift) {
    if (dateFrom || date) whereClauses.push("al.logShift = ?");
    else whereClauses.push("u.shift = ?");
    params.push(shift);
  }

  applyUserScopeRestriction(req, whereClauses, params);

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
  const [[cnt], [users]] = await Promise.all([
    executeQuery(`SELECT COUNT(*) as total FROM users u ${getHierarchyFilterJoinSQL} ${attendanceJoinSQL} ${whereSQL}`, [...attendanceParams, ...params], { label: "getAllIncharges.count" }),
    executeQuery(`
      SELECT u.*, d.id as actualDeptId, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName,
             al.logShift, al.logStatus, al.logDate
      FROM users u ${getHierarchyJoinSQL} ${attendanceJoinSQL} ${whereSQL}
      ORDER BY u.createdAt DESC OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
    `, [...attendanceParams, ...params, offset, limit], { label: "getAllIncharges.select" }),
  ]);

  res.json(new ApiResponse(200, {
    users: users.map(formatUser),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit),
    currentPage: page,
    limit
  }, "Incharges fetched successfully"));
});

export const getEmployees = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const offset = (page - 1) * limit;

  const dbPool = await poolPromise;
  if (!dbPool) { return res.status(503).json({ success: false, message: "Database unavailable. Please try again later." }); }

  const [users] = await executeQuery(`SELECT u.* FROM users u WHERE u.isEmployee = 1 ORDER BY u.id OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`, [offset, limit]);
  res.json(new ApiResponse(200, users.map(formatUser), "Employees fetched"));
});

export const getEmployeeById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const dbPool = await poolPromise;
  if (!dbPool) { return res.status(503).json({ success: false, message: "Database unavailable. Please try again later." }); }

  const [rows] = await executeQuery(`SELECT u.*, d.name as deptName, s.name as sectionName FROM users u LEFT JOIN departments d ON u.departmentId = d.id LEFT JOIN sections s ON u.sectionId = s.id WHERE u.id = ?`, [id]);
  if (!rows.length) throw new ApiError("Employee not found", 404);
  res.json(new ApiResponse(200, formatUser(rows[0]), "Employee fetched"));
});

export const getSoftDeletedUsers = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 200);
  const offset = (page - 1) * limit;

  let whereClauses = ["u.isDeleted = 1"];
  let params = [];

  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.email LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
    params.push(t, t, t, t);
  }

  // Tab filter: "1" = Dojo Candidates, "0" = Operators (NULL treated as operator)
  if (req.query.isTemporary !== undefined && req.query.isTemporary !== "") {
    const isTemp = req.query.isTemporary === "1" || req.query.isTemporary === "true";
    whereClauses.push(isTemp ? "u.isTemporary = 1" : "(u.isTemporary = 0 OR u.isTemporary IS NULL)");
  }

  if (req.query.deletedDateFrom) {
    whereClauses.push("CAST(u.updatedAt AS DATE) >= CAST(? AS DATE)");
    params.push(req.query.deletedDateFrom);
  }
  if (req.query.deletedDateTo) {
    whereClauses.push("CAST(u.updatedAt AS DATE) <= CAST(? AS DATE)");
    params.push(req.query.deletedDateTo);
  }

  const deptIds = toIdList(req.query.departmentId);
  const sectIds = toIdList(req.query.sectionId);
  const lnIds = toIdList(req.query.lineId);

  if (deptIds.length) {
    const ph = deptIds.map(() => "?").join(",");
    whereClauses.push(`d.id IN (${ph})`);
    params.push(...deptIds);
  }
  if (sectIds.length) {
    const ph = sectIds.map(() => "?").join(",");
    whereClauses.push(`s_res.sectionId IN (${ph})`);
    params.push(...sectIds);
  }
  if (lnIds.length) {
    const ph = lnIds.map(() => "?").join(",");
    whereClauses.push(`l_res.lineId IN (${ph})`);
    params.push(...lnIds);
  }

  const whereSQL = `WHERE ${whereClauses.join(" AND ")}`;

  const sortableColumns = { updatedAt: "u.updatedAt", fullName: "u.fullName", createdAt: "u.createdAt" };
  const sortCol = sortableColumns[req.query.sortBy] || "u.updatedAt";
  const sortDir = req.query.order === "asc" ? "ASC" : "DESC";

  const [[cnt], [users], [[tabCounts]]] = await Promise.all([
    executeQuery(`SELECT COUNT(*) as total FROM users u ${getHierarchyFilterJoinSQL} ${whereSQL}`, params, { label: "getSoftDeletedUsers.count" }),
    executeQuery(
      `SELECT u.*, d.deptName, s_res.sectionName, l_res.lineName
       FROM users u ${getHierarchyFilterJoinSQL} ${whereSQL}
       ORDER BY ${sortCol} ${sortDir}
       OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`,
      [...params, offset, limit],
      { label: "getSoftDeletedUsers.select" }
    ),
    // Unfiltered per-tab totals for the tab badges
    executeQuery(
      `SELECT
         SUM(CASE WHEN u.isTemporary = 1 THEN 0 ELSE 1 END) AS operatorCount,
         SUM(CASE WHEN u.isTemporary = 1 THEN 1 ELSE 0 END) AS dojoCount,
         COUNT(*) AS totalCount
       FROM users u
       WHERE u.isDeleted = 1`,
      [],
      { label: "getSoftDeletedUsers.tabCounts" }
    ),
  ]);

  res.json(new ApiResponse(200, {
    users: users.map(formatUser),
    totalUsers: cnt.total,
    totalPages: Math.max(Math.ceil(cnt.total / limit), 1),
    currentPage: page,
    limit,
    tabCounts: {
      operators: tabCounts?.operatorCount || 0,
      dojoCandidates: tabCounts?.dojoCount || 0,
      total: tabCounts?.totalCount || 0,
    },
  }, "Soft deleted users fetched"));
});

export const restoreUser = asyncHandler(async (req, res) => {
  await executeQuery(`UPDATE users SET isDeleted = 0 WHERE id = ?`, [req.params.id]);
  res.json(new ApiResponse(200, null, "User restored"));
});

export const bulkDeleteUsers = asyncHandler(async (req, res) => {
  const { ids, isAllSelected, filters } = req.body;

  // DELETE /api/users/bulk only requires user:delete (see user.routes.js), which is scoped
  // to regular operators (isTemporary = 0). Without this guard, a caller with user:delete
  // but not dojo_hiring:delete could sweep DOJO candidates into a bulk delete.
  const canDeleteDojo = req.user.role === 'SUPERADMIN' || req.user.isAdmin ||
    (req.user.customRole?.permissions || []).includes(SYSTEM_PERMISSIONS.DOJO_HIRING_DELETE);

  if (!isAllSelected && ids?.length && !canDeleteDojo) {
    const [temporaryRows] = await executeQuery(
      `SELECT id FROM users WHERE isTemporary = 1 AND id IN (${ids.map(() => "?").join(",")})`,
      ids
    );
    if (temporaryRows.length) {
      throw new ApiError("Insufficient permissions to delete DOJO candidates in this selection", 403);
    }
  }

  if (isAllSelected) {
    const assignmentStatus = filters?.assignmentStatus;
    const needsHierarchy = assignmentStatus && ['assigned', 'unassigned'].includes(assignmentStatus);

    if (needsHierarchy) {
      // Use the hierarchy join to resolve IDs matching the assignment-level filter
      let hierWhere = ["u.isEmployee = 1", "(u.isTrainer = 0 OR u.isTrainer IS NULL)", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
      let hierParams = [];
      if (!canDeleteDojo) {
        hierWhere.push("(u.isTemporary = 0 OR u.isTemporary IS NULL)");
      }

      if (filters?.search) {
        const t = `%${filters.search}%`;
        hierWhere.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
        hierParams.push(t, t, t);
      }
      if (filters?.status && filters.status !== "ALL") {
        hierWhere.push("u.status = ?");
        hierParams.push(filters.status);
      }
      if (filters?.unit && filters.unit !== "ALL") {
        hierWhere.push("u.unit = ?");
        hierParams.push(filters.unit);
      }
      const hierDeptIds = toIdList(filters?.departmentId);
      if (hierDeptIds.length) {
        const ph = hierDeptIds.map(() => "?").join(",");
        hierWhere.push(`(u.departmentId IN (${ph}) OR u.department IN (${ph}))`);
        hierParams.push(...hierDeptIds, ...hierDeptIds);
      }

      if (filters?.isRejoin === "true") {
        hierWhere.push(buildRejoinHistoryClause("u.statusHistory"));
      }

      const ac = buildAssignmentClause(assignmentStatus, filters.assignmentType);
      if (ac) hierWhere.push(ac);

      const [matchedRows] = await executeQuery(
        `SELECT u.id FROM users u ${getHierarchyJoinSQL} WHERE ${hierWhere.join(' AND ')}`,
        hierParams
      );
      const matchedIds = matchedRows.map(r => r.id);

      if (!matchedIds.length) {
        await logAudit(req.user.id, "BULK_DELETE_USERS_FILTERED", { filters }, { req });
        return res.json(new ApiResponse(200, null, "No matching users found to delete"));
      }

      const phs = matchedIds.map(() => "?").join(",");
      const [rowsToDelete] = await executeQuery(
        `SELECT sectionId, lineId, subSectionId, sections, lines, subSections, stations FROM users WHERE id IN (${phs})`,
        matchedIds
      );
      await executeQuery(`UPDATE users SET isDeleted = 1 WHERE id IN (${phs})`, matchedIds);
      await logAudit(req.user.id, "BULK_DELETE_USERS_FILTERED", { filters }, { req });
      await removeUsersFromDepartmentAssignments(matchedIds);
      await syncHierarchyForRows(rowsToDelete);
      return res.json(new ApiResponse(200, null, "All matching users deleted"));
    }

    // Handle filtered bulk delete (all matching records) — flat path when no assignment filter
    let whereClauses = ["isEmployee = 1", "(isTrainer = 0 OR isTrainer IS NULL)", "(isDeleted = 0 OR isDeleted IS NULL)"];
    let params = [];
    if (!canDeleteDojo) {
      whereClauses.push("(isTemporary = 0 OR isTemporary IS NULL)");
    }

    if (filters?.search) {
      const t = `%${filters.search}%`;
      whereClauses.push("(fullName LIKE ? OR userName LIKE ? OR empId LIKE ?)");
      params.push(t, t, t);
    }
    if (filters?.status && filters.status !== "ALL") {
      whereClauses.push("status = ?");
      params.push(filters.status);
    }
    if (filters?.unit && filters.unit !== "ALL") {
      whereClauses.push("unit = ?");
      params.push(filters.unit);
    }
    const flatDeptIds = toIdList(filters?.departmentId);
    if (flatDeptIds.length) {
      const ph = flatDeptIds.map(() => "?").join(",");
      whereClauses.push(`(departmentId IN (${ph}) OR department IN (${ph}))`);
      params.push(...flatDeptIds, ...flatDeptIds);
    }
    if (filters?.isRejoin === "true") {
      whereClauses.push(buildRejoinHistoryClause("statusHistory"));
    }

    const whereSQL = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : "";
    const [rowsToDelete] = await executeQuery(
      `SELECT id, sectionId, lineId, subSectionId, sections, lines, subSections, stations FROM users ${whereSQL}`,
      params
    );
    await executeQuery(`UPDATE users SET isDeleted = 1 ${whereSQL}`, params);

    await logAudit(req.user.id, "BULK_DELETE_USERS_FILTERED", { filters }, { req });
    await removeUsersFromDepartmentAssignments(rowsToDelete.map(r => r.id));
    await syncHierarchyForRows(rowsToDelete);
    return res.json(new ApiResponse(200, null, "All matching users deleted"));
  }

  if (!ids?.length) throw new ApiError("No IDs provided", 400);

  const [rowsToDelete] = await executeQuery(
    `SELECT sectionId, lineId, subSectionId, sections, lines, subSections, stations FROM users WHERE id IN (${ids.map(() => "?").join(",")})`,
    ids
  );

  // Generate the placeholders for the IN clause
  const placeholders = ids.map(() => "?").join(",");
  await executeQuery(`UPDATE users SET isDeleted = 1 WHERE id IN (${placeholders})`, ids);

  await logAudit(req.user.id, "BULK_DELETE_USERS_LIST", { count: ids.length }, { req });
  await removeUsersFromDepartmentAssignments(ids);
  await syncHierarchyForRows(rowsToDelete);
  res.json(new ApiResponse(200, null, "Selected users deleted"));
});

export const checkAndProcessLevelUpgrades = async (userId) => {
  // Background logic - intentionally left empty or simplified if not critical right now
};

/**
 * Get Temporary Hires (DOJO Hiring)
 */
export const getTemporaryUsers = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const offset = (page - 1) * limit;

  const activeTab = req.query.activeTab || 'all';

  // Handover is a historical event: users who were handed over stay listed even if
  // they are later marked LEFT or soft-deleted, so skip the isDeleted filter there.
  let whereClauses = activeTab === 'handover-candidate' ? [] : ["(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
  let params = [];

  // Current date in Asia/Kolkata, formatted as YYYY-MM-DD, so "today" matches
  // India local time regardless of the DB server's own timezone (e.g. UTC).
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  // Handover list and "Total Handover" card both default to the current month
  // when no date filter is applied, so the tab rows always match the card count.
  const formatISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hasDateFilter = !!(req.query.startDate || req.query.endDate);
  const now = new Date();
  const monthStartStr = formatISO(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEndStr = formatISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  switch (activeTab) {
    case 'today':
      // Today's Entry: isTemporary=1, NOT LEFT, joiningDate = today
      whereClauses.push("u.isTemporary = 1");
      whereClauses.push("(u.status != 'LEFT' OR u.status IS NULL)");
      whereClauses.push("CAST(u.joiningDate AS DATE) = ?");
      params.push(todayStr);
      break;

    case 'all':
      // Practical: isTemporary=1, NOT LEFT, joiningDate != today
      whereClauses.push("u.isTemporary = 1");
      whereClauses.push("(u.status != 'LEFT' OR u.status IS NULL)");
      whereClauses.push("(u.joiningDate IS NULL OR CAST(u.joiningDate AS DATE) != ?)");
      params.push(todayStr);
      break;

    case 'handover-candidate': {
      // Handover: must exist in handover_sheets with APPROVE status in the selected date range.
      // Current status (LEFT) / isTemporary / isDeleted are intentionally ignored.
      let hsDateClause = "";
      const hsDateParams = [];
      if (req.query.startDate) {
        hsDateClause += " AND hs.date >= ?";
        hsDateParams.push(req.query.startDate);
      }
      if (req.query.endDate) {
        hsDateClause += " AND hs.date <= ?";
        hsDateParams.push(req.query.endDate);
      }
      if (!hasDateFilter) {
        hsDateClause += " AND hs.date >= ? AND hs.date <= ?";
        hsDateParams.push(monthStartStr, monthEndStr);
      }

      whereClauses.push(`EXISTS (
        SELECT 1
        FROM handover_sheets hs
        CROSS APPLY OPENJSON(hs.entries) as entry
        WHERE TRY_CAST(JSON_VALUE(entry.value, '$.studentId') AS INT) = u.id
          AND JSON_VALUE(entry.value, '$.interviewStatus') = 'APPROVE'
          ${hsDateClause}
      )`);
      params.push(...hsDateParams);
      break;
    }

    case 'left':
      // Left: isTemporary=1, status=LEFT
      whereClauses.push("u.isTemporary = 1");
      whereClauses.push("u.status = 'LEFT'");
      break;

    default:
      // Fallback: same as practical
      whereClauses.push("u.isTemporary = 1");
      whereClauses.push("(u.status != 'LEFT' OR u.status IS NULL)");
      whereClauses.push("(u.joiningDate IS NULL OR CAST(u.joiningDate AS DATE) != ?)");
      params.push(todayStr);
      break;
  }

  if (req.query.search) {
    const t = `%${req.query.search}%`;
    whereClauses.push("(u.fullName LIKE ? OR u.empId LIKE ? OR u.phoneNumber LIKE ?)");
    params.push(t, t, t);
  }

  if (req.query.gender && req.query.gender !== 'ALL') {
    whereClauses.push("u.gender = ?");
    params.push(req.query.gender);
  }

  if (req.query.reasonOfLeaving === "Other") {
    const ph = PREDEFINED_LEAVING_REASONS.map(() => "?").join(",");
    whereClauses.push(`(u.reasonOfLeaving IS NOT NULL AND u.reasonOfLeaving != '' AND u.reasonOfLeaving NOT IN (${ph}))`);
    params.push(...PREDEFINED_LEAVING_REASONS);
  } else if (req.query.reasonOfLeaving) {
    whereClauses.push("u.reasonOfLeaving = ?");
    params.push(req.query.reasonOfLeaving);
  }

  const departmentId = normalizeParam(req.query.departmentId);
  // Hierarchy join is only needed to resolve d.id, so skip it (and its per-row cost) unless
  // a department filter is actually active.
  const hierarchyJoinSQL = departmentId ? getHierarchyJoinSQL : "";

  if (departmentId) {
    whereClauses.push("d.id = ?");
    params.push(departmentId);
  }

  // Only apply joiningDate filter if NOT on the handover-candidate tab (which is filtered by hs.date)
  if (activeTab !== 'handover-candidate') {
    if (req.query.startDate) {
      whereClauses.push("u.joiningDate >= ?");
      params.push(req.query.startDate);
    }

    if (req.query.endDate) {
      whereClauses.push("u.joiningDate <= ?");
      params.push(req.query.endDate);
    }
  }

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;

  // Fetch Stats — scoped by department/date range when provided, but never by
  // search/gender/today/status, so the cards keep showing totals across every tab.
  let statsWhereClauses = ["u.isTemporary = 1", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
  let statsParams = [];
  if (departmentId) {
    statsWhereClauses.push("d.id = ?");
    statsParams.push(departmentId);
  }
  if (req.query.startDate) {
    statsWhereClauses.push("u.joiningDate >= ?");
    statsParams.push(req.query.startDate);
  }
  if (req.query.endDate) {
    statsWhereClauses.push("u.joiningDate <= ?");
    statsParams.push(req.query.endDate);
  }
  const statsWhereSQL = `WHERE ${statsWhereClauses.join(' AND ')}`;

  const [statsData] = await executeQuery(`
    SELECT
      SUM(CASE WHEN (u.status != 'LEFT' OR u.status IS NULL) AND (u.joiningDate IS NULL OR CAST(u.joiningDate AS DATE) != ?) THEN 1 ELSE 0 END) as total,
      SUM(CASE WHEN u.status = 'LEFT' THEN 1 ELSE 0 END) as leftTotal,
      SUM(CASE WHEN u.status = 'ON_LEAVE' THEN 1 ELSE 0 END) as leaveTotal,
      SUM(CASE WHEN (u.status != 'LEFT' OR u.status IS NULL) AND CAST(u.joiningDate AS DATE) = ? THEN 1 ELSE 0 END) as todayJoined,
      SUM(CASE WHEN (u.status != 'LEFT' OR u.status IS NULL) AND u.gender = 'MALE' THEN 1 ELSE 0 END) as maleCount,
      SUM(CASE WHEN (u.status != 'LEFT' OR u.status IS NULL) AND u.gender = 'FEMALE' THEN 1 ELSE 0 END) as femaleCount
    FROM users u
    ${hierarchyJoinSQL}
    ${statsWhereSQL}
  `, [todayStr, todayStr, ...statsParams]);

  // No isDeleted / LEFT filter: the count must not drop when a handed-over user later leaves.
  let handoverWhereClauses = ["1 = 1"];
  let handoverParams = [];
  if (departmentId) {
    handoverWhereClauses.push("d.id = ?");
    handoverParams.push(departmentId);
  }
  let handoverDateFilterClause = "";
  if (req.query.startDate) {
    handoverDateFilterClause += " AND hs.date >= ?";
    handoverParams.push(req.query.startDate);
  }
  if (req.query.endDate) {
    handoverDateFilterClause += " AND hs.date <= ?";
    handoverParams.push(req.query.endDate);
  }

  // Default to the current month when no date filter is applied, so the
  // "Total Handover" card reflects this month's approvals instead of all-time.
  if (!hasDateFilter) {
    handoverDateFilterClause += " AND hs.date >= ? AND hs.date <= ?";
    handoverParams.push(monthStartStr, monthEndStr);
  }

  const [handoverData] = await executeQuery(`
    SELECT COUNT(DISTINCT u.id) as handoverCount
    FROM users u
    ${hierarchyJoinSQL}
    WHERE ${handoverWhereClauses.join(' AND ')}
      AND EXISTS (
          SELECT 1
          FROM handover_sheets hs
          CROSS APPLY OPENJSON(hs.entries) as entry
          WHERE TRY_CAST(JSON_VALUE(entry.value, '$.studentId') AS INT) = u.id
            AND JSON_VALUE(entry.value, '$.interviewStatus') = 'APPROVE'
            ${handoverDateFilterClause}
      )
  `, handoverParams);
  const handoverCount = handoverData[0]?.handoverCount || 0;

  const [cnt] = await executeQuery(`SELECT COUNT(*) as total FROM users u ${hierarchyJoinSQL} ${whereSQL}`, params);
  const [users] = await executeQuery(`
    SELECT u.*, d.deptName, s_res.sectionName, l_res.lineName, ss_res.subSectionName, st.stationName, ma.assignments,
           (
             SELECT MIN(COALESCE(TRY_CONVERT(DATE, JSON_VALUE(entry.value, '$.statusActionAt')), hs.[date]))
             FROM handover_sheets hs
             CROSS APPLY OPENJSON(hs.entries) AS entry
             WHERE TRY_CAST(JSON_VALUE(entry.value, '$.studentId') AS INT) = u.id
               AND JSON_VALUE(entry.value, '$.interviewStatus') IN ('APPROVE', 'APPROVED')
           ) AS actualHandoverDate
    FROM users u
    ${getHierarchyJoinSQL}
    ${whereSQL}
    ORDER BY u.createdAt DESC
    OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
  `, [...params, offset, limit]);

  res.json(new ApiResponse(200, {
    users: users.map(formatUser),
    totalUsers: cnt[0].total,
    totalPages: Math.ceil(cnt[0].total / limit),
    currentPage: page,
    total: statsData[0].total,
    leftTotal: statsData[0].leftTotal,
    leaveTotal: statsData[0].leaveTotal,
    todayJoined: statsData[0].todayJoined,
    maleCount: statsData[0].maleCount,
    femaleCount: statsData[0].femaleCount,
    handoverCount,
  }, "Temporary users fetched successfully"));
});

/**
 * Get Next Temporary ID Sequence
 */
/**
 * Get Next Temporary ID Sequence
 */
export const getNextTemporaryId = asyncHandler(async (req, res) => {
  const { prefix } = req.query; // e.g. TEMPJEED
  if (!prefix) throw new ApiError("Prefix is required", 400);

  // Clean prefix of any hyphens if they were passed by old frontend
  const cleanPrefix = prefix.replace(/-/g, '');

  const [rows] = await executeQuery(`
    SELECT empId FROM users
    WHERE empId LIKE ? AND isTemporary = 1
    ORDER BY empId DESC
  `, [`${cleanPrefix}%`]);

  let nextSeq = 1;
  let randomPart = Math.floor(100 + Math.random() * 900); // 3-digit random

  if (rows.length > 0) {
    const lastId = rows[0].empId;

    // Attempt to parse sequence from the end (last 3 digits)
    const seqMatch = lastId.match(/(\d{3})$/);
    if (seqMatch) {
      nextSeq = parseInt(seqMatch[1]) + 1;

      // Attempt to extract the random part (3 digits before the sequence)
      // We look for 3 digits that precede the last 3 digits
      const randMatch = lastId.match(/(\d{3})\d{3}$/);
      if (randMatch) {
        randomPart = randMatch[1];
      }
    }
  }

  const formattedSeq = String(nextSeq).padStart(3, '0');
  const nextId = `${cleanPrefix}${randomPart}${formattedSeq}`;

  res.json(new ApiResponse(200, { nextId }, "Next sequence generated"));
});

/**
 * Bulk Update Shift Schedule
 * Merges the provided shiftSchedulePatch into each targeted user's existing shiftSchedule.
 * Patch values of null/"" delete a date key; any valid shift value ("A","B","C","G") sets it.
 * Uses a single SELECT + single CASE-WHEN UPDATE to avoid N+1 queries.
 */
export const bulkUpdateShiftSchedule = asyncHandler(async (req, res) => {
  const { ids, isAllSelected, filters, shiftSchedulePatch } = req.body;

  if (!shiftSchedulePatch || typeof shiftSchedulePatch !== 'object' || Array.isArray(shiftSchedulePatch)) {
    throw new ApiError("shiftSchedulePatch is required and must be a date→shift object", 400);
  }

  // Resolve which user IDs to target
  let userIds = [];

  if (isAllSelected) {
    const assignmentStatus = filters?.assignmentStatus;
    const needsHierarchy = assignmentStatus && ['assigned', 'unassigned'].includes(assignmentStatus);

    if (needsHierarchy) {
      let hierWhere = ["u.isEmployee = 1", "(u.isTrainer = 0 OR u.isTrainer IS NULL)", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
      let hierParams = [];

      if (filters?.search) {
        const t = `%${filters.search}%`;
        hierWhere.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
        hierParams.push(t, t, t);
      }
      if (filters?.status && filters.status !== "ALL") {
        hierWhere.push("u.status = ?");
        hierParams.push(filters.status);
      }
      if (filters?.unit && filters.unit !== "ALL") {
        hierWhere.push("u.unit = ?");
        hierParams.push(filters.unit);
      }
      const hierDeptIds = toIdList(filters?.departmentId);
      if (hierDeptIds.length) {
        const ph = hierDeptIds.map(() => "?").join(",");
        hierWhere.push(`(u.departmentId IN (${ph}) OR u.department IN (${ph}))`);
        hierParams.push(...hierDeptIds, ...hierDeptIds);
      }
      if (filters?.isRejoin === "true") {
        hierWhere.push(buildRejoinHistoryClause("u.statusHistory"));
      }

      const ac = buildAssignmentClause(assignmentStatus, filters.assignmentType);
      if (ac) hierWhere.push(ac);

      const [matchedRows] = await executeQuery(
        `SELECT u.id FROM users u ${getHierarchyJoinSQL} WHERE ${hierWhere.join(' AND ')}`,
        hierParams
      );
      userIds = matchedRows.map(r => r.id);
    } else {
      let whereClauses = [
        "isEmployee = 1",
        "(isTrainer = 0 OR isTrainer IS NULL)",
        "(isDeleted = 0 OR isDeleted IS NULL)",
      ];
      let params = [];

      if (filters?.search) {
        const t = `%${filters.search}%`;
        whereClauses.push("(fullName LIKE ? OR userName LIKE ? OR empId LIKE ?)");
        params.push(t, t, t);
      }
      if (filters?.status && filters.status !== "ALL") {
        whereClauses.push("status = ?");
        params.push(filters.status);
      }
      if (filters?.unit && filters.unit !== "ALL") {
        whereClauses.push("unit = ?");
        params.push(filters.unit);
      }
      const flatDeptIds = toIdList(filters?.departmentId);
      if (flatDeptIds.length) {
        const ph = flatDeptIds.map(() => "?").join(",");
        whereClauses.push(`(departmentId IN (${ph}) OR department IN (${ph}))`);
        params.push(...flatDeptIds, ...flatDeptIds);
      }
      if (filters?.isRejoin === "true") {
        whereClauses.push(buildRejoinHistoryClause("statusHistory"));
      }

      const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
      const [rows] = await executeQuery(`SELECT id FROM users ${whereSQL}`, params);
      userIds = rows.map(r => r.id);
    }
  } else {
    if (!ids?.length) throw new ApiError("No IDs provided", 400);
    userIds = ids;
  }

  if (userIds.length === 0) {
    return res.json(new ApiResponse(200, { updated: 0 }, "No users matched the criteria"));
  }

  // Fetch all existing shiftSchedules in one query
  const inPlaceholders = userIds.map(() => "?").join(",");
  const [users] = await executeQuery(
    `SELECT id, shiftSchedule FROM users WHERE id IN (${inPlaceholders})`,
    userIds
  );

  if (users.length === 0) {
    return res.json(new ApiResponse(200, { updated: 0 }, "No matching users found in database"));
  }

  // Merge patch into each user's schedule in memory
  const updates = users.map(u => {
    const existing = parseJSON(u.shiftSchedule, {});
    const merged = { ...existing };
    for (const [date, shift] of Object.entries(shiftSchedulePatch)) {
      if (shift === null || shift === "" || shift === "REMOVE") {
        delete merged[date];
      } else {
        merged[date] = shift;
      }
    }
    return { id: u.id, shiftSchedule: JSON.stringify(merged) };
  });

  // Single UPDATE using CASE WHEN — 2 total DB round-trips regardless of user count
  const cases = updates.map(() => "WHEN ? THEN ?").join(" ");
  const caseParams = updates.flatMap(u => [u.id, u.shiftSchedule]);
  const updatedIds = updates.map(u => u.id);
  const updatedPlaceholders = updatedIds.map(() => "?").join(",");

  await executeQuery(
    `UPDATE users SET shiftSchedule = CASE id ${cases} END WHERE id IN (${updatedPlaceholders})`,
    [...caseParams, ...updatedIds]
  );

  await logAudit(req.user.id, "BULK_UPDATE_SHIFT_SCHEDULE", {
    count: updates.length,
    isAllSelected: !!isAllSelected,
    datesModified: Object.keys(shiftSchedulePatch).length,
  }, { req });

  // user_hierarchy_snapshots has no live reader (see report.controller.js's unwired
  // getUserHierarchySnapshot); kept fresh via the 30-min background sync in
  // UserHierarchySnapshot.init() instead of rebuilding on every mutation.

  res.json(new ApiResponse(200, { updated: updates.length }, `Shift schedule updated for ${updates.length} user${updates.length !== 1 ? "s" : ""}`));
});

export const bulkUpdateStatusLeft = asyncHandler(async (req, res) => {
  if (!hasPermission(req.user, SYSTEM_PERMISSIONS.USER_CHANGE_STATUS)) {
    throw new ApiError("You do not have permission to change user status", 403);
  }

  const { ids, isAllSelected, filters, leavingDate, reasonOfLeaving } = req.body;

  if (!leavingDate) throw new ApiError("Date of leaving is required", 400);
  if (!reasonOfLeaving) throw new ApiError("Reason of leaving is required", 400);

  // Resolve which user IDs to target
  let userIds = [];

  if (isAllSelected) {
    const assignmentStatus = filters?.assignmentStatus;
    const needsHierarchy = assignmentStatus && ['assigned', 'unassigned'].includes(assignmentStatus);

    if (needsHierarchy) {
      let hierWhere = ["u.isEmployee = 1", "(u.isTrainer = 0 OR u.isTrainer IS NULL)", "(u.isDeleted = 0 OR u.isDeleted IS NULL)"];
      let hierParams = [];

      if (filters?.search) {
        const t = `%${filters.search}%`;
        hierWhere.push("(u.fullName LIKE ? OR u.userName LIKE ? OR u.empId LIKE ?)");
        hierParams.push(t, t, t);
      }
      if (filters?.status && filters.status !== "ALL") {
        hierWhere.push("u.status = ?");
        hierParams.push(filters.status);
      }
      if (filters?.unit && filters.unit !== "ALL") {
        hierWhere.push("u.unit = ?");
        hierParams.push(filters.unit);
      }
      const hierDeptIds = toIdList(filters?.departmentId);
      if (hierDeptIds.length) {
        const ph = hierDeptIds.map(() => "?").join(",");
        hierWhere.push(`(u.departmentId IN (${ph}) OR u.department IN (${ph}))`);
        hierParams.push(...hierDeptIds, ...hierDeptIds);
      }
      if (filters?.isRejoin === "true") {
        hierWhere.push(buildRejoinHistoryClause("u.statusHistory"));
      }

      const ac = buildAssignmentClause(assignmentStatus, filters.assignmentType);
      if (ac) hierWhere.push(ac);

      const [matchedRows] = await executeQuery(
        `SELECT u.id FROM users u ${getHierarchyJoinSQL} WHERE ${hierWhere.join(' AND ')}`,
        hierParams
      );
      userIds = matchedRows.map(r => r.id);
    } else {
      let whereClauses = [
        "isEmployee = 1",
        "(isTrainer = 0 OR isTrainer IS NULL)",
        "(isDeleted = 0 OR isDeleted IS NULL)",
      ];
      let params = [];

      if (filters?.search) {
        const t = `%${filters.search}%`;
        whereClauses.push("(fullName LIKE ? OR userName LIKE ? OR empId LIKE ?)");
        params.push(t, t, t);
      }
      if (filters?.status && filters.status !== "ALL") {
        whereClauses.push("status = ?");
        params.push(filters.status);
      }
      if (filters?.unit && filters.unit !== "ALL") {
        whereClauses.push("unit = ?");
        params.push(filters.unit);
      }
      const flatDeptIds = toIdList(filters?.departmentId);
      if (flatDeptIds.length) {
        const ph = flatDeptIds.map(() => "?").join(",");
        whereClauses.push(`(departmentId IN (${ph}) OR department IN (${ph}))`);
        params.push(...flatDeptIds, ...flatDeptIds);
      }
      if (filters?.isRejoin === "true") {
        whereClauses.push(buildRejoinHistoryClause("statusHistory"));
      }

      const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
      const [rows] = await executeQuery(`SELECT id FROM users ${whereSQL}`, params);
      userIds = rows.map(r => r.id);
    }
  } else {
    if (!ids?.length) throw new ApiError("No IDs provided", 400);
    userIds = ids;
  }

  if (userIds.length === 0) {
    return res.json(new ApiResponse(200, { updated: 0 }, "No users matched the criteria"));
  }

  // Dedupe -- a duplicated id would otherwise produce two matching rows in the
  // JOIN (VALUES ...) history update below, which SQL Server would resolve arbitrarily.
  userIds = [...new Set(userIds)];

  const placeholders = userIds.map(() => "?").join(",");

  // Each user keeps their own status/joiningDate/statusHistory snapshot, so fetch them
  // first and compute one updated history array per user (transitioning into LEFT updates
  // the last entry in place rather than appending). Applied via a single set-based
  // UPDATE...FROM...JOIN(VALUES) statement -- still one round trip regardless of how many
  // users are selected.
  const [fetchedRows] = await executeQuery(`SELECT id, empId, fullName, status, joiningDate, statusHistory FROM users WHERE id IN (${placeholders})`, userIds);

  // One leavingDate is applied to every selected user, so it has to be checked against each
  // user's own joiningDate. Offenders are skipped and reported back rather than failing the
  // whole batch over a single bad row.
  const skipped = [];
  const existingRows = fetchedRows.filter(row => {
    const reason = getJoiningLeavingDateError(row.joiningDate, leavingDate);
    if (reason) skipped.push({ userId: row.id, empId: row.empId, fullName: row.fullName, reason });
    return !reason;
  });

  if (existingRows.length === 0) {
    if (skipped.length > 0) throw new ApiError(`Date of leaving is before the joining date of all ${skipped.length} selected user${skipped.length !== 1 ? "s" : ""}`, 400);
    return res.json(new ApiResponse(200, { updated: 0, skipped }, "No users matched the criteria"));
  }

  const historyValuesSql = existingRows.map(() => "(?, ?)").join(",");
  const historyValuesParams = existingRows.flatMap(row => {
    const updated = getUpdatedStatusHistory(
      row.statusHistory,
      { status: row.status, joiningDate: row.joiningDate, leavingDate: undefined },
      { status: "LEFT", leavingDate },
      { changedBy: req.user?.id, changedByName: req.user?.fullName }
    );
    // No-op (e.g. already LEFT with this same leavingDate): leave history untouched.
    return [row.id, updated ? JSON.stringify(updated) : (row.statusHistory || "[]")];
  });

  await executeQuery(
    `UPDATE u SET u.status = 'LEFT', u.leavingDate = ?, u.reasonOfLeaving = ?, u.reasonOfLeavingByHr = ?, u.updatedAt = GETDATE(),
       u.statusHistory = v.entry
     FROM users u
     JOIN (VALUES ${historyValuesSql}) AS v(id, entry) ON u.id = v.id`,
    [leavingDate, reasonOfLeaving, reasonOfLeaving, ...historyValuesParams]
  );

  const updatedCount = existingRows.length;

  await logAudit(req.user.id, "BULK_UPDATE_STATUS_LEFT", {
    count: updatedCount,
    skipped: skipped.length,
    isAllSelected: !!isAllSelected,
    leavingDate,
    reasonOfLeaving,
  }, { req });

  // user_hierarchy_snapshots has no live reader (see report.controller.js's unwired
  // getUserHierarchySnapshot); kept fresh via the 30-min background sync in
  // UserHierarchySnapshot.init() instead of rebuilding on every mutation.

  const skippedNote = skipped.length > 0 ? `, ${skipped.length} skipped (date of leaving is before joining date)` : "";
  res.json(new ApiResponse(200, { updated: updatedCount, skipped }, `${updatedCount} user${updatedCount !== 1 ? "s" : ""} marked as left${skippedNote}`));
});
