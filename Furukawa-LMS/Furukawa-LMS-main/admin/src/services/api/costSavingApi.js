import axiosInstance from "@/services/requests/axiosInstance.js";

export async function fetchTargets({ unit }) {
  const res = await axiosInstance.get("/api/v1/cost-saving/targets", {
    params: { unit },
  });
  return res.data?.data;
}

export async function fetchProjectStatus({ unit, year }) {
  const res = await axiosInstance.get("/api/v1/cost-saving/project-status", {
    params: { unit, ...(year ? { year } : {}) },
  });
  return res.data?.data;
}

export async function fetchSummaryData({ unit, year, month }) {
  const res = await axiosInstance.get("/api/v1/cost-saving/summary", {
    params: { unit, ...(year ? { year } : {}), ...(month !== undefined ? { month } : {}) },
  });
  return res.data?.data;
}

export async function saveSummaryRemark({ unit, year, monthIndex, departmentName, reason, cause, recoveryPlan }) {
  const res = await axiosInstance.put("/api/v1/cost-saving/summary/remarks", {
    unit,
    year,
    monthIndex,
    departmentName,
    reason,
    cause,
    recoveryPlan,
  });
  return res.data?.data;
}

export async function fetchCarryForwardPlan(unit, year) {
  const res = await axiosInstance.get("/api/v1/cost-saving/carry-forward", {
    params: { unit, ...(year ? { year } : {}) },
  });
  return res.data?.data;
}

export async function createCarryForwardYear({ unit, targetYear }) {
  const res = await axiosInstance.post("/api/v1/cost-saving/carry-forward/new-year", {
    unit,
    targetYear,
  });
  return res.data;
}

export async function deleteCarryForwardYear({ unit, year }) {
  const res = await axiosInstance.delete("/api/v1/cost-saving/carry-forward/year", {
    params: { unit, year },
  });
  return res.data;
}

export async function fetchYearlyPlans({ unit, year = "ALL" }) {
  const res = await axiosInstance.get("/api/v1/cost-saving/plans", {
    params: { unit, year },
  });
  return res.data?.data || [];
}

export async function createYearlyPlan({ unit, projectName, year }) {
  const res = await axiosInstance.post("/api/v1/cost-saving/plans", {
    unit,
    projectName,
    year,
  });
  return res.data?.data;
}

export async function deleteYearlyPlan(planId) {
  const res = await axiosInstance.delete(`/api/v1/cost-saving/plans/${planId}`);
  return res.data;
}

export async function fetchPlanSheet(planId) {
  const res = await axiosInstance.get(`/api/v1/cost-saving/plans/${planId}/sheet`);
  return res.data?.data;
}

export async function addProjectToPlan(planId, { departmentId, departmentName, rowCount }) {
  const res = await axiosInstance.post(`/api/v1/cost-saving/plans/${planId}/projects`, {
    departmentId,
    departmentName,
    rowCount,
  });
  return res.data?.data;
}

export async function addRowToProject(projectId) {
  const res = await axiosInstance.post(`/api/v1/cost-saving/projects/${projectId}/rows`);
  return res.data?.data;
}

export async function updateCostSavingRow(rowId, payload) {
  const res = await axiosInstance.patch(`/api/v1/cost-saving/rows/${rowId}`, payload);
  return res.data?.data;
}

export async function deleteCostSavingRow(rowId) {
  const res = await axiosInstance.delete(`/api/v1/cost-saving/rows/${rowId}`);
  return res.data;
}

export async function carryForwardCostSavingRow(rowId) {
  const res = await axiosInstance.post(`/api/v1/cost-saving/rows/${rowId}/carry-forward`);
  return res.data;
}

export async function updateCarryForwardRow(id, payload) {
  const res = await axiosInstance.patch(`/api/v1/cost-saving/carry-forward/rows/${id}`, payload);
  return res.data?.data;
}

export async function deleteCarryForwardRow(id) {
  const res = await axiosInstance.delete(`/api/v1/cost-saving/carry-forward/rows/${id}`);
  return res.data;
}

export async function fetchDepartmentsList() {
  const res = await axiosInstance.get("/api/departments", {
    params: { page: 1, limit: 200 },
  });
  const d = res.data?.data;
  if (Array.isArray(d?.departments)) return d.departments;
  if (Array.isArray(d)) return d;
  return [];
}
