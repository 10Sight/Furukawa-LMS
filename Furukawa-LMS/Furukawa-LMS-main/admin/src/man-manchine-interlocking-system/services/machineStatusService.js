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
