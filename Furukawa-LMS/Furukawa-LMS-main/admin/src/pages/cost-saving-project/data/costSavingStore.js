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
  return Array.isArray(all[unit]) ? all[unit] : [];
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
