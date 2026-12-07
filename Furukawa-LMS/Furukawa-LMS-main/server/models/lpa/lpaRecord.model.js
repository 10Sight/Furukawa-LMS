import { executeQuery, isDbConnected, initLpaTables, readLpaStore, writeLpaStore } from "../../db/lpa/lpaDb.js";
import { getDefaultTemplate } from "../../db/lpa/lpaDefaultTemplates.js";
import { calculateSheetSummary, normalizeObservationSymbol } from "../../utils/lpa/lpaScoring.js";
import logger from "../../logger/winston.logger.js";
import crypto from "crypto";

function generateRecordId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `lpa_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatDbDate(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function truncateStr(value, maxLen) {
  const str = String(value ?? '');
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

export class LpaRecord {
  static async init() {
    await initLpaTables();
    await this.seedDefaultTemplates();
    await this.syncDiskStoreToSql();
    await this.syncSqlToDiskStore();
  }

  static async syncDiskStoreToSql() {
    try {
      const dbActive = await isDbConnected();
      if (!dbActive) return { synced: 0 };

      const store = readLpaStore();
      const diskRecords = Array.isArray(store?.records) ? store.records : [];
      if (diskRecords.length === 0) return { synced: 0 };

      const [existingRows] = await executeQuery("SELECT recordId FROM lpa_records");
      const existingIds = new Set((existingRows || []).map(r => String(r.recordId || '').trim()));

      let synced = 0;
      for (const rec of diskRecords) {
        const recId = truncateStr(rec?.id || rec?.recordId || '', 100).trim();
        if (!recId || existingIds.has(recId)) continue;

        const section = truncateStr((rec.section || 'assembly').toLowerCase(), 50);
        const unit = truncateStr(rec.unit || 'Bawal', 100);
        const level = truncateStr(rec.level || rec.targetLevel || 'L3', 50);
        const auditDate = formatDbDate(rec.auditDate || rec.date || rec.sheets?.[0]?.date || new Date());
        const shift = truncateStr((rec.shift || rec.sheets?.[0]?.shift || 'A').toUpperCase(), 20);
        const department = truncateStr(rec.department || rec.sheets?.[0]?.department || (section === 'assembly' ? 'Assembly' : 'C&C'), 255);
        const sectionName = String(rec.sectionName || rec.sheets?.[0]?.sectionName || '');
        const line = String(rec.line || rec.sheets?.[0]?.line || '');
        const status = truncateStr(rec.status || 'Draft', 50);
        const defaultName = truncateStr(rec.name || `${section === 'assembly' ? 'Assembly LPA Check Sheet' : 'C&C LPA Check Sheet'} · ${auditDate}`, 500);
        const totalMarks = Number(rec.totalMarks) || 0;
        const totalScore = Number(rec.totalScore) || 0;
        const percentage = truncateStr(rec.percentage || rec.scorePercentage || '0.00%', 50);
        const numScorePct = Math.min(999.99, Math.max(0, parseFloat(percentage) || 0));
        const version = Number(rec.version) || 1;
        const ownerId = truncateStr(rec.ownerId || rec.createdById || 'current', 100);
        const createdBy = truncateStr(rec.createdBy || 'System User', 255);
        const createdById = truncateStr(rec.createdById || ownerId, 100);
        const updatedBy = truncateStr(rec.updatedBy || createdBy, 255);
        const updatedById = truncateStr(rec.updatedById || createdById, 100);

        try {
          const [insertResult] = await executeQuery(`
            INSERT INTO lpa_records (
              recordId, section, name, unit, level, auditDate, shift, department, sectionName, line,
              status, totalMarks, totalScore, percentage, scorePercentage, version, ownerId,
              createdBy, createdById, updatedBy, updatedById, fullWorkbookJson, createdAt, updatedAt
            )
            OUTPUT INSERTED.id
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE(), GETDATE())
          `, [
            recId, section, defaultName, unit, level, auditDate, shift, department, sectionName, line,
            status, totalMarks, totalScore, percentage, numScorePct, version, ownerId,
            createdBy, createdById, updatedBy, updatedById, JSON.stringify(rec)
          ]);
          const dbId = insertResult?.[0]?.id;
          if (dbId) {
            const auditors = Array.isArray(rec.auditors) && rec.auditors.length > 0
              ? rec.auditors.filter(Boolean)
              : [createdBy];
            for (let i = 0; i < auditors.length; i++) {
              await executeQuery(
                "INSERT INTO lpa_record_auditors (recordId, auditorIndex, auditorName) VALUES (?, ?, ?)",
                [dbId, i, truncateStr(auditors[i], 255)]
              );
            }
            existingIds.add(recId);
            synced += 1;
          }
        } catch (insertErr) {
          logger.warn(`Failed syncing disk LPA record ${recId} to SQL:`, insertErr.message);
        }
      }

      if (synced > 0) {
        logger.info(`✅ Synced ${synced} LPA record(s) from disk store to SQL Server.`);
      }
      return { synced };
    } catch (err) {
      logger.warn("LpaRecord disk-to-SQL sync note:", err.message);
      return { synced: 0 };
    }
  }

  static async syncSqlToDiskStore() {
    try {
      const dbActive = await isDbConnected();
      if (!dbActive) return { synced: 0 };

      const [rows] = await executeQuery(
        "SELECT * FROM lpa_records ORDER BY auditDate DESC, createdAt DESC"
      );
      if (!rows || rows.length === 0) return { synced: 0 };

      const recordIds = rows.map(r => r.id);
      let auditorsMap = {};
      if (recordIds.length > 0) {
        const [auditorRows] = await executeQuery(
          `SELECT * FROM lpa_record_auditors WHERE recordId IN (${recordIds.map(() => '?').join(',')}) ORDER BY auditorIndex ASC`,
          recordIds
        );
        for (const a of (auditorRows || [])) {
          if (!auditorsMap[a.recordId]) auditorsMap[a.recordId] = [];
          auditorsMap[a.recordId].push(a.auditorName);
        }
      }

      const store = readLpaStore();
      const existingRecords = Array.isArray(store.records) ? store.records : [];
      const recordMap = new Map();
      for (const rec of existingRecords) {
        const key = String(rec?.id || rec?.recordId || '').trim();
        if (key) recordMap.set(key, rec);
      }

      let synced = 0;
      for (const r of rows) {
        const recId = String(r.recordId || r.id || '').trim();
        if (!recId) continue;

        let parsedWorkbook = null;
        if (r.fullWorkbookJson) {
          try { parsedWorkbook = JSON.parse(r.fullWorkbookJson); } catch { }
        }
        const resolvedDate = formatDbDate(
          parsedWorkbook?.sheets?.[0]?.auditDate ||
          parsedWorkbook?.sheets?.[0]?.date ||
          parsedWorkbook?.auditDate ||
          r.auditDate
        );
        const auditors = auditorsMap[r.id] || parsedWorkbook?.sheets?.[0]?.auditors || [r.createdBy || ''];

        const sqlRecord = {
          id: recId,
          dbId: r.id,
          section: r.section,
          name: r.name,
          unit: r.unit,
          level: r.level,
          levels: parsedWorkbook?.levels || (r.level ? [r.level] : ['L3']),
          shifts: parsedWorkbook?.shifts || (r.shift ? [r.shift] : ['A']),
          auditDate: resolvedDate,
          date: resolvedDate,
          shift: r.shift,
          department: r.department,
          sectionName: r.sectionName,
          line: r.line,
          status: r.status,
          totalMarks: r.totalMarks,
          totalScore: r.totalScore,
          percentage: r.percentage,
          scorePercentage: r.percentage,
          version: r.version,
          ownerId: r.ownerId,
          createdBy: r.createdBy,
          createdById: r.createdById,
          updatedBy: r.updatedBy,
          updatedById: r.updatedById,
          auditors,
          auditor: auditors.join(', '),
          sheets: parsedWorkbook?.sheets || [],
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
          updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : r.updatedAt
        };

        if (!recordMap.has(recId)) {
          synced += 1;
        }
        recordMap.set(recId, sqlRecord);
      }

      store.records = Array.from(recordMap.values()).sort(
        (a, b) =>
          String(b.auditDate || b.date || '').localeCompare(String(a.auditDate || a.date || '')) ||
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      writeLpaStore(store);

      if (synced > 0) {
        logger.info(`✅ Synced ${synced} LPA record(s) from SQL Server to lpa_persistence_store.json.`);
      }
      return { synced };
    } catch (err) {
      logger.warn("LpaRecord SQL-to-disk sync note:", err.message);
      return { synced: 0 };
    }
  }

  static async seedDefaultTemplates() {
    try {
      const store = readLpaStore();
      const sections = ["assembly", "cc"];
      let changed = false;
      for (const sec of sections) {
        const existing = store.templates.find(t => t.section === sec);
        if (!existing) {
          const tpl = getDefaultTemplate(sec);
          store.templates.push({
            id: store.templates.length + 1,
            ...tpl,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
          changed = true;
        }
      }
      if (changed) {
        writeLpaStore(store);
      }

      const dbActive = await isDbConnected();
      if (dbActive) {
        for (const sec of sections) {
          const [rows] = await executeQuery("SELECT id FROM lpa_templates WHERE section = ?", [sec]);
          if (!rows || rows.length === 0) {
            const tpl = getDefaultTemplate(sec);
            await executeQuery(`
              INSERT INTO lpa_templates (section, name, docNo, revNo, issueDate, columnCount, configJson, isActive)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1)
            `, [
              tpl.section,
              tpl.name,
              tpl.docNo || null,
              tpl.revNo || null,
              tpl.issueDate || null,
              tpl.sheets?.[0]?.columnCount || 7,
              JSON.stringify(tpl)
            ]);
          }
        }
      }
    } catch (err) {
      logger.warn("LpaRecord template seed note:", err.message);
    }
  }

  static async getTemplates() {
    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        const [rows] = await executeQuery("SELECT * FROM lpa_templates WHERE isActive = 1");
        if (rows && rows.length > 0) {
          return rows.map(r => ({
            ...r,
            config: r.configJson ? JSON.parse(r.configJson) : null
          }));
        }
      } catch (err) {
        logger.warn("Querying lpa_templates failed, using disk store:", err.message);
      }
    }
    const store = readLpaStore();
    return store.templates || [];
  }

  static async getTemplateBySection(section) {
    const sec = String(section || "assembly").toLowerCase();
    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        const [rows] = await executeQuery("SELECT * FROM lpa_templates WHERE section = ? AND isActive = 1", [sec]);
        if (rows && rows.length > 0) {
          const t = rows[0];
          return t.configJson ? JSON.parse(t.configJson) : t;
        }
      } catch (err) {
        logger.warn("Querying lpa_template by section failed:", err.message);
      }
    }
    const store = readLpaStore();
    const match = (store.templates || []).find(t => t.section === sec);
    return match || getDefaultTemplate(sec);
  }

  static async getRecords(filters = {}, pagination = {}, user = null) {
    const {
      section,
      unit,
      level,
      auditDate,
      shift,
      department,
      sectionName,
      line,
      status,
      search
    } = filters;

    const page = Math.max(1, parseInt(pagination.page) || 1);
    const limit = Math.min(1000, Math.max(1, parseInt(pagination.limit) || 50));
    const offset = (page - 1) * limit;

    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        let whereClauses = ["(isDeleted = 0 OR isDeleted IS NULL)"];
        let params = [];

        if (section) {
          whereClauses.push("section = ?");
          params.push(section.toLowerCase());
        }
        if (unit) {
          whereClauses.push("unit = ?");
          params.push(unit);
        }
        if (level) {
          whereClauses.push("level = ?");
          params.push(level);
        }
        if (auditDate) {
          whereClauses.push("auditDate = ?");
          params.push(auditDate);
        }
        if (shift) {
          whereClauses.push("shift = ?");
          params.push(shift);
        }
        if (department) {
          whereClauses.push("department = ?");
          params.push(department);
        }
        if (status) {
          whereClauses.push("status = ?");
          params.push(status);
        }
        if (search) {
          whereClauses.push("(name LIKE ? OR department LIKE ? OR line LIKE ?)");
          const s = `%${search}%`;
          params.push(s, s, s);
        }

        const whereSql = whereClauses.join(" AND ");
        const countQuery = `SELECT COUNT(*) as total FROM lpa_records WHERE ${whereSql}`;
        const selectQuery = `
          SELECT * FROM lpa_records 
          WHERE ${whereSql}
          ORDER BY auditDate DESC, createdAt DESC
          OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY
        `;
        const [[countRows], [rows]] = await Promise.all([
          executeQuery(countQuery, params),
          executeQuery(selectQuery, params)
        ]);
        const total = countRows?.[0]?.total || 0;

        // Fetch auditors for these records
        const recordIds = rows.map(r => r.id);
        let auditorsMap = {};
        if (recordIds.length > 0) {
          const [auditorRows] = await executeQuery(
            `SELECT * FROM lpa_record_auditors WHERE recordId IN (${recordIds.map(() => '?').join(',')}) ORDER BY auditorIndex ASC`,
            recordIds
          );
          for (const a of auditorRows) {
            if (!auditorsMap[a.recordId]) auditorsMap[a.recordId] = [];
            auditorsMap[a.recordId].push(a.auditorName);
          }
        }

        const formatted = rows.map(r => {
          let parsedWorkbook = null;
          if (r.fullWorkbookJson) {
            try { parsedWorkbook = JSON.parse(r.fullWorkbookJson); } catch { }
          }
          const auditors = auditorsMap[r.id] || (parsedWorkbook?.sheets?.[0]?.auditors) || [r.createdBy || ''];
          const resolvedDate = formatDbDate(parsedWorkbook?.sheets?.[0]?.auditDate || parsedWorkbook?.sheets?.[0]?.date || parsedWorkbook?.auditDate || r.auditDate);
          return {
            id: r.recordId || String(r.id),
            dbId: r.id,
            section: r.section,
            name: r.name,
            unit: r.unit,
            level: r.level,
            levels: parsedWorkbook?.levels || (r.level ? [r.level] : ['L3']),
            shifts: parsedWorkbook?.shifts || (r.shift ? [r.shift] : ['A']),
            auditDate: resolvedDate,
            date: resolvedDate,
            shift: r.shift,
            department: r.department,
            sectionName: r.sectionName,
            line: r.line,
            status: r.status,
            totalMarks: r.totalMarks,
            totalScore: r.totalScore,
            percentage: r.percentage,
            scorePercentage: r.percentage,
            version: r.version,
            ownerId: r.ownerId,
            createdBy: r.createdBy,
            updatedBy: r.updatedBy,
            auditors,
            auditor: auditors.join(', '),
            sheets: parsedWorkbook?.sheets || [],
            createdAt: r.createdAt,
            updatedAt: r.updatedAt
          };
        });

        return {
          records: formatted,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        };
      } catch (err) {
        logger.warn("Querying lpa_records from DB failed, falling back to disk store:", err.message);
      }
    }

    // Disk fallback
    const store = readLpaStore();
    let items = (store.records || []).filter(r => {
      if (r.isDeleted) return false;
      if (section && r.section !== section.toLowerCase()) return false;
      if (unit && r.unit !== unit) return false;
      if (level && r.level !== level) return false;
      if (auditDate && (r.auditDate || r.date) !== auditDate) return false;
      if (shift && r.shift !== shift) return false;
      if (department && r.department !== department) return false;
      if (status && r.status !== status) return false;
      if (search) {
        const q = search.toLowerCase();
        const matches = (r.name || '').toLowerCase().includes(q) ||
          (r.department || '').toLowerCase().includes(q) ||
          (r.line || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    // Sort by auditDate desc, createdAt desc
    items.sort((a, b) => (b.auditDate || b.date || '').localeCompare(a.auditDate || a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const total = items.length;
    const paginated = items.slice(offset, offset + limit);

    return {
      records: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    };
  }

  static async getRecordById(idOrRecordId, user = null, { authoritative = false } = {}) {
    const idStr = String(idOrRecordId);
    const dbActive = await isDbConnected();

    if (dbActive) {
      try {
        const [rows] = await executeQuery(
          "SELECT * FROM lpa_records WHERE (recordId = ? OR id = ?) AND (isDeleted = 0 OR isDeleted IS NULL)",
          [idStr, isNaN(Number(idStr)) ? -1 : Number(idStr)]
        );
        if (rows && rows.length > 0) {
          const r = rows[0];
          const [auditors] = await executeQuery(
            "SELECT * FROM lpa_record_auditors WHERE recordId = ? ORDER BY auditorIndex ASC",
            [r.id]
          );
          const [observations] = await executeQuery(
            "SELECT * FROM lpa_record_observations WHERE recordId = ? ORDER BY sheetIndex ASC, rowIndex ASC",
            [r.id]
          );
          const [revisions] = await executeQuery(
            "SELECT * FROM lpa_record_revisions WHERE recordId = ? ORDER BY version DESC",
            [r.id]
          );

          let parsedWorkbook = null;
          if (r.fullWorkbookJson) {
            try { parsedWorkbook = JSON.parse(r.fullWorkbookJson); } catch { }
          }

          const auditorNames = auditors.map(a => a.auditorName);

          const resolvedDate = formatDbDate(parsedWorkbook?.sheets?.[0]?.auditDate || parsedWorkbook?.sheets?.[0]?.date || parsedWorkbook?.auditDate || r.auditDate);
          return {
            id: r.recordId,
            dbId: r.id,
            section: r.section,
            name: r.name,
            unit: r.unit,
            level: r.level,
            levels: parsedWorkbook?.levels || (r.level ? [r.level] : ['L3']),
            shifts: parsedWorkbook?.shifts || (r.shift ? [r.shift] : ['A']),
            auditDate: resolvedDate,
            date: resolvedDate,
            shift: r.shift,
            department: r.department,
            sectionName: r.sectionName,
            line: r.line,
            status: r.status,
            totalMarks: r.totalMarks,
            totalScore: r.totalScore,
            percentage: r.percentage,
            scorePercentage: r.percentage,
            version: r.version,
            ownerId: r.ownerId,
            createdBy: r.createdBy,
            updatedBy: r.updatedBy,
            auditors: auditorNames.length > 0 ? auditorNames : (parsedWorkbook?.sheets?.[0]?.auditors || []),
            auditor: auditorNames.join(', '),
            sheets: parsedWorkbook?.sheets || [],
            observations: observations || [],
            revisions: revisions || [],
            createdAt: r.createdAt,
            updatedAt: r.updatedAt
          };
        }
      } catch (err) {
        logger.warn("Querying lpa_record by ID failed, falling back to disk store:", err.message);
        if (err.message && err.message.includes("lpa_records")) {
          initLpaTables().catch(() => { });
        }
      }
    }

    const store = readLpaStore();
    const found = (store.records || []).find(r => !r.isDeleted && (String(r.id) === idStr || String(r.recordId) === idStr));
    return found || null;
  }

  /**
   * Retrieves authoritative same-day records and worksheets across levels and shifts
   * for Level 1 and Level 2 same-day data synchronization and read-only display.
   */
  static async getSameDaySourceData(filters = {}, user = null) {
    const { section, unit, auditDate, department, line } = filters;
    const targetDate = auditDate || filters.date || new Date().toISOString().slice(0, 10);
    const targetSection = String(section || 'assembly').toLowerCase();
    const targetUnit = unit || 'Bawal';

    // Retrieve all records for this date, section, and unit
    const result = await this.getRecords({
      section: targetSection,
      unit: targetUnit,
      auditDate: targetDate,
      limit: 100
    }, { page: 1, limit: 100 }, user);

    const allRecords = result.records || [];

    // Filter matching department / line if specified, but fall back gracefully
    let candidates = allRecords;
    if (department) {
      const deptFiltered = candidates.filter(r => !r.department || r.department.toLowerCase() === department.toLowerCase());
      if (deptFiltered.length > 0) candidates = deptFiltered;
    }
    if (line) {
      const lineFiltered = candidates.filter(r => !r.line || r.line === line);
      if (lineFiltered.length > 0) candidates = lineFiltered;
    }

    // Sort by updatedAt DESC, createdAt DESC
    candidates.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

    // Locate shift-wise Level 3 records
    const l3Records = candidates.filter(r => {
      const lvl = r.targetLevel || r.level;
      return lvl === 'L3' || (!lvl && (!r.levels || r.levels.includes('L3')));
    });

    const l3ShiftA = l3Records.find(r => (r.shift || r.sheets?.[0]?.shift || 'A').toUpperCase() === 'A') || null;
    const l3ShiftB = l3Records.find(r => (r.shift || r.sheets?.[0]?.shift || '').toUpperCase() === 'B') || null;
    const l3ShiftC = l3Records.find(r => (r.shift || r.sheets?.[0]?.shift || '').toUpperCase() === 'C') || null;

    // Locate Level 2 record
    const l2Record = candidates.find(r => {
      const lvl = r.targetLevel || r.level;
      return lvl === 'L2' || (r.levels && r.levels.includes('L2') && !r.levels.includes('L1'));
    }) || null;

    // Locate Level 1 record
    const l1Record = candidates.find(r => {
      const lvl = r.targetLevel || r.level;
      return lvl === 'L1' || (r.levels && r.levels.includes('L1'));
    }) || null;

    return {
      date: targetDate,
      section: targetSection,
      unit: targetUnit,
      department: department || '',
      line: line || '',
      records: {
        l3ShiftA,
        l3ShiftB,
        l3ShiftC,
        l2: l2Record,
        l1: l1Record
      },
      sourceSheets: {
        L3_A: l3ShiftA?.sheets?.[0] || null,
        L3_B: l3ShiftB?.sheets?.[0] || null,
        L3_C: l3ShiftC?.sheets?.[0] || null,
        L2: l2Record?.sheets?.[0] || null
      },
      availableShifts: {
        A: Boolean(l3ShiftA),
        B: Boolean(l3ShiftB),
        C: Boolean(l3ShiftC)
      },
      hasL2: Boolean(l2Record),
      hasL1: Boolean(l1Record)
    };
  }

  static async createRecord(payload, user = null) {
    const section = (payload.section || "assembly").toLowerCase();
    const unit = payload.unit || "Bawal";
    const level = payload.level || "L1";
    const auditDate = payload.auditDate || payload.date || new Date().toISOString().slice(0, 10);
    const shift = (payload.shift || payload.sheets?.[0]?.shift || "A").toUpperCase();
    const department = payload.department || payload.sheets?.[0]?.department || (section === "assembly" ? "Assembly" : "C&C");
    const sectionName = payload.sectionName || payload.sheets?.[0]?.sectionName || "";
    const line = payload.line || payload.sheets?.[0]?.line || "";
    const status = payload.status || "Draft";

    const userName = user?.fullName || user?.userName || payload.createdBy || "System User";
    const userId = user?.id ? String(user.id) : (payload.ownerId || payload.createdById || "current");
    const recordId = payload.id && !payload.id.startsWith("lpa_temp_") ? payload.id : generateRecordId();

    // Extract auditors
    let auditors = Array.isArray(payload.auditors)
      ? payload.auditors.filter(Boolean)
      : (payload.auditor ? [payload.auditor] : (payload.sheets?.[0]?.auditors || [userName]));
    if (auditors.length === 0) auditors = [userName];

    // Compute Authoritative Scores for sheets
    const sheetsInput = Array.isArray(payload.sheets) && payload.sheets.length > 0
      ? payload.sheets
      : (section === "assembly" ? getDefaultTemplate("assembly").sheets : getDefaultTemplate("cc").sheets);

    // Enforce backend protection: Level 1 and Level 2 records cannot tamper with or overwrite fetched columns
    const effectiveLevel = payload.targetLevel || level;
    if (effectiveLevel === 'L1' || effectiveLevel === 'L2') {
      try {
        const sameDaySources = await this.getSameDaySourceData({ section, unit, auditDate, department, line }, user);
        sheetsInput.forEach((sheet) => {
          if (!Array.isArray(sheet.rows)) return;
          const isCc = section === 'cc';
          const startRow = isCc ? 4 : 3;
          const endRow = isCc ? 34 : 36;
          const headerRow = sheet.rows[isCc ? 2 : 1] || [];
          const auditCols = [];
          const startCol = isCc ? 7 : 5;
          for (let c = startCol; c < (sheet.columnCount || headerRow.length); c += 2) {
            const hText = String(headerRow[c]?.value ?? headerRow[c]?.formatted ?? '').toUpperCase();
            if (hText.includes('SHIFT A') || hText.includes('L3_A')) auditCols.push({ id: 'L3_A', level: 'L3', shift: 'A', obsCol: c, scoreCol: c + 1 });
            else if (hText.includes('SHIFT B') || hText.includes('L3_B')) auditCols.push({ id: 'L3_B', level: 'L3', shift: 'B', obsCol: c, scoreCol: c + 1 });
            else if (hText.includes('LEVEL 2') || hText.includes('L2') || hText.includes('WEEKLY')) auditCols.push({ id: 'L2', level: 'L2', obsCol: c, scoreCol: c + 1 });
            else if (hText.includes('LEVEL 1') || hText.includes('L1') || hText.includes('MONTHLY')) auditCols.push({ id: 'L1', level: 'L1', obsCol: c, scoreCol: c + 1 });
          }

          sheet.rows.forEach((row, rIdx) => {
            if (rIdx < startRow || rIdx > endRow || !Array.isArray(row)) return;
            auditCols.forEach(col => {
              const isReadOnlyCol = (effectiveLevel === 'L1' && (col.level === 'L3' || col.level === 'L2')) ||
                (effectiveLevel === 'L2' && col.level === 'L3');
              if (!isReadOnlyCol) return;

              let srcSheet = null;
              if (col.id === 'L3_A') srcSheet = sameDaySources.sourceSheets?.L3_A;
              else if (col.id === 'L3_B') srcSheet = sameDaySources.sourceSheets?.L3_B;
              else if (col.id === 'L2') srcSheet = sameDaySources.sourceSheets?.L2;

              if (srcSheet && Array.isArray(srcSheet.rows?.[rIdx])) {
                const srcObsCol = isCc ? 7 : 5;
                const srcScoreCol = isCc ? 8 : 6;
                const srcObs = srcSheet.rows[rIdx][srcObsCol];
                const srcScore = srcSheet.rows[rIdx][srcScoreCol];
                row[col.obsCol] = srcObs ? { ...srcObs } : { value: '', formatted: '', type: 'z' };
                row[col.scoreCol] = srcScore ? { ...srcScore } : { value: '', formatted: '', type: 'z' };
              }
            });
          });
        });
      } catch (syncErr) {
        logger.warn("Backend same-day source sync note in createRecord:", syncErr.message);
      }
    }

    let authoritativeSheets = [];
    let grandTotalMarks = 0;
    let grandTotalScore = 0;
    let overallPercentage = "0.00%";
    let extractedObservations = [];

    sheetsInput.forEach((sheet, sheetIdx) => {
      const summary = calculateSheetSummary(sheet, section);
      authoritativeSheets.push({
        ...sheet,
        rows: summary.rows,
        totalMarks: summary.totalMarks,
        totalScore: summary.totalScore,
        scorePercentage: summary.percentage,
        date: auditDate,
        shift,
        department,
        sectionName,
        line,
        auditors
      });

      grandTotalMarks += summary.totalMarks;
      grandTotalScore += summary.totalScore;
      if (sheetIdx === 0) {
        overallPercentage = summary.percentage;
      }

      // Extract observation items for relational table
      const rows = summary.rows;
      const isCc = section === "cc";
      const startRow = isCc ? 4 : 3;
      const maxEndRow = isCc ? 35 : 37;
      const marksCol = isCc ? 5 : 4;
      const obsCol = isCc ? 7 : 5;
      const scoreCol = isCc ? 8 : 6;

      rows.forEach((row, rIdx) => {
        if (!Array.isArray(row) || rIdx < startRow || rIdx >= maxEndRow) return;
        const slNo = row[0]?.formatted ?? row[0]?.value ?? String(rIdx);
        const focus = row[1]?.formatted ?? row[1]?.value ?? "";
        const checkPoint = row[2]?.formatted ?? row[2]?.value ?? "";
        const area = (isCc ? row[3]?.formatted ?? row[3]?.value : row[3]?.formatted ?? row[3]?.value) ?? "";
        const marks = Number(row[marksCol]?.value ?? row[marksCol]?.formatted ?? 0);
        const obs = normalizeObservationSymbol(row[obsCol]?.value ?? row[obsCol]?.formatted ?? "");
        const score = row[scoreCol]?.value ?? row[scoreCol]?.formatted ?? "";
        const isApplicable = obs !== "NA";

        if (checkPoint || obs) {
          extractedObservations.push({
            sheetIndex: sheetIdx,
            rowIndex: rIdx,
            slNo: String(slNo),
            focus: String(focus),
            checkPoint: String(checkPoint),
            area: String(area),
            marks: Number.isFinite(marks) ? marks : 0,
            observation: obs,
            score: String(score),
            calculatedScore: isApplicable && Number.isFinite(Number(score)) ? Number(score) : null,
            isApplicable: isApplicable ? 1 : 0
          });
        }
      });
    });

    if (grandTotalMarks > 0) {
      overallPercentage = `${((grandTotalScore / grandTotalMarks) * 100).toFixed(2)}%`;
    }

    const defaultName = payload.name || `${section === 'assembly' ? 'Assembly LPA Check Sheet' : 'C&C LPA Check Sheet'} · ${auditDate}`;
    const timestamp = new Date().toISOString();

    const fullWorkbook = {
      id: recordId,
      section,
      name: defaultName,
      unit,
      level,
      levels: Array.isArray(payload.levels) ? payload.levels : [level],
      auditDate,
      date: auditDate,
      shift,
      department,
      sectionName,
      line,
      status,
      totalMarks: grandTotalMarks,
      totalScore: grandTotalScore,
      percentage: overallPercentage,
      scorePercentage: overallPercentage,
      version: 1,
      ownerId: userId,
      createdBy: userName,
      createdById: userId,
      updatedBy: userName,
      updatedById: userId,
      auditors,
      auditor: auditors.join(', '),
      sheets: authoritativeSheets,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    // Save to MSSQL if connected
    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        const insertRecordQuery = `
          INSERT INTO lpa_records (
            recordId, section, name, unit, level, auditDate, shift, department, sectionName, line,
            status, totalMarks, totalScore, percentage, scorePercentage, version, ownerId,
            createdBy, createdById, updatedBy, updatedById, fullWorkbookJson, createdAt, updatedAt
          )
          OUTPUT INSERTED.id
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, GETDATE(), GETDATE())
        `;
        const numScorePct = Math.min(999.99, Math.max(0, parseFloat(overallPercentage) || 0));
        const [insertResult] = await executeQuery(insertRecordQuery, [
          truncateStr(recordId, 100), truncateStr(section, 50), truncateStr(defaultName, 500),
          truncateStr(unit, 100), truncateStr(level, 50), formatDbDate(auditDate),
          truncateStr(shift, 20), truncateStr(department, 255), String(sectionName || ''), String(line || ''),
          truncateStr(status, 50), grandTotalMarks, grandTotalScore, truncateStr(overallPercentage, 50),
          numScorePct, truncateStr(userId, 100),
          truncateStr(userName, 255), truncateStr(userId, 100), truncateStr(userName, 255),
          truncateStr(userId, 100), JSON.stringify(fullWorkbook)
        ]);
        const dbId = insertResult?.[0]?.id;

        if (dbId) {
          fullWorkbook.dbId = dbId;

          // Save auditors
          for (let i = 0; i < auditors.length; i++) {
            await executeQuery(`
              INSERT INTO lpa_record_auditors (recordId, auditorIndex, auditorName)
              VALUES (?, ?, ?)
            `, [dbId, i, truncateStr(auditors[i], 255)]);
          }

          // Save observations
          for (const item of extractedObservations) {
            await executeQuery(`
              INSERT INTO lpa_record_observations (
                recordId, sheetIndex, rowIndex, slNo, focus, checkPoint, area, marks,
                observation, score, calculatedScore, isApplicable
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
              dbId, item.sheetIndex, item.rowIndex, truncateStr(item.slNo, 50), truncateStr(item.focus, 255),
              item.checkPoint, truncateStr(item.area, 255), item.marks, truncateStr(item.observation, 50),
              truncateStr(item.score, 50), item.calculatedScore, item.isApplicable
            ]);
          }

          // Log revision
          await executeQuery(`
            INSERT INTO lpa_record_revisions (recordId, version, changeType, changedBy, changedById, summary, snapshotJson)
            VALUES (?, 1, 'CREATE', ?, ?, 'Record created', ?)
          `, [dbId, truncateStr(userName, 255), truncateStr(userId, 100), JSON.stringify(fullWorkbook)]);
        }
      } catch (err) {
        logger.error("Failed saving lpa_record to DB, saving to persistent store:", err.message);
      }
    }

    // Always mirror to persistent disk store
    const store = readLpaStore();
    store.records = [fullWorkbook, ...(store.records || []).filter(r => r.id !== recordId)];
    writeLpaStore(store);

    return fullWorkbook;
  }

  static async updateRecord(idOrRecordId, payload, user = null) {
    const existing = await this.getRecordById(idOrRecordId, user);
    if (!existing) {
      throw new Error(`LPA Record '${idOrRecordId}' not found.`);
    }

    const section = (payload.section || existing.section || "assembly").toLowerCase();
    const unit = payload.unit || existing.unit || "Bawal";
    const level = payload.level || existing.level || "L1";
    const auditDate = payload.auditDate || payload.date || existing.auditDate || existing.date || new Date().toISOString().slice(0, 10);
    const shift = (payload.shift || existing.shift || "A").toUpperCase();
    const department = payload.department || existing.department || (section === "assembly" ? "Assembly" : "C&C");
    const sectionName = payload.sectionName !== undefined ? payload.sectionName : existing.sectionName;
    const line = payload.line !== undefined ? payload.line : existing.line;
    const status = payload.status || existing.status || "Draft";

    const userName = user?.fullName || user?.userName || payload.updatedBy || existing.updatedBy || "System User";
    const userId = user?.id ? String(user.id) : (payload.updatedById || existing.updatedById || "current");
    const nextVersion = (existing.version || 1) + 1;

    let auditors = Array.isArray(payload.auditors) && payload.auditors.length > 0
      ? payload.auditors.filter(Boolean)
      : (payload.auditor ? [payload.auditor] : (existing.auditors || [userName]));
    if (auditors.length === 0) auditors = [userName];

    const sheetsInput = Array.isArray(payload.sheets) && payload.sheets.length > 0
      ? payload.sheets
      : existing.sheets;

    // Enforce backend protection: Level 1 and Level 2 records cannot tamper with or overwrite fetched columns
    const effectiveLevel = payload.targetLevel || level || existing.targetLevel || existing.level;
    if (effectiveLevel === 'L1' || effectiveLevel === 'L2') {
      try {
        const sameDaySources = await this.getSameDaySourceData({ section, unit, auditDate, department, line }, user);
        sheetsInput.forEach((sheet) => {
          if (!Array.isArray(sheet.rows)) return;
          const isCc = section === 'cc';
          const startRow = isCc ? 4 : 3;
          const endRow = isCc ? 34 : 36;
          const headerRow = sheet.rows[isCc ? 2 : 1] || [];
          const auditCols = [];
          const startCol = isCc ? 7 : 5;
          for (let c = startCol; c < (sheet.columnCount || headerRow.length); c += 2) {
            const hText = String(headerRow[c]?.value ?? headerRow[c]?.formatted ?? '').toUpperCase();
            if (hText.includes('SHIFT A') || hText.includes('L3_A')) auditCols.push({ id: 'L3_A', level: 'L3', shift: 'A', obsCol: c, scoreCol: c + 1 });
            else if (hText.includes('SHIFT B') || hText.includes('L3_B')) auditCols.push({ id: 'L3_B', level: 'L3', shift: 'B', obsCol: c, scoreCol: c + 1 });
            else if (hText.includes('LEVEL 2') || hText.includes('L2') || hText.includes('WEEKLY')) auditCols.push({ id: 'L2', level: 'L2', obsCol: c, scoreCol: c + 1 });
            else if (hText.includes('LEVEL 1') || hText.includes('L1') || hText.includes('MONTHLY')) auditCols.push({ id: 'L1', level: 'L1', obsCol: c, scoreCol: c + 1 });
          }

          sheet.rows.forEach((row, rIdx) => {
            if (rIdx < startRow || rIdx > endRow || !Array.isArray(row)) return;
            auditCols.forEach(col => {
              const isReadOnlyCol = (effectiveLevel === 'L1' && (col.level === 'L3' || col.level === 'L2')) ||
                (effectiveLevel === 'L2' && col.level === 'L3');
              if (!isReadOnlyCol) return;

              let srcSheet = null;
              if (col.id === 'L3_A') srcSheet = sameDaySources.sourceSheets?.L3_A;
              else if (col.id === 'L3_B') srcSheet = sameDaySources.sourceSheets?.L3_B;
              else if (col.id === 'L2') srcSheet = sameDaySources.sourceSheets?.L2;

              if (srcSheet && Array.isArray(srcSheet.rows?.[rIdx])) {
                const srcObsCol = isCc ? 7 : 5;
                const srcScoreCol = isCc ? 8 : 6;
                const srcObs = srcSheet.rows[rIdx][srcObsCol];
                const srcScore = srcSheet.rows[rIdx][srcScoreCol];
                row[col.obsCol] = srcObs ? { ...srcObs } : { value: '', formatted: '', type: 'z' };
                row[col.scoreCol] = srcScore ? { ...srcScore } : { value: '', formatted: '', type: 'z' };
              }
            });
          });
        });
      } catch (syncErr) {
        logger.warn("Backend same-day source sync note in updateRecord:", syncErr.message);
      }
    }

    let authoritativeSheets = [];
    let grandTotalMarks = 0;
    let grandTotalScore = 0;
    let overallPercentage = "0.00%";
    let extractedObservations = [];

    sheetsInput.forEach((sheet, sheetIdx) => {
      const summary = calculateSheetSummary(sheet, section);
      authoritativeSheets.push({
        ...sheet,
        rows: summary.rows,
        totalMarks: summary.totalMarks,
        totalScore: summary.totalScore,
        scorePercentage: summary.percentage,
        date: auditDate,
        shift,
        department,
        sectionName,
        line,
        auditors
      });

      grandTotalMarks += summary.totalMarks;
      grandTotalScore += summary.totalScore;
      if (sheetIdx === 0) {
        overallPercentage = summary.percentage;
      }

      const rows = summary.rows;
      const isCc = section === "cc";
      const startRow = isCc ? 4 : 3;
      const maxEndRow = isCc ? 35 : 37;
      const marksCol = isCc ? 5 : 4;
      const obsCol = isCc ? 7 : 5;
      const scoreCol = isCc ? 8 : 6;

      rows.forEach((row, rIdx) => {
        if (!Array.isArray(row) || rIdx < startRow || rIdx >= maxEndRow) return;
        const slNo = row[0]?.formatted ?? row[0]?.value ?? String(rIdx);
        const focus = row[1]?.formatted ?? row[1]?.value ?? "";
        const checkPoint = row[2]?.formatted ?? row[2]?.value ?? "";
        const area = row[3]?.formatted ?? row[3]?.value ?? "";
        const marks = Number(row[marksCol]?.value ?? row[marksCol]?.formatted ?? 0);
        const obs = normalizeObservationSymbol(row[obsCol]?.value ?? row[obsCol]?.formatted ?? "");
        const score = row[scoreCol]?.value ?? row[scoreCol]?.formatted ?? "";
        const isApplicable = obs !== "NA";

        if (checkPoint || obs) {
          extractedObservations.push({
            sheetIndex: sheetIdx,
            rowIndex: rIdx,
            slNo: String(slNo),
            focus: String(focus),
            checkPoint: String(checkPoint),
            area: String(area),
            marks: Number.isFinite(marks) ? marks : 0,
            observation: obs,
            score: String(score),
            calculatedScore: isApplicable && Number.isFinite(Number(score)) ? Number(score) : null,
            isApplicable: isApplicable ? 1 : 0
          });
        }
      });
    });

    if (grandTotalMarks > 0) {
      overallPercentage = `${((grandTotalScore / grandTotalMarks) * 100).toFixed(2)}%`;
    }

    const defaultName = payload.name || existing.name;
    const timestamp = new Date().toISOString();

    const updatedWorkbook = {
      ...existing,
      id: existing.id || idOrRecordId,
      section,
      name: defaultName,
      unit,
      level,
      levels: Array.isArray(payload.levels) ? payload.levels : (existing.levels || [level]),
      shifts: Array.isArray(payload.shifts) && payload.shifts.length > 0 ? payload.shifts : (existing.shifts || (existing.shift ? [existing.shift] : [shift])),
      auditDate,
      date: auditDate,
      shift,
      department,
      sectionName,
      line,
      status,
      totalMarks: grandTotalMarks,
      totalScore: grandTotalScore,
      percentage: overallPercentage,
      scorePercentage: overallPercentage,
      version: nextVersion,
      updatedBy: userName,
      updatedById: userId,
      auditors,
      auditor: auditors.join(', '),
      sheets: authoritativeSheets,
      updatedAt: timestamp
    };

    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        let targetDbId = existing.dbId;
        if (!targetDbId) {
          const [foundRows] = await executeQuery(
            "SELECT id FROM lpa_records WHERE recordId = ?",
            [truncateStr(updatedWorkbook.id, 100)]
          );
          targetDbId = foundRows?.[0]?.id || null;
        }
        if (targetDbId) {
          const numScorePct = Math.min(999.99, Math.max(0, parseFloat(overallPercentage) || 0));
          await executeQuery(`
            UPDATE lpa_records SET
              name = ?, unit = ?, level = ?, auditDate = ?, shift = ?, department = ?, sectionName = ?, line = ?,
              status = ?, totalMarks = ?, totalScore = ?, percentage = ?, scorePercentage = ?, version = ?,
              updatedBy = ?, updatedById = ?, fullWorkbookJson = ?, updatedAt = GETDATE()
            WHERE id = ?
          `, [
            truncateStr(defaultName, 500), truncateStr(unit, 100), truncateStr(level, 50), formatDbDate(auditDate),
            truncateStr(shift, 20), truncateStr(department, 255), String(sectionName || ''), String(line || ''),
            truncateStr(status, 50), grandTotalMarks, grandTotalScore, truncateStr(overallPercentage, 50),
            numScorePct, nextVersion, truncateStr(userName, 255), truncateStr(userId, 100),
            JSON.stringify(updatedWorkbook), targetDbId
          ]);

          // Refresh auditors
          await executeQuery("DELETE FROM lpa_record_auditors WHERE recordId = ?", [targetDbId]);
          for (let i = 0; i < auditors.length; i++) {
            await executeQuery(`
              INSERT INTO lpa_record_auditors (recordId, auditorIndex, auditorName)
              VALUES (?, ?, ?)
            `, [targetDbId, i, truncateStr(auditors[i], 255)]);
          }

          // Refresh observations
          await executeQuery("DELETE FROM lpa_record_observations WHERE recordId = ?", [targetDbId]);
          for (const item of extractedObservations) {
            await executeQuery(`
              INSERT INTO lpa_record_observations (
                recordId, sheetIndex, rowIndex, slNo, focus, checkPoint, area, marks,
                observation, score, calculatedScore, isApplicable
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
              targetDbId, item.sheetIndex, item.rowIndex, truncateStr(item.slNo, 50), truncateStr(item.focus, 255),
              item.checkPoint, truncateStr(item.area, 255), item.marks, truncateStr(item.observation, 50),
              truncateStr(item.score, 50), item.calculatedScore, item.isApplicable
            ]);
          }

          // Revision log
          const changeType = status === 'Submitted' ? 'SUBMIT' : 'UPDATE';
          await executeQuery(`
            INSERT INTO lpa_record_revisions (recordId, version, changeType, changedBy, changedById, summary, snapshotJson)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [targetDbId, nextVersion, changeType, truncateStr(userName, 255), truncateStr(userId, 100), `Version ${nextVersion} saved`, JSON.stringify(updatedWorkbook)]);
        } else {
          // Record existed only in disk store; insert into SQL Server now
          const numScorePct = Math.min(999.99, Math.max(0, parseFloat(overallPercentage) || 0));
          const [insertRes] = await executeQuery(`
            INSERT INTO lpa_records (
              recordId, section, name, unit, level, auditDate, shift, department, sectionName, line,
              status, totalMarks, totalScore, percentage, scorePercentage, version, ownerId,
              createdBy, createdById, updatedBy, updatedById, fullWorkbookJson, createdAt, updatedAt
            )
            OUTPUT INSERTED.id
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE(), GETDATE())
          `, [
            truncateStr(updatedWorkbook.id, 100), truncateStr(section, 50), truncateStr(defaultName, 500),
            truncateStr(unit, 100), truncateStr(level, 50), formatDbDate(auditDate),
            truncateStr(shift, 20), truncateStr(department, 255), String(sectionName || ''), String(line || ''),
            truncateStr(status, 50), grandTotalMarks, grandTotalScore, truncateStr(overallPercentage, 50),
            numScorePct, nextVersion, truncateStr(existing.ownerId || userId, 100),
            truncateStr(existing.createdBy || userName, 255), truncateStr(existing.createdById || userId, 100),
            truncateStr(userName, 255), truncateStr(userId, 100), JSON.stringify(updatedWorkbook)
          ]);
          if (insertRes?.[0]?.id) {
            updatedWorkbook.dbId = insertRes[0].id;
          }
        }
      } catch (err) {
        logger.error("Failed updating lpa_record in DB:", err.message);
      }
    }

    // Update persistent disk store
    const store = readLpaStore();
    store.records = (store.records || []).map(r => r.id === updatedWorkbook.id ? updatedWorkbook : r);
    if (!store.records.some(r => r.id === updatedWorkbook.id)) {
      store.records.unshift(updatedWorkbook);
    }
    writeLpaStore(store);

    return updatedWorkbook;
  }

  static async deleteRecord(idOrRecordId, user = null) {
    const idStr = String(idOrRecordId);
    const deletedBy = String(user?.fullName || user?.userName || user?.name || 'Admin').trim();
    const dbActive = await isDbConnected();

    if (dbActive) {
      try {
        await executeQuery(
          "UPDATE lpa_records SET isDeleted = 1, deletedAt = GETDATE(), deletedBy = ?, updatedAt = GETDATE() WHERE recordId = ? OR id = ?",
          [deletedBy, idStr, isNaN(Number(idStr)) ? -1 : Number(idStr)]
        );
      } catch (err) {
        logger.error("Failed soft-deleting lpa_record in DB, proceeding with disk store update:", err.message);
      }
    }

    const store = readLpaStore();
    const nowIso = new Date().toISOString();
    store.records = (store.records || []).map(r => {
      const matches =
        String(r.id) === idStr ||
        String(r.recordId || '') === idStr ||
        String(r._id || '') === idStr ||
        String(r.dbId || '') === idStr;
      if (!matches) return r;
      return { ...r, isDeleted: true, deletedAt: nowIso, deletedBy };
    });
    writeLpaStore(store);

    return true;
  }

  static async getRecordByIdIncludingDeleted(idOrRecordId) {
    const idStr = String(idOrRecordId);
    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        const [rows] = await executeQuery(
          "SELECT * FROM lpa_records WHERE recordId = ? OR id = ?",
          [idStr, isNaN(Number(idStr)) ? -1 : Number(idStr)]
        );
        if (rows && rows.length > 0) {
          const r = rows[0];
          return {
            id: r.recordId,
            dbId: r.id,
            section: r.section,
            name: r.name,
            unit: r.unit,
            level: r.level,
            auditDate: formatDbDate(r.auditDate),
            date: formatDbDate(r.auditDate),
            shift: r.shift,
            department: r.department,
            ownerId: r.ownerId,
            createdBy: r.createdBy,
            createdById: r.createdById,
            isDeleted: Boolean(r.isDeleted),
            deletedAt: r.deletedAt || null,
            deletedBy: r.deletedBy || null,
          };
        }
      } catch (err) {
        logger.warn("Querying lpa_record (including deleted) failed:", err.message);
      }
    }
    const store = readLpaStore();
    return (store.records || []).find(r =>
      String(r.id) === idStr || String(r.recordId || '') === idStr || String(r.dbId || '') === idStr
    ) || null;
  }

  static async getDeletedRecords() {
    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        const [rows] = await executeQuery(
          "SELECT * FROM lpa_records WHERE isDeleted = 1 ORDER BY COALESCE(deletedAt, updatedAt) DESC"
        );
        return (rows || []).map(r => {
          let parsedWorkbook = null;
          if (r.fullWorkbookJson) {
            try { parsedWorkbook = JSON.parse(r.fullWorkbookJson); } catch { }
          }
          const resolvedDate = formatDbDate(parsedWorkbook?.sheets?.[0]?.auditDate || parsedWorkbook?.sheets?.[0]?.date || parsedWorkbook?.auditDate || r.auditDate);
          return {
            id: r.recordId || String(r.id),
            dbId: r.id,
            section: r.section,
            name: r.name,
            unit: r.unit,
            level: r.level,
            auditDate: resolvedDate,
            date: resolvedDate,
            shift: r.shift,
            department: r.department,
            sectionName: r.sectionName,
            line: r.line,
            status: r.status,
            createdBy: r.createdBy,
            deletedAt: r.deletedAt || r.updatedAt || null,
            deletedBy: r.deletedBy || 'Admin',
          };
        });
      } catch (err) {
        logger.warn("Querying deleted lpa_records from DB failed, falling back to disk store:", err.message);
      }
    }

    const store = readLpaStore();
    return (store.records || [])
      .filter(r => r.isDeleted)
      .map(r => ({
        ...r,
        id: r.recordId || String(r.id),
        deletedAt: r.deletedAt || r.updatedAt || null,
        deletedBy: r.deletedBy || 'Admin',
      }))
      .sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0));
  }

  static async restoreRecord(idOrRecordId) {
    const idStr = String(idOrRecordId);
    const dbActive = await isDbConnected();
    if (dbActive) {
      try {
        await executeQuery(
          "UPDATE lpa_records SET isDeleted = 0, deletedAt = NULL, deletedBy = NULL, updatedAt = GETDATE() WHERE recordId = ? OR id = ?",
          [idStr, isNaN(Number(idStr)) ? -1 : Number(idStr)]
        );
      } catch (err) {
        logger.error("Failed restoring lpa_record in DB:", err.message);
      }
    }

    const store = readLpaStore();
    store.records = (store.records || []).map(r => {
      const matches =
        String(r.id) === idStr ||
        String(r.recordId || '') === idStr ||
        String(r._id || '') === idStr ||
        String(r.dbId || '') === idStr;
      if (!matches) return r;
      const copy = { ...r, isDeleted: false };
      delete copy.deletedAt;
      delete copy.deletedBy;
      return copy;
    });
    writeLpaStore(store);

    return true;
  }

  static async permanentDeleteRecord(idOrRecordId) {
    const idStr = String(idOrRecordId);
    const dbActive = await isDbConnected();

    if (dbActive) {
      try {
        const [rows] = await executeQuery(
          "SELECT id FROM lpa_records WHERE recordId = ? OR id = ?",
          [idStr, isNaN(Number(idStr)) ? -1 : Number(idStr)]
        );
        const dbId = rows?.[0]?.id;
        if (dbId) {
          try { await executeQuery("DELETE FROM lpa_record_auditors WHERE recordId = ?", [dbId]); } catch (e) {
            logger.warn("Deleting lpa_record_auditors failed:", e.message);
          }
          try { await executeQuery("DELETE FROM lpa_record_observations WHERE recordId = ?", [dbId]); } catch (e) {
            logger.warn("Deleting lpa_record_observations failed:", e.message);
          }
          try { await executeQuery("DELETE FROM lpa_record_revisions WHERE recordId = ?", [dbId]); } catch (e) {
            logger.warn("Deleting lpa_record_revisions failed:", e.message);
          }
        }
        await executeQuery("DELETE FROM lpa_records WHERE recordId = ? OR id = ?", [
          idStr,
          isNaN(Number(idStr)) ? -1 : Number(idStr)
        ]);
      } catch (err) {
        logger.error("Failed permanently deleting lpa_record from DB, proceeding with disk store removal:", err.message);
      }
    }

    const store = readLpaStore();
    store.records = (store.records || []).filter(r =>
      String(r.id) !== idStr &&
      String(r.recordId || '') !== idStr &&
      String(r._id || '') !== idStr &&
      String(r.dbId || '') !== idStr
    );
    writeLpaStore(store);

    return true;
  }

  static async getDropdowns() {
    const { referenceCache } = await import("../../utils/ttlCache.js");
    const cached = referenceCache.get("lpa_dropdowns");
    if (cached) return cached;

    const dbActive = await isDbConnected();
    let departments = [];
    let sections = [];
    let lines = [];
    let auditors = [];

    if (dbActive) {
      const [dRes, sRes, lRes, uRes] = await Promise.allSettled([
        executeQuery("SELECT id, name FROM departments ORDER BY name ASC"),
        executeQuery("SELECT id, name, departmentId FROM sections ORDER BY name ASC"),
        executeQuery("SELECT id, name, lineName, sectionId FROM lines ORDER BY name ASC"),
        executeQuery("SELECT id, fullName, userName, email, role FROM users WHERE status = 'PRESENT' OR status IS NULL ORDER BY fullName ASC")
      ]);
      if (dRes.status === "fulfilled") departments = dRes.value?.[0] || [];
      if (sRes.status === "fulfilled") sections = sRes.value?.[0] || [];
      if (lRes.status === "fulfilled") lines = lRes.value?.[0] || [];
      if (uRes.status === "fulfilled") {
        auditors = (uRes.value?.[0] || []).map(u => ({
          id: u.id,
          name: u.fullName || u.userName,
          code: u.userName,
          email: u.email
        }));
      }
    }

    if (departments.length === 0) {
      departments = [
        { id: 1, name: 'Assembly' },
        { id: 2, name: 'C&C' },
        { id: 3, name: 'Maintenance' },
        { id: 4, name: 'Quality' },
        { id: 5, name: 'Production' },
        { id: 6, name: 'Store' },
        { id: 7, name: 'Safety' },
        { id: 8, name: 'Dispatch' },
        { id: 9, name: 'Training' },
        { id: 10, name: 'HR' },
        { id: 11, name: 'Finance' },
        { id: 12, name: 'Purchase' },
        { id: 13, name: 'IT' }
      ];
    }

    const result = {
      departments,
      sections,
      lines,
      shifts: ['A', 'B', 'C', 'G'],
      units: ['Bawal', 'Gujrat'],
      levels: ['L1', 'L2', 'L3'],
      observationOptions: ['Ο', 'Δ', 'Χ', 'NA'],
      auditors
    };
    referenceCache.set("lpa_dropdowns", result);
    return result;
  }
}

export default LpaRecord;
