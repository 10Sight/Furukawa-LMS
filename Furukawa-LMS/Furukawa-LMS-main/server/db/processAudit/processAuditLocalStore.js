import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROCESS_AUDIT_STORE_PATH = path.join(
  __dirname,
  "process_audit_runtime_store.json"
);

const createDefaultStore = () => ({
  nextIds: {
    documents: 1,
    revisions: 1,
    oldArchives: 1,
    checkSheets: 1,
    auditorPlanEntries: 1,
    ncSheets: 1,
    ncRows: 1,
  },
  documents: [],
  revisions: [],
  oldArchives: [],
  checkSheets: [],
  auditorPlanEntries: [],
  ncSheets: [],
  ncRows: [],
});

export function readProcessAuditStore() {
  try {
    if (fs.existsSync(PROCESS_AUDIT_STORE_PATH)) {
      const raw = fs.readFileSync(PROCESS_AUDIT_STORE_PATH, "utf-8").trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = createDefaultStore();
        return {
          nextIds: { ...def.nextIds, ...(parsed?.nextIds || {}) },
          documents: Array.isArray(parsed?.documents) ? parsed.documents : [],
          revisions: Array.isArray(parsed?.revisions) ? parsed.revisions : [],
          oldArchives: Array.isArray(parsed?.oldArchives) ? parsed.oldArchives : [],
          checkSheets: Array.isArray(parsed?.checkSheets) ? parsed.checkSheets : [],
          auditorPlanEntries: Array.isArray(parsed?.auditorPlanEntries)
            ? parsed.auditorPlanEntries
            : [],
          ncSheets: Array.isArray(parsed?.ncSheets) ? parsed.ncSheets : [],
          ncRows: Array.isArray(parsed?.ncRows) ? parsed.ncRows : [],
        };
      }
    }
  } catch (err) {
    console.warn("[processAuditLocalStore] Failed reading store:", err.message);
  }
  return createDefaultStore();
}

export function writeProcessAuditStore(store) {
  const dir = path.dirname(PROCESS_AUDIT_STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(
    PROCESS_AUDIT_STORE_PATH,
    JSON.stringify(store, null, 2),
    "utf-8"
  );
}

export function nextStoreId(store, key) {
  if (!store.nextIds) store.nextIds = {};
  const id = Number.isInteger(store.nextIds[key]) ? store.nextIds[key] : 1;
  store.nextIds[key] = id + 1;
  return id;
}

export function descDateCompare(aVal, bVal) {
  const ta = aVal ? new Date(aVal).getTime() : 0;
  const tb = bVal ? new Date(bVal).getTime() : 0;
  return tb - ta;
}
