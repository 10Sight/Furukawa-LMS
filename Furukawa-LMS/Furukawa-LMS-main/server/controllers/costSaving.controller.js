import CostSaving from "../models/costSaving.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { hasPermission } from "../middlewares/roleAuth.middleware.js";
import { SYSTEM_PERMISSIONS } from "./rolesPermissions.controller.js";

function hasFullCostSavingAccess(user) {
  if (!user) return false;
  if (user.role === "SUPERADMIN" || user.role === "ADMIN") return true;
  return hasPermission(user, SYSTEM_PERMISSIONS.COST_SAVING_FULL_ACCESS);
}

function canEditProject(user, project) {
  if (hasFullCostSavingAccess(user)) return true;
  if (!user || !project) return false;

  // Custom-text departments (departmentId is NULL) are editable only by Full Access / Admin users
  if (!project.departmentId) return false;

  const targetDeptId = Number(project.departmentId);
  if (user.departmentId && Number(user.departmentId) === targetDeptId) return true;
  if (Array.isArray(user.departments)) {
    return user.departments.some(
      (d) => Number(d?.id || d?._id || d) === targetDeptId
    );
  }
  return false;
}

function toNum(v) {
  if (v === null || v === undefined || v === "" || v === "-") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatTotal(num) {
  if (!Number.isFinite(num)) return "0.000";
  return num.toFixed(3);
}

function buildComputedSheet(raw) {
  const { plan, projects } = raw;
  const grandPlan = Array(12).fill(0);
  const grandActual = Array(12).fill(0);
  let grandInv = 0;
  let grandInvActual = 0;

  const computedProjects = projects.map((proj) => {
    const monthlyPlan = Array(12).fill(0);
    const monthlyActual = Array(12).fill(0);
    let hasAnyPlan = false;
    let hasAnyActual = false;

    const rows = (proj.rows || []).map((r) => {
      let rowPlanTotal = 0;
      let rowActualTotal = 0;
      let rowHasPlan = false;
      let rowHasActual = false;

      for (let m = 0; m < 12; m++) {
        const pv = r.planValues?.[m];
        const av = r.actualValues?.[m];
        if (pv !== "" && pv !== null && pv !== undefined && pv !== "-") {
          const pn = toNum(pv);
          monthlyPlan[m] += pn;
          grandPlan[m] += pn;
          rowPlanTotal += pn;
          hasAnyPlan = true;
          rowHasPlan = true;
        }
        if (av !== "" && av !== null && av !== undefined && av !== "-") {
          const an = toNum(av);
          monthlyActual[m] += an;
          grandActual[m] += an;
          rowActualTotal += an;
          hasAnyActual = true;
          rowHasActual = true;
        }
      }

      grandInv += toNum(r.investmentMinr);
      grandInvActual += toNum(r.investmentActualMinr);

      return {
        ...r,
        planRowTotal: rowHasPlan ? formatTotal(rowPlanTotal) : "",
        actualRowTotal: rowHasActual ? formatTotal(rowActualTotal) : "",
      };
    });

    const cumPlan = Array(12).fill(0);
    const cumActual = Array(12).fill(0);
    let runningP = 0;
    let runningA = 0;
    let totalMonthlyPlan = 0;
    let totalMonthlyActual = 0;

    for (let m = 0; m < 12; m++) {
      runningP += monthlyPlan[m];
      runningA += monthlyActual[m];
      cumPlan[m] = formatTotal(runningP);
      cumActual[m] = formatTotal(runningA);
      totalMonthlyPlan += monthlyPlan[m];
      totalMonthlyActual += monthlyActual[m];
    }

    return {
      ...proj,
      rows,
      footer: {
        plan: monthlyPlan.map((v) => formatTotal(v)),
        actual: monthlyActual.map((v) => formatTotal(v)),
        planTotal: hasAnyPlan ? formatTotal(totalMonthlyPlan) : "0.000",
        actualTotal: hasAnyActual ? formatTotal(totalMonthlyActual) : "0.000",
        cumPlan,
        cumActual,
      },
    };
  });

  const grandPlanTotal = grandPlan.reduce((a, b) => a + b, 0);
  const grandActualTotal = grandActual.reduce((a, b) => a + b, 0);

  return {
    plan,
    projects: computedProjects,
    grandTotal: {
      investmentMinr: grandInv > 0 ? formatTotal(grandInv) : "",
      investmentActualMinr: grandInvActual > 0 ? formatTotal(grandInvActual) : "",
      plan: grandPlan.map((v) => formatTotal(v)),
      actual: grandActual.map((v) => formatTotal(v)),
      planTotal: formatTotal(grandPlanTotal),
      actualTotal: formatTotal(grandActualTotal),
    },
  };
}

export const getCarryForwardPlan = asyncHandler(async (req, res) => {
  const { unit = "Bawal", year } = req.query;
  const targetYear = String(year || new Date().getFullYear());

  const raw = await CostSaving.getCarryForwardSheet({
    unit: String(unit).trim() || "Bawal",
    year: targetYear,
  });

  const fullAccess = hasFullCostSavingAccess(req.user);
  const sheet = buildComputedSheet(raw);
  sheet.availableYears = raw.availableYears || [targetYear];
  sheet.projects = sheet.projects.map((p) => ({
    ...p,
    canEdit: fullAccess,
  }));
  sheet.permissions = {
    fullAccess,
    userDepartmentId: req.user?.departmentId || null,
  };

  return res.status(200).json(new ApiResponse(200, sheet, "Carry Forward sheet fetched"));
});

export const createCarryForwardYear = asyncHandler(async (req, res) => {
  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError("Only Full Access or Admin users can perform Carry Forward operations", 403);
  }
  const { unit = "Bawal", targetYear } = req.body;
  if (!targetYear || !/^\d{4}$/.test(String(targetYear).trim())) {
    throw new ApiError("Valid 4-digit year is required (e.g. 2027)", 400);
  }

  const result = await CostSaving.duplicateCarryForwardYear({
    unit: String(unit).trim() || "Bawal",
    targetYear: String(targetYear).trim(),
    userId: req.user?.id || req.user?._id || null,
  });

  if (result.alreadyExists) {
    throw new ApiError(`Carry Forward data for ${result.destYear} already exists`, 400);
  }
  if (result.noSourceData) {
    throw new ApiError(
      `No Carry Forward data found in immediate previous year (${result.prevYear}) to duplicate into ${result.destYear}`,
      400
    );
  }

  return res.status(201).json(
    new ApiResponse(
      201,
      result,
      `Duplicated ${result.createdCount} row(s) from ${result.prevYear} into ${result.destYear}`
    )
  );
});

export const deleteCarryForwardYear = asyncHandler(async (req, res) => {
  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError("Only Full Access or Admin users can delete a Carry Forward year", 403);
  }
  const unit = String(req.query.unit || req.body?.unit || "Bawal").trim();
  const year = String(req.query.year || req.body?.year || "").trim();
  if (!year || !/^\d{4}$/.test(year)) {
    throw new ApiError("Valid 4-digit year is required", 400);
  }

  const result = await CostSaving.deleteCarryForwardYear({ unit, year });
  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      `Deleted ${result.deletedCount} Carry Forward row(s) for ${year}`
    )
  );
});

export const getYearlyPlans = asyncHandler(async (req, res) => {
  const { unit = "Bawal", year = "ALL" } = req.query;
  const plans = await CostSaving.listPlans({ unit, year });
  return res.status(200).json(new ApiResponse(200, plans, "Yearly plans fetched"));
});

export const createYearlyPlan = asyncHandler(async (req, res) => {
  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError("Only Full Access or Admin users can create yearly plans", 403);
  }
  const { unit = "Bawal", projectName, year } = req.body;
  if (!projectName || !String(projectName).trim()) {
    throw new ApiError("Project name is required", 400);
  }
  if (!year || !/^\d{4}$/.test(String(year).trim())) {
    throw new ApiError("Valid 4-digit year is required", 400);
  }

  const ownerId = req.user?.id || req.user?._id || null;
  const ownerName = req.user?.fullName || req.user?.userName || "Unknown";

  const created = await CostSaving.createPlan({
    unit: String(unit).trim() || "Bawal",
    projectName,
    year,
    ownerId,
    ownerName,
  });

  return res.status(201).json(new ApiResponse(201, created, "Yearly plan created"));
});

export const deleteYearlyPlan = asyncHandler(async (req, res) => {
  const { planId } = req.params;
  const existing = await CostSaving.findPlanById(planId);
  if (!existing) throw new ApiError("Yearly plan not found", 404);

  const isOwner =
    existing.ownerId &&
    req.user?.id &&
    Number(existing.ownerId) === Number(req.user.id);

  if (!hasFullCostSavingAccess(req.user) && !isOwner) {
    throw new ApiError("Only Full Access users or plan owner can delete plans", 403);
  }

  await CostSaving.deletePlan(planId);
  return res.status(200).json(new ApiResponse(200, null, "Yearly plan deleted"));
});

export const getPlanSheet = asyncHandler(async (req, res) => {
  const { planId } = req.params;
  const raw = await CostSaving.getPlanSheet(planId);
  if (!raw) throw new ApiError("Yearly plan not found", 404);

  const fullAccess = hasFullCostSavingAccess(req.user);
  const sheet = buildComputedSheet(raw);

  sheet.projects = sheet.projects.map((p) => ({
    ...p,
    canEdit: fullAccess,
  }));
  sheet.permissions = {
    fullAccess,
    userDepartmentId: req.user?.departmentId || null,
  };

  return res.status(200).json(new ApiResponse(200, sheet, "Plan sheet fetched"));
});

export const addProjectToPlan = asyncHandler(async (req, res) => {
  const { planId } = req.params;
  const { departmentId, departmentName, rowCount = 1 } = req.body;

  const plan = await CostSaving.findPlanById(planId);
  if (!plan) throw new ApiError("Yearly plan not found", 404);

  if (!departmentName || !String(departmentName).trim()) {
    throw new ApiError("Department name is required", 400);
  }

  // Non-full-access users can only add projects for their own DB department
  const fullAccess = hasFullCostSavingAccess(req.user);
  if (!fullAccess) {
    if (!departmentId || Number(departmentId) !== Number(req.user?.departmentId)) {
      throw new ApiError(
        "You can only add projects for your own department unless you have Full Access",
        403
      );
    }
  }

  const existingProject = await CostSaving.findProjectByPlanAndDepartment(
    planId,
    departmentId || null,
    departmentName
  );
  if (existingProject) {
    throw new ApiError(
      `Project for department "${existingProject.departmentName}" already exists in this yearly plan`,
      409
    );
  }

  const project = await CostSaving.addProject({
    planId,
    departmentId: departmentId || null,
    departmentName,
    rowCount,
    createdBy: req.user?.id || null,
  });

  return res.status(201).json(new ApiResponse(201, project, "Project added to plan"));
});

export const addRowToProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const project = await CostSaving.findProjectById(projectId);
  if (!project) throw new ApiError("Project not found", 404);

  if (!canEditProject(req.user, project)) {
    throw new ApiError("You do not have permission to add rows to this department", 403);
  }

  const row = await CostSaving.addRowToProject(projectId);
  return res.status(201).json(new ApiResponse(201, row, "Row added to project"));
});

export const updateRow = asyncHandler(async (req, res) => {
  const { rowId } = req.params;
  const rowWithProj = await CostSaving.findRowWithProject(rowId);
  if (!rowWithProj) throw new ApiError("Row not found", 404);

  if (!canEditProject(req.user, rowWithProj)) {
    throw new ApiError(
      "Only users from the same department or Full Access users can edit this row",
      403
    );
  }

  const { itemName, investmentMinr, investmentActualMinr, totalPlanSaving, planValues, actualValues } = req.body;
  const updated = await CostSaving.updateRow(rowId, {
    itemName,
    investmentMinr,
    investmentActualMinr,
    totalPlanSaving,
    planValues,
    actualValues,
  });

  return res.status(200).json(new ApiResponse(200, updated, "Row updated"));
});

export const deleteRow = asyncHandler(async (req, res) => {
  const { rowId } = req.params;
  const rowWithProj = await CostSaving.findRowWithProject(rowId);
  if (!rowWithProj) throw new ApiError("Row not found", 404);

  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError(
      "Only Full Access or Admin users can delete rows",
      403
    );
  }

  const result = await CostSaving.deleteRow(rowId);
  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      result?.deletedProject ? "Last row deleted; project removed" : "Row deleted"
    )
  );
});

export const carryForwardRow = asyncHandler(async (req, res) => {
  const { rowId } = req.params;
  const rowWithProj = await CostSaving.findRowWithProject(rowId);
  if (!rowWithProj) throw new ApiError("Row not found", 404);

  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError(
      "Only Full Access or Admin users can carry forward rows",
      403
    );
  }

  const result = await CostSaving.carryForwardRow({
    rowId,
    userId: req.user?.id || req.user?._id || null,
  });

  if (result?.alreadyExists) {
    return res
      .status(200)
      .json(new ApiResponse(200, result, "Row is already in Carry Forward for this year"));
  }

  return res
    .status(201)
    .json(new ApiResponse(201, result, "Row carried forward successfully"));
});

export const updateCarryForwardRow = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await CostSaving.findCarryForwardRowById(id);
  if (!existing) throw new ApiError("Carry forward row not found", 404);

  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError(
      "Only Full Access or Admin users can edit Carry Forward rows",
      403
    );
  }

  const { itemName, investmentMinr, investmentActualMinr, totalPlanSaving, planValues, actualValues } = req.body;
  const updated = await CostSaving.updateCarryForwardRow(id, {
    itemName,
    investmentMinr,
    investmentActualMinr,
    totalPlanSaving,
    planValues,
    actualValues,
  });

  return res.status(200).json(new ApiResponse(200, updated, "Carry forward row updated"));
});

export const deleteCarryForwardRow = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await CostSaving.findCarryForwardRowById(id);
  if (!existing) throw new ApiError("Carry forward row not found", 404);

  if (!hasFullCostSavingAccess(req.user)) {
    throw new ApiError(
      "Only Full Access or Admin users can delete Carry Forward rows",
      403
    );
  }

  await CostSaving.deleteCarryForwardRow(id);
  return res.status(200).json(new ApiResponse(200, null, "Carry forward row deleted"));
});

export const getSummary = asyncHandler(async (req, res) => {
  const unit = String(req.query.unit || "Bawal").trim();
  const year = req.query.year ? String(req.query.year).trim() : undefined;
  const rawMonth = req.query.month !== undefined ? Number(req.query.month) : new Date().getMonth();
  const monthIndex = Number.isInteger(rawMonth) && rawMonth >= 0 && rawMonth <= 11 ? rawMonth : new Date().getMonth();

  const raw = await CostSaving.getSummarySheetData({ unit, year, monthIndex });

  const remarkMap = new Map();
  for (const rm of raw.remarks || []) {
    const key = String(rm.departmentKey || rm.departmentName || "").trim().toLowerCase();
    if (key) remarkMap.set(key, rm);
  }

  const deptMap = new Map();
  for (const proj of raw.projects || []) {
    const deptName = String(proj.departmentName || "").trim();
    const deptKey = deptName.toLowerCase();
    if (!deptKey) continue;

    if (!deptMap.has(deptKey)) {
      deptMap.set(deptKey, {
        department: deptName,
        departmentId: proj.departmentId || null,
        investmentPlan: 0,
        investmentActual: 0,
        planCumulative: 0,
        actualCumulative: 0,
        editable: canEditProject(req.user, proj),
      });
    }

    const entry = deptMap.get(deptKey);
    if (!entry.departmentId && proj.departmentId) entry.departmentId = proj.departmentId;
    if (canEditProject(req.user, proj)) entry.editable = true;

    for (const r of proj.rows || []) {
      entry.investmentPlan += toNum(r.investmentMinr);
      entry.investmentActual += toNum(r.investmentActualMinr);
      for (let m = 0; m <= monthIndex; m++) {
        entry.planCumulative += toNum(r.planValues?.[m]);
        entry.actualCumulative += toNum(r.actualValues?.[m]);
      }
    }
  }

  const rows = Array.from(deptMap.entries()).map(([deptKey, entry]) => {
    const rm = remarkMap.get(deptKey) || {};
    const gap = entry.actualCumulative - entry.planCumulative;
    return {
      department: entry.department,
      departmentId: entry.departmentId,
      investmentPlan: Number(entry.investmentPlan.toFixed(3)),
      investmentActual: Number(entry.investmentActual.toFixed(3)),
      planCumulative: Number(entry.planCumulative.toFixed(3)),
      actualCumulative: Number(entry.actualCumulative.toFixed(3)),
      gap: Number(gap.toFixed(3)),
      reason: rm.reason || "",
      cause: rm.cause || "",
      recoveryPlan: rm.recoveryPlan || "",
      editable: entry.editable,
    };
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        unit: raw.unit,
        year: raw.year,
        monthIndex: raw.monthIndex,
        availableYears: raw.availableYears,
        fullAccess: hasFullCostSavingAccess(req.user),
        rows,
      },
      "Summary data fetched"
    )
  );
});

export const saveSummaryRemark = asyncHandler(async (req, res) => {
  const unit = String(req.body.unit || "Bawal").trim();
  const year = String(req.body.year || "").trim();
  const monthIndex = Number(req.body.monthIndex);
  const departmentName = String(req.body.departmentName || "").trim();
  const { reason, cause, recoveryPlan } = req.body;

  if (!year) throw new ApiError("Year is required", 400);
  if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    throw new ApiError("Valid monthIndex (0-11) is required", 400);
  }
  if (!departmentName) throw new ApiError("Department name is required", 400);

  if (!hasFullCostSavingAccess(req.user)) {
    const raw = await CostSaving.getSummarySheetData({ unit, year, monthIndex });
    const deptKey = departmentName.toLowerCase();
    const matchingProjects = (raw.projects || []).filter(
      (p) => String(p.departmentName || "").trim().toLowerCase() === deptKey
    );
    const allowed = matchingProjects.some((p) => canEditProject(req.user, p));
    if (!allowed) {
      throw new ApiError(
        "Only users from the same department or Full Access users can edit summary remarks",
        403
      );
    }
  }

  const saved = await CostSaving.upsertSummaryRemark({
    unit,
    year,
    monthIndex,
    departmentName,
    reason,
    cause,
    recoveryPlan,
    userId: req.user?.id,
  });

  return res.status(200).json(new ApiResponse(200, saved, "Summary remark saved"));
});

function hasCellValue(v) {
  if (v === null || v === undefined) return false;
  const s = String(v).trim();
  return s !== "" && s !== "-";
}

function fmt2(n) {
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

function computeMonthlyProjectStatus(raw) {
  const planCF = Array(12).fill(0);
  const actualCF = Array(12).fill(0);
  const hasActualCF = Array(12).fill(false);

  for (const r of raw.carryForwardRows || []) {
    for (let m = 0; m < 12; m++) {
      planCF[m] += toNum(r.planValues?.[m]);
      if (hasCellValue(r.actualValues?.[m])) {
        hasActualCF[m] = true;
        actualCF[m] += toNum(r.actualValues[m]);
      }
    }
  }

  const planNew = Array(12).fill(0);
  const actualNew = Array(12).fill(0);
  const hasActualNew = Array(12).fill(false);

  const deptMap = new Map();
  for (const proj of raw.projects || []) {
    const deptName = String(proj.departmentName || "").trim();
    const deptKey = deptName.toLowerCase();
    if (!deptKey) continue;

    if (!deptMap.has(deptKey)) {
      deptMap.set(deptKey, {
        department: deptName,
        plan: 0,
        complete: 0,
        ongoing: 0,
        rejected: "",
      });
    }
    const deptEntry = deptMap.get(deptKey);

    for (const r of proj.rows || []) {
      for (let m = 0; m < 12; m++) {
        planNew[m] += toNum(r.planValues?.[m]);
        if (hasCellValue(r.actualValues?.[m])) {
          hasActualNew[m] = true;
          actualNew[m] += toNum(r.actualValues[m]);
        }
      }

      if (String(r.itemName || "").trim() !== "") {
        deptEntry.plan += 1;
        const anyActual = (r.actualValues || []).some((v) => hasCellValue(v));
        if (anyActual) {
          deptEntry.complete += 1;
        } else {
          deptEntry.ongoing += 1;
        }
      }
    }
  }

  const netPlan = Array(12).fill(0);
  const actualTotal = Array(12).fill(null);
  const planCum = Array(12).fill(0);
  const actualCum = Array(12).fill(null);

  let lastActualMonth = -1;
  for (let m = 0; m < 12; m++) {
    if (hasActualCF[m] || hasActualNew[m]) lastActualMonth = m;
  }

  let runPlan = 0;
  let runActual = 0;
  for (let m = 0; m < 12; m++) {
    netPlan[m] = planCF[m] + planNew[m];
    runPlan += netPlan[m];
    planCum[m] = runPlan;

    if (m <= lastActualMonth) {
      const aVal = actualCF[m] + actualNew[m];
      actualTotal[m] = aVal;
      runActual += aVal;
      actualCum[m] = runActual;
    }
  }

  const sumArr = (arr) => arr.reduce((acc, v) => acc + (Number(v) || 0), 0);

  return {
    planCF,
    actualCF,
    hasActualCF,
    planNew,
    actualNew,
    hasActualNew,
    netPlan,
    actualTotal,
    planCum,
    actualCum,
    lastActualMonth,
    planCFCumNum: sumArr(planCF),
    actualCFCumNum: sumArr(actualCF),
    planNewCumNum: sumArr(planNew),
    actualNewCumNum: sumArr(actualNew),
    deptMap,
  };
}

export const getTargets = asyncHandler(async (req, res) => {
  const unit = String(req.query.unit || "Bawal").trim();
  const years = await CostSaving.getPlanYearsForUnit(unit);

  const rows = [];
  for (const yr of years) {
    const raw = await CostSaving.getProjectStatusData({ unit, year: yr });
    const computed = computeMonthlyProjectStatus(raw);

    const targetNum = computed.planCum[11] || 0;
    const carryForwardNum = computed.planCFCumNum || 0;
    const savingFromProjectsNum = targetNum - carryForwardNum;
    const hasActual = computed.lastActualMonth >= 0;
    const actualSavingNum = hasActual ? computed.actualCum[computed.lastActualMonth] : null;

    rows.push({
      year: yr,
      target: fmt2(targetNum),
      carryForwardSaving: fmt2(carryForwardNum),
      savingFromProjects: fmt2(savingFromProjectsNum),
      actualSaving: actualSavingNum !== null ? fmt2(actualSavingNum) : "",
    });
  }

  return res.status(200).json(new ApiResponse(200, { unit, rows }, "Targets data fetched"));
});

export const getProjectStatus = asyncHandler(async (req, res) => {
  const unit = String(req.query.unit || "Bawal").trim();
  const year = String(req.query.year || new Date().getFullYear()).trim();

  const raw = await CostSaving.getProjectStatusData({ unit, year });
  const c = computeMonthlyProjectStatus(raw);

  const monthlySummary = {
    planCarryForward: c.planCF.map((v) => fmt2(v)),
    planCarryForwardCum: fmt2(c.planCFCumNum),
    actualCarryForward: c.actualCF.map((v, m) =>
      m <= c.lastActualMonth && c.hasActualCF[m] ? fmt2(v) : m <= c.lastActualMonth ? "0.00" : ""
    ),
    actualCarryForwardCum: fmt2(c.actualCFCumNum),
    planNewProjects: c.planNew.map((v) => fmt2(v)),
    planNewProjectsCum: fmt2(c.planNewCumNum),
    actualNewProjects: c.actualNew.map((v, m) =>
      m <= c.lastActualMonth && c.hasActualNew[m] ? fmt2(v) : m <= c.lastActualMonth ? "0.00" : ""
    ),
    actualNewProjectsCum: fmt2(c.actualNewCumNum),
    netPlan: c.netPlan.map((v) => fmt2(v)),
    actualTotal: c.actualTotal.map((v) => (v !== null ? fmt2(v) : "")),
    planCumulative: c.planCum.map((v) => fmt2(v)),
    actualCumulative: c.actualCum.map((v) => (v !== null ? fmt2(v) : "")),
  };

  const departmentStatus = Array.from(c.deptMap.values());
  const departmentTotals = departmentStatus.reduce(
    (acc, r) => ({
      plan: acc.plan + r.plan,
      complete: acc.complete + r.complete,
      ongoing: acc.ongoing + r.ongoing,
    }),
    { plan: 0, complete: 0, ongoing: 0 }
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        unit: raw.unit,
        year: raw.year,
        monthlySummary,
        departmentStatus,
        departmentTotals,
      },
      "Project status data fetched"
    )
  );
});
