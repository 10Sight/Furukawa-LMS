const ENV_BASE = import.meta?.env?.VITE_BASE_URL;
const rawHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
const hostname = rawHost === "localhost" || rawHost === "::1" ? "127.0.0.1" : rawHost;
const API_BASE_URL = (ENV_BASE || `http://${hostname}:3000`).replace(/\/+$/, "");

const MMI_API_BASE = `${API_BASE_URL}/api/man-machine-interlink`;

export async function fetchMachinesSnapshot() {
  const res = await fetch(`${MMI_API_BASE}/machines`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch machine snapshot (${res.status})`);
  }
  return res.json();
}

export function subscribeMachineStatusStream({ onData, onOpen, onError } = {}) {
  const evtSource = new EventSource(`${MMI_API_BASE}/stream`);

  evtSource.onopen = () => {
    if (onOpen) onOpen();
  };

  evtSource.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data);
      if (onData) onData(Array.isArray(parsed) ? parsed : []);
    } catch (err) {
      console.error("Invalid machine status SSE payload:", err);
    }
  };

  evtSource.onerror = (err) => {
    if (onError) onError(err);
  };

  return () => {
    evtSource.close();
  };
}

export async function fetchMachineSummary(machineId, date) {
  const params = new URLSearchParams({ machineId });
  if (date) params.set("date", date);

  const res = await fetch(`${MMI_API_BASE}/summary?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch machine summary (${res.status})`);
  }
  return res.json();
}

export async function saveMachineShiftSummary(payload) {
  const res = await fetch(`${MMI_API_BASE}/summary`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Failed to save machine summary (${res.status})`);
  }
  return res.json();
}

/**
 * Production day runs 06:00 AM -> 06:00 AM next day.
 * Between 00:00 and 05:59, the active production date is yesterday.
 */
export function getCurrentProductionDate(now = new Date()) {
  const d = new Date(now);
  if (d.getHours() < 6) {
    d.setDate(d.getDate() - 1);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getCurrentShiftId(now = new Date()) {
  const totalMinutes = now.getHours() * 60 + now.getMinutes();
  if (totalMinutes >= 360 && totalMinutes < 870) return "A";
  if (totalMinutes >= 870 && totalMinutes < 1380) return "B";
  return "C";
}

/**
 * Extract trailing machine number from machine_id (e.g. "C&C-14" -> 14, "14" -> 14).
 */
export function extractMachineNumber(machineId) {
  const match = String(machineId || "").match(/(\d+)\s*$/);
  return match ? Number.parseInt(match[1], 10) : null;
}

export function buildMachineStatusMap(records = []) {
  const map = new Map();
  for (const rec of records) {
    const num = extractMachineNumber(rec?.machine_id);
    if (num !== null) {
      map.set(num, rec);
    }
  }
  return map;
}

export async function fetchYy8FerruelRecords({
  page = 1,
  limit = 20,
  date = "",
  month = "",
  shift = "",
  status = "",
  search = "",
  partNumber = "",
  lotNo = "",
  circuitNo = "",
  wireType = "",
  innerPresence = "",
  outerPresence = "",
  visualCheck1 = "",
  visualCheck2 = "",
  remark = "",
  columnFilters = null,
  sortBy = "",
  sortDir = "DESC",
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (date) params.set("date", date);
  if (month) params.set("month", month);
  if (shift) params.set("shift", shift);
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  if (partNumber) params.set("partNumber", partNumber);
  if (lotNo) params.set("lotNo", lotNo);
  if (circuitNo) params.set("circuitNo", circuitNo);
  if (wireType) params.set("wireType", wireType);
  if (innerPresence) params.set("innerPresence", innerPresence);
  if (outerPresence) params.set("outerPresence", outerPresence);
  if (visualCheck1) params.set("visualCheck1", visualCheck1);
  if (visualCheck2) params.set("visualCheck2", visualCheck2);
  if (remark) params.set("remark", remark);
  if (columnFilters && Object.keys(columnFilters).length > 0) {
    params.set("columnFilters", JSON.stringify(columnFilters));
  }
  if (sortBy) {
    params.set("sortBy", sortBy);
    params.set("sortDir", sortDir || "DESC");
  }

  const res = await fetch(`${MMI_API_BASE}/yy8/records?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch YY8 Ferruel records (${res.status})`);
  }
  return res.json();
}

export async function fetchYy8FilterOptions({ column, q = "" }) {
  const params = new URLSearchParams({ column });
  if (q) params.set("q", q);
  const res = await fetch(`${MMI_API_BASE}/yy8/filter-options?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch filter options (${res.status})`);
  }
  return res.json();
}

export function getYy8ImageUrl(relPath) {
  if (!relPath) return "";
  const clean = String(relPath).replace(/^\/+/, "");
  return `${MMI_API_BASE}/yy8/uploads/${clean}`;
}

export function getYy8VisualImageUrl(relPath) {
  if (!relPath) return "";
  const clean = String(relPath).replace(/^\/+/, "");
  return `${MMI_API_BASE}/yy8/visual-uploads/${clean}`;
}

export async function fetchYy8VisualInspectionOptions() {
  const res = await fetch(`${MMI_API_BASE}/yy8/visual-inspection/options`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data?.error || `Failed (${res.status})`, stations: [], lines: ["LK"] };
  }
  return data;
}

export async function fetchYy8VisualInspection({
  dateFrom = "",
  dateTo = "",
  station = "VISUAL",
  lineNo = "LK",
  search = "",
  page = 1,
  limit = 50,
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (dateFrom) params.set("dateFrom", dateFrom);
  if (dateTo) params.set("dateTo", dateTo);
  if (station) params.set("station", station);
  if (lineNo) params.set("lineNo", lineNo);
  if (search) params.set("search", search);

  const res = await fetch(`${MMI_API_BASE}/yy8/visual-inspection?${params.toString()}`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to fetch Visual Inspection data (${res.status})`);
  }
  return data;
}

export async function fetchCncDailyProduction(date) {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  const qs = params.toString();
  const res = await fetch(`${MMI_API_BASE}/cnc-daily-production${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch CNC daily production (${res.status})`);
  }
  return res.json();
}

export async function fetchCncHourlyProduction(date) {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  const qs = params.toString();
  const res = await fetch(`${MMI_API_BASE}/cnc-hourly-production${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch CNC hourly production (${res.status})`);
  }
  return res.json();
}

export async function fetchMachineSettings(date) {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  const qs = params.toString();
  const res = await fetch(`${MMI_API_BASE}/machine-settings${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch machine settings (${res.status})`);
  }
  return res.json();
}

export async function saveMachineSettings(payload) {
  const res = await fetch(`${MMI_API_BASE}/machine-settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error || `Failed to save machine settings (${res.status})`);
  }
  return res.json();
}

export async function fetchCcProcessSummary(machineId, date, shiftId) {
  const params = new URLSearchParams({ machineId });
  if (date) params.set("date", date);
  if (shiftId) params.set("shiftId", shiftId);
  const res = await fetch(`${MMI_API_BASE}/cc-process-summary?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch C&C process summary (${res.status})`);
  }
  return res.json();
}
