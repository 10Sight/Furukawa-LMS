const STORAGE_KEY = "fme_cost_saving_yearly_plans_v1";

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAll(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function getYearlyPlans(unit = "Bawal") {
  const all = readAll();
  if (Array.isArray(all[unit]) && all[unit].length > 0) {
    return all[unit];
  }
  return [
    {
      id: "default-2026",
      projectName: "Cost Saving - 2026",
      ownerName: "Cost Saving Team",
      year: "2026",
      unit,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "default-2025",
      projectName: "Carry Forward - 2025",
      ownerName: "Cost Saving Team",
      year: "2025",
      unit,
      createdAt: "2025-01-01T00:00:00.000Z",
    },
    {
      id: "default-2024",
      projectName: "Implemented - Cost Reduction Projects",
      ownerName: "Cost Saving Team",
      year: "2024",
      unit,
      createdAt: "2024-01-01T00:00:00.000Z",
    },
  ];
}

export function addYearlyPlan(unit = "Bawal", { projectName, ownerName, year }) {
  const all = readAll();
  const list = Array.isArray(all[unit]) ? all[unit] : [];
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    projectName: String(projectName || "").trim(),
    ownerName: String(ownerName || "").trim(),
    year: String(year || new Date().getFullYear()).trim(),
    unit,
    createdAt: new Date().toISOString(),
  };
  all[unit] = [item, ...list];
  writeAll(all);
  return all[unit];
}

export function deleteYearlyPlan(unit = "Bawal", id) {
  const all = readAll();
  const list = Array.isArray(all[unit]) ? all[unit] : [];
  all[unit] = list.filter((p) => p.id !== id);
  writeAll(all);
  return all[unit];
}
