import { executeQuery } from "../../db/mssqlHelper.js";
import { poolPromise } from "../../db/connectDB.js";
import {
  readProcessAuditStore,
  writeProcessAuditStore,
  nextStoreId,
  descDateCompare,
} from "../../db/processAudit/processAuditLocalStore.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

async function hasSqlPool() {
  const pool = await poolPromise;
  return Boolean(pool);
}

const parseJson = (val, fallback) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val !== "string") return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

const norm = (val) => String(val ?? "").trim().toLowerCase();

const isUserAdmin = (user) => {
  if (!user) return false;
  return Boolean(
    user.isAdmin ||
      user.role === "ADMIN" ||
      user.role === "SUPERADMIN"
  );
};

// Currently restricted to Admin only; ready for future Roles & Permissions integration
const canApproveRevision = (user) => {
  return isUserAdmin(user);
};

const getActorLabel = (user) => {
  if (!user) return "System";
  return user.fullName || user.name || user.userName || user.email || "User";
};

const getTodayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const computeNcStatus = (auditDate, targetDate, currentStatus) => {
  let st = String(currentStatus ?? "").trim();
  if (st.toLowerCase() === "in progress" || st.toLowerCase() === "in-progress") {
    st = "Delay";
  }
  if (st === "Closed") return "Closed";

  const today = getTodayIso();
  if (targetDate && String(targetDate).trim() !== "" && String(targetDate).trim() < today) {
    return "Delay";
  }
  if (auditDate && String(auditDate).trim() !== "" && (!st || st === "-")) {
    return "Open";
  }
  return st;
};

const isUserResponsibleForRow = (user, row) => {
  if (!user || !row) return false;
  const userIdStr = String(user.id ?? user._id ?? "").trim();
  const userNames = [
    user.fullName,
    user.name,
    user.userName,
    user.empId,
    user.email,
  ]
    .filter(Boolean)
    .map((v) => norm(v));

  const respIds = parseJson(row.responsible_user_ids, []);
  if (Array.isArray(respIds) && userIdStr && respIds.map(String).includes(userIdStr)) {
    return true;
  }

  const staffByUnit = parseJson(row.resp_staff_by_unit, {});
  const allStaff = Object.values(staffByUnit).flat().filter(Boolean);
  return allStaff.some((staffName) => {
    const sn = norm(staffName);
    return userNames.some((un) => sn === un || sn.includes(un) || un.includes(sn));
  });
};

// ==========================================
// 1. DOCUMENTS & OLD ARCHIVES
// ==========================================

export const getDocuments = asyncHandler(async (req, res) => {
  const { pageType, unit } = req.query;
  let docRows = [];
  let archRows = [];

  if (await hasSqlPool()) {
    let docSql = "SELECT * FROM process_audit_documents WHERE 1=1";
    const docParams = [];
    if (pageType) {
      docSql += " AND page_type = ?";
      docParams.push(pageType);
    }
    if (unit) {
      docSql += " AND unit = ?";
      docParams.push(unit);
    }
    docSql += " ORDER BY updated_at DESC";

    let archSql = "SELECT * FROM process_audit_old_archives WHERE 1=1";
    const archParams = [];
    if (pageType) {
      archSql += " AND page_type = ?";
      archParams.push(pageType);
    }
    if (unit) {
      archSql += " AND unit = ?";
      archParams.push(unit);
    }
    archSql += " ORDER BY archived_at DESC";

    [docRows] = await executeQuery(docSql, docParams);
    [archRows] = await executeQuery(archSql, archParams);
  } else {
    const store = readProcessAuditStore();
    docRows = store.documents
      .filter((r) => (!pageType || r.page_type === pageType) && (!unit || r.unit === unit))
      .sort((a, b) => descDateCompare(a.updated_at, b.updated_at));
    archRows = store.oldArchives
      .filter((r) => (!pageType || r.page_type === pageType) && (!unit || r.unit === unit))
      .sort((a, b) => descDateCompare(a.archived_at, b.archived_at));
  }

  const liveDocs = docRows.map((r) => ({
    ...r,
    sheet_values: parseJson(r.sheet_values, {}),
    overlays: parseJson(r.overlays, []),
    extra_config: parseJson(r.extra_config, {}),
  }));

  const oldArchives = archRows.map((r) => ({
    ...r,
    snapshot_values: parseJson(r.snapshot_values, {}),
    snapshot_overlays: parseJson(r.snapshot_overlays, []),
    snapshot_meta: parseJson(r.snapshot_meta, {}),
  }));

  return res.status(200).json(new ApiResponse(200, { liveDocs, oldArchives }, "Documents fetched"));
});

export const upsertDocument = asyncHandler(async (req, res) => {
  const { docKey } = req.params;
  const {
    pageType,
    unit = "Bawal",
    title = "",
    code = "",
    revNo = "",
    revDate = "",
    department = "",
    manufacturingProcessModel = "",
    controlPlan = "",
    auditorName = "",
    sheetValues = {},
    overlays = [],
    extraConfig = {},
  } = req.body;

  if (!docKey || !pageType) {
    throw new ApiError("docKey and pageType are required", 400);
  }

  const actor = getActorLabel(req.user);

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const idx = store.documents.findIndex((d) => d.doc_key === docKey);
    const payload = {
      doc_key: docKey,
      page_type: pageType,
      unit,
      title,
      code,
      rev_no: revNo,
      rev_date: revDate,
      department,
      manufacturing_process_model: manufacturingProcessModel,
      control_plan: controlPlan,
      auditor_name: auditorName,
      sheet_values: JSON.stringify(sheetValues),
      overlays: JSON.stringify(overlays),
      extra_config: JSON.stringify(extraConfig),
      updated_by: actor,
      updated_at: now,
    };
    if (idx >= 0) {
      store.documents[idx] = { ...store.documents[idx], ...payload };
    } else {
      store.documents.push({
        id: nextStoreId(store, "documents"),
        ...payload,
        created_by: actor,
        created_at: now,
      });
    }
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, { docKey }, "Document saved"));
  }

  const [existing] = await executeQuery(
    "SELECT id FROM process_audit_documents WHERE doc_key = ?",
    [docKey]
  );

  if (existing.length > 0) {
    await executeQuery(
      `UPDATE process_audit_documents
       SET page_type = ?, unit = ?, title = ?, code = ?, rev_no = ?, rev_date = ?,
           department = ?, manufacturing_process_model = ?, control_plan = ?, auditor_name = ?,
           sheet_values = ?, overlays = ?, extra_config = ?, updated_by = ?, updated_at = GETDATE()
       WHERE doc_key = ?`,
      [
        pageType,
        unit,
        title,
        code,
        revNo,
        revDate,
        department,
        manufacturingProcessModel,
        controlPlan,
        auditorName,
        JSON.stringify(sheetValues),
        JSON.stringify(overlays),
        JSON.stringify(extraConfig),
        actor,
        docKey,
      ]
    );
  } else {
    await executeQuery(
      `INSERT INTO process_audit_documents
       (doc_key, page_type, unit, title, code, rev_no, rev_date, department,
        manufacturing_process_model, control_plan, auditor_name, sheet_values, overlays, extra_config, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        docKey,
        pageType,
        unit,
        title,
        code,
        revNo,
        revDate,
        department,
        manufacturingProcessModel,
        controlPlan,
        auditorName,
        JSON.stringify(sheetValues),
        JSON.stringify(overlays),
        JSON.stringify(extraConfig),
        actor,
        actor,
      ]
    );
  }

  return res.status(200).json(new ApiResponse(200, { docKey }, "Document saved"));
});

// ==========================================
// 2. REVISIONS (SUBMIT, APPROVE, REJECT)
// ==========================================

export const getRevisions = asyncHandler(async (req, res) => {
  const { pageType, unit, status } = req.query;
  let rows = [];
  if (await hasSqlPool()) {
    let sql = "SELECT * FROM process_audit_revisions WHERE 1=1";
    const params = [];
    if (pageType) {
      sql += " AND page_type = ?";
      params.push(pageType);
    }
    if (unit) {
      sql += " AND unit = ?";
      params.push(unit);
    }
    if (status) {
      sql += " AND status = ?";
      params.push(status);
    }
    sql += " ORDER BY submitted_at DESC, id DESC";

    [rows] = await executeQuery(sql, params);
  } else {
    const store = readProcessAuditStore();
    rows = store.revisions
      .filter(
        (r) =>
          (!pageType || r.page_type === pageType) &&
          (!unit || r.unit === unit) &&
          (!status || r.status === status)
      )
      .sort((a, b) => descDateCompare(a.submitted_at, b.submitted_at) || (b.id || 0) - (a.id || 0));
  }
  const formatted = rows.map((r) => ({
    ...r,
    snapshot_values: parseJson(r.snapshot_values, {}),
    snapshot_overlays: parseJson(r.snapshot_overlays, []),
    snapshot_meta: parseJson(r.snapshot_meta, {}),
    revision_record_row: parseJson(r.revision_record_row, null),
  }));

  return res.status(200).json(new ApiResponse(200, formatted, "Revisions fetched"));
});

export const submitRevision = asyncHandler(async (req, res) => {
  const {
    revUid,
    pageType,
    unit = "Bawal",
    sourceDocKey,
    title = "",
    code = "",
    revNo = "",
    revDate = "",
    snapshotValues = {},
    snapshotOverlays = [],
    snapshotMeta = {},
    revisionRecordRow = null,
  } = req.body;

  if (!pageType || !sourceDocKey) {
    throw new ApiError("pageType and sourceDocKey are required", 400);
  }

  if (pageType === "procedure" || pageType === "auditor_list") {
    const hasRevRow =
      revisionRecordRow &&
      (String(revisionRecordRow.revNo || "").trim() ||
        String(revisionRecordRow.details || "").trim() ||
        String(revisionRecordRow.date || "").trim());
    if (!hasRevRow) {
      throw new ApiError("Please add and fill a Revision Records row before submitting.", 400);
    }
  }

  if (pageType === "check_sheet") {
    const pts = snapshotMeta?.fourPoints || snapshotValues || {};
    const missing = [
      { key: "sustenanceCheck", label: "1. Sustenance Check Of Previous Audit NC / C/measures" },
      { key: "customerComplainReview", label: "2. Review Of Previous Customer complain C/measures" },
      { key: "qualityImprovementSuggestions", label: "3. Suggestion for Quality Improvement Points" },
      { key: "kaizenPokaYokeSuggestions", label: "4. Suggestion for Kaizen / Poka Yoke (if any)" },
    ].filter((p) => !String(pts[p.key] ?? "").trim());

    if (missing.length > 0) {
      throw new ApiError(
        `Please fill all 4 mandatory points before submitting: ${missing.map((m) => m.label).join(", ")}`,
        400
      );
    }
  }

  const uid = revUid || `rev_${pageType}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const newRev = {
      id: nextStoreId(store, "revisions"),
      rev_uid: uid,
      page_type: pageType,
      unit,
      source_doc_key: sourceDocKey,
      title,
      code,
      rev_no: revNo,
      rev_date: revDate,
      status: "Pending",
      snapshot_values: JSON.stringify(snapshotValues),
      snapshot_overlays: JSON.stringify(snapshotOverlays),
      snapshot_meta: JSON.stringify(snapshotMeta),
      revision_record_row: revisionRecordRow ? JSON.stringify(revisionRecordRow) : null,
      submitted_by: actor,
      submitted_by_id: actorId,
      submitted_at: now,
      reviewed_by: null,
      reviewed_by_id: null,
      reviewed_at: null,
      rejection_reason: null,
    };
    store.revisions.push(newRev);

    if (pageType === "check_sheet") {
      const csIdx = store.checkSheets.findIndex((c) => c.sheet_uid === sourceDocKey);
      if (csIdx >= 0) {
        store.checkSheets[csIdx] = {
          ...store.checkSheets[csIdx],
          approval_status: "Pending",
          submitted_at: now,
          updated_at: now,
          sheet_data: JSON.stringify(snapshotValues),
        };
      }
    }
    writeProcessAuditStore(store);
    return res.status(201).json(new ApiResponse(201, newRev, "Revision submitted to Pending"));
  }

  await executeQuery(
    `INSERT INTO process_audit_revisions
     (rev_uid, page_type, unit, source_doc_key, title, code, rev_no, rev_date, status,
      snapshot_values, snapshot_overlays, snapshot_meta, revision_record_row, submitted_by, submitted_by_id, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, GETDATE())`,
    [
      uid,
      pageType,
      unit,
      sourceDocKey,
      title,
      code,
      revNo,
      revDate,
      JSON.stringify(snapshotValues),
      JSON.stringify(snapshotOverlays),
      JSON.stringify(snapshotMeta),
      revisionRecordRow ? JSON.stringify(revisionRecordRow) : null,
      actor,
      actorId,
    ]
  );

  // If check_sheet, also update submitted_at & approval_status on process_audit_check_sheets
  if (pageType === "check_sheet") {
    await executeQuery(
      `UPDATE process_audit_check_sheets
       SET approval_status = 'Pending', submitted_at = GETDATE(), updated_at = GETDATE(),
           sheet_data = ?
       WHERE sheet_uid = ?`,
      [JSON.stringify(snapshotValues), sourceDocKey]
    );
  }

  const [created] = await executeQuery("SELECT * FROM process_audit_revisions WHERE rev_uid = ?", [uid]);
  return res.status(201).json(new ApiResponse(201, created[0], "Revision submitted to Pending"));
});

export const updateRevisionStep = asyncHandler(async (req, res) => {
  if (!canApproveRevision(req.user)) {
    throw new ApiError("Only Admin can approve Process Audit revisions.", 403);
  }

  const { id } = req.params;
  const { snapshotValues } = req.body || {};
  if (!snapshotValues || typeof snapshotValues !== "object") {
    throw new ApiError("snapshotValues is required", 400);
  }

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const revIdx = store.revisions.findIndex(
      (r) => r.rev_uid === id || String(r.id) === String(id)
    );
    if (revIdx < 0) {
      throw new ApiError("Revision not found", 404);
    }
    const rev = store.revisions[revIdx];
    if (rev.status !== "Pending") {
      throw new ApiError(`Revision is already ${rev.status}`, 400);
    }
    store.revisions[revIdx] = {
      ...rev,
      snapshot_values: JSON.stringify(snapshotValues),
    };
    writeProcessAuditStore(store);
    return res
      .status(200)
      .json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Pending" }, "Revision approval step saved"));
  }

  const [revs] = await executeQuery(
    "SELECT * FROM process_audit_revisions WHERE rev_uid = ? OR CAST(id AS NVARCHAR(50)) = ?",
    [id, id]
  );
  if (revs.length === 0) {
    throw new ApiError("Revision not found", 404);
  }
  const rev = revs[0];
  if (rev.status !== "Pending") {
    throw new ApiError(`Revision is already ${rev.status}`, 400);
  }

  await executeQuery(
    "UPDATE process_audit_revisions SET snapshot_values = ? WHERE id = ?",
    [JSON.stringify(snapshotValues), rev.id]
  );

  return res.status(200).json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Pending" }, "Revision approval step saved"));
});

export const approveRevision = asyncHandler(async (req, res) => {
  if (!canApproveRevision(req.user)) {
    throw new ApiError("Only Admin can approve Process Audit revisions.", 403);
  }

  const { id } = req.params;
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const revIdx = store.revisions.findIndex(
      (r) => r.rev_uid === id || String(r.id) === String(id)
    );
    if (revIdx < 0) {
      throw new ApiError("Revision not found", 404);
    }
    const rev = store.revisions[revIdx];
    if (rev.status !== "Pending") {
      throw new ApiError(`Revision is already ${rev.status}`, 400);
    }

    const liveIdx = store.documents.findIndex((d) => d.doc_key === rev.source_doc_key);
    if (liveIdx >= 0) {
      const live = store.documents[liveIdx];
      const archiveUid = `arch_${rev.page_type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      store.oldArchives.push({
        id: nextStoreId(store, "oldArchives"),
        archive_uid: archiveUid,
        page_type: live.page_type,
        unit: live.unit,
        source_doc_key: live.doc_key,
        title: live.title,
        code: live.code,
        rev_no: live.rev_no,
        rev_date: live.rev_date,
        snapshot_values: live.sheet_values,
        snapshot_overlays: live.overlays,
        snapshot_meta: live.extra_config,
        archived_from_rev_id: rev.id,
        archived_by: actor,
        archived_at: now,
      });
      store.documents[liveIdx] = {
        ...live,
        title: rev.title,
        code: rev.code,
        rev_no: rev.rev_no,
        rev_date: rev.rev_date,
        sheet_values: rev.snapshot_values,
        overlays: rev.snapshot_overlays,
        extra_config: rev.snapshot_meta,
        updated_by: actor,
        updated_at: now,
      };
    } else {
      store.documents.push({
        id: nextStoreId(store, "documents"),
        doc_key: rev.source_doc_key,
        page_type: rev.page_type,
        unit: rev.unit,
        title: rev.title,
        code: rev.code,
        rev_no: rev.rev_no,
        rev_date: rev.rev_date,
        department: "",
        manufacturing_process_model: "",
        control_plan: "",
        auditor_name: "",
        sheet_values: rev.snapshot_values,
        overlays: rev.snapshot_overlays,
        extra_config: rev.snapshot_meta,
        created_by: rev.submitted_by || actor,
        updated_by: actor,
        created_at: now,
        updated_at: now,
      });
    }

    store.revisions[revIdx] = {
      ...rev,
      status: "Approved",
      reviewed_by: actor,
      reviewed_by_id: actorId,
      reviewed_at: now,
    };

    if (rev.page_type === "check_sheet") {
      const csIdx = store.checkSheets.findIndex((c) => c.sheet_uid === rev.source_doc_key);
      if (liveIdx < 0 && csIdx >= 0 && store.checkSheets[csIdx].submitted_at) {
        const cs = store.checkSheets[csIdx];
        const archiveUid = `arch_check_sheet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        store.oldArchives.push({
          id: nextStoreId(store, "oldArchives"),
          archive_uid: archiveUid,
          page_type: "check_sheet",
          unit: cs.unit,
          source_doc_key: cs.sheet_uid,
          title: cs.title,
          code: cs.code,
          rev_no: cs.rev_no,
          rev_date: rev.rev_date,
          snapshot_values: cs.sheet_data || "{}",
          snapshot_overlays: "[]",
          snapshot_meta: JSON.stringify({
            manufacturingProcessModel: cs.manufacturing_process_model || "",
            controlPlan: cs.control_plan || "",
            auditorName: cs.auditor_name || "",
            department: cs.department || "",
          }),
          archived_from_rev_id: rev.id,
          archived_by: actor,
          archived_at: now,
        });
      }
      if (csIdx >= 0) {
        const snapVals = parseJson(rev.snapshot_values, {});
        store.checkSheets[csIdx] = {
          ...store.checkSheets[csIdx],
          approval_status: "Approved",
          rev_no: rev.rev_no || store.checkSheets[csIdx].rev_no,
          sheet_data: JSON.stringify(snapVals),
          updated_at: now,
        };
      }
    }

    writeProcessAuditStore(store);
    return res
      .status(200)
      .json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Approved" }, "Revision approved and live sheet updated"));
  }

  const [revs] = await executeQuery(
    "SELECT * FROM process_audit_revisions WHERE rev_uid = ? OR CAST(id AS NVARCHAR(50)) = ?",
    [id, id]
  );
  if (revs.length === 0) {
    throw new ApiError("Revision not found", 404);
  }
  const rev = revs[0];
  if (rev.status !== "Pending") {
    throw new ApiError(`Revision is already ${rev.status}`, 400);
  }

  // 1. Archive existing Live document into process_audit_old_archives if it exists
  const [liveRows] = await executeQuery(
    "SELECT * FROM process_audit_documents WHERE doc_key = ?",
    [rev.source_doc_key]
  );
  if (liveRows.length > 0) {
    const live = liveRows[0];
    const archiveUid = `arch_${rev.page_type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await executeQuery(
      `INSERT INTO process_audit_old_archives
       (archive_uid, page_type, unit, source_doc_key, title, code, rev_no, rev_date,
        snapshot_values, snapshot_overlays, snapshot_meta, archived_from_rev_id, archived_by, archived_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE())`,
      [
        archiveUid,
        live.page_type,
        live.unit,
        live.doc_key,
        live.title,
        live.code,
        live.rev_no,
        live.rev_date,
        live.sheet_values,
        live.overlays,
        live.extra_config,
        rev.id,
        actor,
      ]
    );
  }

  // 2. Replace/upsert Live document with approved revision snapshot
  if (liveRows.length > 0) {
    await executeQuery(
      `UPDATE process_audit_documents
       SET title = ?, code = ?, rev_no = ?, rev_date = ?, sheet_values = ?, overlays = ?,
           extra_config = ?, updated_by = ?, updated_at = GETDATE()
       WHERE doc_key = ?`,
      [
        rev.title,
        rev.code,
        rev.rev_no,
        rev.rev_date,
        rev.snapshot_values,
        rev.snapshot_overlays,
        rev.snapshot_meta,
        actor,
        rev.source_doc_key,
      ]
    );
  } else {
    await executeQuery(
      `INSERT INTO process_audit_documents
       (doc_key, page_type, unit, title, code, rev_no, rev_date, sheet_values, overlays, extra_config, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rev.source_doc_key,
        rev.page_type,
        rev.unit,
        rev.title,
        rev.code,
        rev.rev_no,
        rev.rev_date,
        rev.snapshot_values,
        rev.snapshot_overlays,
        rev.snapshot_meta,
        rev.submitted_by || actor,
        actor,
      ]
    );
  }

  // 3. Mark revision Approved
  await executeQuery(
    `UPDATE process_audit_revisions
     SET status = 'Approved', reviewed_by = ?, reviewed_by_id = ?, reviewed_at = GETDATE()
     WHERE id = ?`,
    [actor, actorId, rev.id]
  );

  if (rev.page_type === "check_sheet") {
    // Archive existing check sheet snapshot if no document row was archived above
    if (liveRows.length === 0) {
      const [csRows] = await executeQuery(
        "SELECT * FROM process_audit_check_sheets WHERE sheet_uid = ?",
        [rev.source_doc_key]
      );
      if (csRows.length > 0 && csRows[0].submitted_at) {
        const cs = csRows[0];
        const archiveUid = `arch_check_sheet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await executeQuery(
          `INSERT INTO process_audit_old_archives
           (archive_uid, page_type, unit, source_doc_key, title, code, rev_no, rev_date,
            snapshot_values, snapshot_overlays, snapshot_meta, archived_from_rev_id, archived_by, archived_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE())`,
          [
            archiveUid,
            "check_sheet",
            cs.unit,
            cs.sheet_uid,
            cs.title,
            cs.code,
            cs.rev_no,
            rev.rev_date,
            cs.sheet_data || "{}",
            "[]",
            JSON.stringify({
              manufacturingProcessModel: cs.manufacturing_process_model || "",
              controlPlan: cs.control_plan || "",
              auditorName: cs.auditor_name || "",
              department: cs.department || "",
            }),
            rev.id,
            actor,
          ]
        );
      }
    }
    const snapVals = parseJson(rev.snapshot_values, {});
    await executeQuery(
      `UPDATE process_audit_check_sheets
       SET approval_status = 'Approved',
           rev_no = COALESCE(?, rev_no),
           sheet_data = ?,
           updated_at = GETDATE()
       WHERE sheet_uid = ?`,
      [rev.rev_no || null, JSON.stringify(snapVals), rev.source_doc_key]
    );
  }

  return res.status(200).json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Approved" }, "Revision approved and live sheet updated"));
});

export const rejectRevision = asyncHandler(async (req, res) => {
  if (!canApproveRevision(req.user)) {
    throw new ApiError("Only Admin can reject Process Audit revisions.", 403);
  }

  const { id } = req.params;
  const { reason = "" } = req.body || {};
  if (!String(reason).trim()) {
    throw new ApiError("Rejection reason is required", 400);
  }

  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const revIdx = store.revisions.findIndex(
      (r) => r.rev_uid === id || String(r.id) === String(id)
    );
    if (revIdx < 0) {
      throw new ApiError("Revision not found", 404);
    }
    const rev = store.revisions[revIdx];
    if (rev.status !== "Pending") {
      throw new ApiError(`Revision is already ${rev.status}`, 400);
    }
    store.revisions[revIdx] = {
      ...rev,
      status: "Rejected",
      reviewed_by: actor,
      reviewed_by_id: actorId,
      reviewed_at: now,
      rejection_reason: reason.trim(),
    };
    if (rev.page_type === "check_sheet") {
      const csIdx = store.checkSheets.findIndex((c) => c.sheet_uid === rev.source_doc_key);
      if (csIdx >= 0) {
        store.checkSheets[csIdx] = {
          ...store.checkSheets[csIdx],
          approval_status: "Rejected",
          updated_at: now,
        };
      }
    }
    writeProcessAuditStore(store);
    return res
      .status(200)
      .json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Rejected" }, "Revision rejected"));
  }

  const [revs] = await executeQuery(
    "SELECT * FROM process_audit_revisions WHERE rev_uid = ? OR CAST(id AS NVARCHAR(50)) = ?",
    [id, id]
  );
  if (revs.length === 0) {
    throw new ApiError("Revision not found", 404);
  }
  const rev = revs[0];
  if (rev.status !== "Pending") {
    throw new ApiError(`Revision is already ${rev.status}`, 400);
  }

  await executeQuery(
    `UPDATE process_audit_revisions
     SET status = 'Rejected', reviewed_by = ?, reviewed_by_id = ?, reviewed_at = GETDATE(), rejection_reason = ?
     WHERE id = ?`,
    [actor, actorId, reason.trim(), rev.id]
  );

  if (rev.page_type === "check_sheet") {
    await executeQuery(
      `UPDATE process_audit_check_sheets
       SET approval_status = 'Rejected', updated_at = GETDATE()
       WHERE sheet_uid = ?`,
      [rev.source_doc_key]
    );
  }

  return res.status(200).json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Rejected" }, "Revision rejected"));
});

// ==========================================
// 3. PROCESS AUDIT CHECK SHEETS
// ==========================================

export const getCheckSheets = asyncHandler(async (req, res) => {
  const { unit } = req.query;
  let rows = [];
  if (await hasSqlPool()) {
    let sql = "SELECT * FROM process_audit_check_sheets WHERE 1=1";
    const params = [];
    if (unit) {
      sql += " AND unit = ?";
      params.push(unit);
    }
    sql += " ORDER BY created_at DESC";
    [rows] = await executeQuery(sql, params);
  } else {
    const store = readProcessAuditStore();
    rows = store.checkSheets
      .filter((r) => !unit || r.unit === unit)
      .sort((a, b) => descDateCompare(a.created_at, b.created_at));
  }
  const formatted = rows.map((r) => ({
    ...r,
    id: r.sheet_uid,
    dbId: r.id,
    manufacturingProcessModel: r.manufacturing_process_model,
    controlPlan: r.control_plan,
    auditorName: r.auditor_name,
    revNo: r.rev_no,
    sheetData: parseJson(r.sheet_data, {}),
  }));
  return res.status(200).json(new ApiResponse(200, formatted, "Check sheets fetched"));
});

export const createCheckSheet = asyncHandler(async (req, res) => {
  const {
    sheetUid,
    unit = "Bawal",
    templateId = "",
    title = "",
    code = "",
    revNo = "Rev.No 01",
    department = "",
    manufacturingProcessModel = "",
    controlPlan = "",
    auditorName = "",
    sheetData = {},
  } = req.body;

  const uid = sheetUid || `chk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const existingIdx = store.checkSheets.findIndex((c) => c.sheet_uid === uid);
    const createdRow = {
      id: existingIdx >= 0 ? store.checkSheets[existingIdx].id : nextStoreId(store, "checkSheets"),
      sheet_uid: uid,
      unit,
      template_id: templateId,
      title,
      code,
      rev_no: revNo,
      department,
      manufacturing_process_model: manufacturingProcessModel,
      control_plan: controlPlan,
      auditor_name: auditorName,
      sheet_data: JSON.stringify(sheetData),
      approval_status: existingIdx >= 0 ? store.checkSheets[existingIdx].approval_status : "Draft",
      submitted_at: existingIdx >= 0 ? store.checkSheets[existingIdx].submitted_at : null,
      created_by: existingIdx >= 0 ? store.checkSheets[existingIdx].created_by : actor,
      created_by_id: existingIdx >= 0 ? store.checkSheets[existingIdx].created_by_id : actorId,
      created_at: existingIdx >= 0 ? store.checkSheets[existingIdx].created_at : now,
      updated_at: now,
    };
    if (existingIdx >= 0) {
      store.checkSheets[existingIdx] = createdRow;
    } else {
      store.checkSheets.push(createdRow);
    }
    writeProcessAuditStore(store);
    return res.status(201).json(new ApiResponse(201, createdRow, "Check sheet created"));
  }

  await executeQuery(
    `INSERT INTO process_audit_check_sheets
     (sheet_uid, unit, template_id, title, code, rev_no, department,
      manufacturing_process_model, control_plan, auditor_name, sheet_data, approval_status, created_by, created_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?)`,
    [
      uid,
      unit,
      templateId,
      title,
      code,
      revNo,
      department,
      manufacturingProcessModel,
      controlPlan,
      auditorName,
      JSON.stringify(sheetData),
      actor,
      actorId,
    ]
  );

  const [created] = await executeQuery("SELECT * FROM process_audit_check_sheets WHERE sheet_uid = ?", [uid]);
  return res.status(201).json(new ApiResponse(201, created[0], "Check sheet created"));
});

export const updateCheckSheet = asyncHandler(async (req, res) => {
  const { sheetUid } = req.params;
  const {
    unit = "Bawal",
    templateId = "",
    title = "",
    code = "",
    revNo = "Rev.No 01",
    department = "",
    manufacturingProcessModel = "",
    controlPlan = "",
    auditorName = "",
    sheetData,
  } = req.body;

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const idx = store.checkSheets.findIndex((c) => c.sheet_uid === sheetUid);
    if (idx < 0) {
      const actor = getActorLabel(req.user);
      const actorId = String(req.user?.id ?? req.user?._id ?? "");
      store.checkSheets.push({
        id: nextStoreId(store, "checkSheets"),
        sheet_uid: sheetUid,
        unit,
        template_id: templateId,
        title,
        code,
        rev_no: revNo,
        department,
        manufacturing_process_model: manufacturingProcessModel,
        control_plan: controlPlan,
        auditor_name: auditorName,
        sheet_data: JSON.stringify(sheetData ?? {}),
        approval_status: "Draft",
        submitted_at: null,
        created_by: actor,
        created_by_id: actorId,
        created_at: now,
        updated_at: now,
      });
      writeProcessAuditStore(store);
      return res.status(200).json(new ApiResponse(200, { sheetUid }, "Check sheet saved"));
    }
    const cur = store.checkSheets[idx];
    store.checkSheets[idx] = {
      ...cur,
      title: title ?? cur.title,
      code: code ?? cur.code,
      rev_no: revNo ?? cur.rev_no,
      department: department ?? cur.department,
      manufacturing_process_model: manufacturingProcessModel ?? cur.manufacturing_process_model,
      control_plan: controlPlan ?? cur.control_plan,
      auditor_name: auditorName ?? cur.auditor_name,
      sheet_data: sheetData !== undefined ? JSON.stringify(sheetData) : cur.sheet_data,
      updated_at: now,
    };
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, { sheetUid }, "Check sheet updated"));
  }

  const [existing] = await executeQuery("SELECT * FROM process_audit_check_sheets WHERE sheet_uid = ?", [sheetUid]);
  if (existing.length === 0) {
    const actor = getActorLabel(req.user);
    const actorId = String(req.user?.id ?? req.user?._id ?? "");
    await executeQuery(
      `INSERT INTO process_audit_check_sheets
       (sheet_uid, unit, template_id, title, code, rev_no, department,
        manufacturing_process_model, control_plan, auditor_name, sheet_data, approval_status, created_by, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?)`,
      [
        sheetUid,
        unit,
        templateId,
        title,
        code,
        revNo,
        department,
        manufacturingProcessModel,
        controlPlan,
        auditorName,
        JSON.stringify(sheetData ?? {}),
        actor,
        actorId,
      ]
    );
    return res.status(200).json(new ApiResponse(200, { sheetUid }, "Check sheet saved"));
  }
  const cur = existing[0];

  await executeQuery(
    `UPDATE process_audit_check_sheets
     SET title = ?, code = ?, rev_no = ?, department = ?,
         manufacturing_process_model = ?, control_plan = ?, auditor_name = ?,
         sheet_data = ?, updated_at = GETDATE()
     WHERE sheet_uid = ?`,
    [
      title ?? cur.title,
      code ?? cur.code,
      revNo ?? cur.rev_no,
      department ?? cur.department,
      manufacturingProcessModel ?? cur.manufacturing_process_model,
      controlPlan ?? cur.control_plan,
      auditorName ?? cur.auditor_name,
      sheetData !== undefined ? JSON.stringify(sheetData) : cur.sheet_data,
      sheetUid,
    ]
  );

  return res.status(200).json(new ApiResponse(200, { sheetUid }, "Check sheet updated"));
});

// ==========================================
// 4. AUDITOR PLAN ENTRIES & ACTUAL MATCHING
// ==========================================

export const getAuditorPlanEntries = asyncHandler(async (req, res) => {
  const { unit, scope } = req.query;
  let rows = [];
  if (await hasSqlPool()) {
    let sql = "SELECT * FROM process_audit_auditor_plan_entries WHERE 1=1";
    const params = [];
    if (unit) {
      sql += " AND unit = ?";
      params.push(unit);
    }
    if (scope) {
      sql += " AND scope = ?";
      params.push(scope);
    }
    sql += " ORDER BY updated_at DESC";
    [rows] = await executeQuery(sql, params);
  } else {
    const store = readProcessAuditStore();
    rows = store.auditorPlanEntries
      .filter((r) => (!unit || r.unit === unit) && (!scope || r.scope === scope))
      .sort((a, b) => descDateCompare(a.updated_at, b.updated_at));
  }
  const formatted = rows.map((r) => ({
    ...r,
    sheet_values: parseJson(r.sheet_values, {}),
    rows_data: parseJson(r.rows_data, []),
  }));
  return res.status(200).json(new ApiResponse(200, formatted, "Auditor plan entries fetched"));
});

export const upsertAuditorPlanEntry = asyncHandler(async (req, res) => {
  const { entryKey } = req.params;
  const {
    unit = "Bawal",
    scope = "yearly",
    year = null,
    monthIdx = null,
    planDate = null,
    title = "",
    code = "",
    sheetValues = {},
    rowsData = [],
  } = req.body;

  const actor = getActorLabel(req.user);

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const idx = store.auditorPlanEntries.findIndex((e) => e.entry_key === entryKey);
    const payload = {
      entry_key: entryKey,
      unit,
      scope,
      year,
      month_idx: monthIdx,
      plan_date: planDate,
      title,
      code,
      sheet_values: JSON.stringify(sheetValues),
      rows_data: JSON.stringify(rowsData),
      updated_by: actor,
      updated_at: now,
    };
    if (idx >= 0) {
      store.auditorPlanEntries[idx] = { ...store.auditorPlanEntries[idx], ...payload };
    } else {
      store.auditorPlanEntries.push({
        id: nextStoreId(store, "auditorPlanEntries"),
        ...payload,
      });
    }
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, { entryKey }, "Auditor plan entry saved"));
  }

  const [existing] = await executeQuery(
    "SELECT id FROM process_audit_auditor_plan_entries WHERE entry_key = ?",
    [entryKey]
  );

  if (existing.length > 0) {
    await executeQuery(
      `UPDATE process_audit_auditor_plan_entries
       SET unit = ?, scope = ?, year = ?, month_idx = ?, plan_date = ?,
           title = ?, code = ?, sheet_values = ?, rows_data = ?, updated_by = ?, updated_at = GETDATE()
       WHERE entry_key = ?`,
      [
        unit,
        scope,
        year,
        monthIdx,
        planDate,
        title,
        code,
        JSON.stringify(sheetValues),
        JSON.stringify(rowsData),
        actor,
        entryKey,
      ]
    );
  } else {
    await executeQuery(
      `INSERT INTO process_audit_auditor_plan_entries
       (entry_key, unit, scope, year, month_idx, plan_date, title, code, sheet_values, rows_data, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entryKey,
        unit,
        scope,
        year,
        monthIdx,
        planDate,
        title,
        code,
        JSON.stringify(sheetValues),
        JSON.stringify(rowsData),
        actor,
      ]
    );
  }

  return res.status(200).json(new ApiResponse(200, { entryKey }, "Auditor plan entry saved"));
});

/**
 * Computes Actual audit completions for Auditor Plan by matching:
 * 1. Auditor Name
 * 2. Control Plan
 * 3. Manufacturing Process / Models
 * from submitted Process Audit Check Sheets (using submitted_at date).
 */
export const getAuditorPlanActuals = asyncHandler(async (req, res) => {
  const { unit } = req.query;
  let rows = [];
  if (await hasSqlPool()) {
    let sql = `SELECT sheet_uid, unit, title, code, manufacturing_process_model, control_plan, auditor_name, submitted_at, approval_status, sheet_data
               FROM process_audit_check_sheets
               WHERE submitted_at IS NOT NULL
                 AND (approval_status IS NULL OR approval_status <> 'Draft')`;
    const params = [];
    if (unit) {
      sql += " AND unit = ?";
      params.push(unit);
    }
    sql += " ORDER BY submitted_at DESC";

    [rows] = await executeQuery(sql, params);
  } else {
    const store = readProcessAuditStore();
    rows = store.checkSheets
      .filter(
        (r) =>
          r.submitted_at &&
          (!r.approval_status || r.approval_status !== "Draft") &&
          (!unit || r.unit === unit)
      )
      .sort((a, b) => descDateCompare(a.submitted_at, b.submitted_at));
  }
  const actuals = rows.map((r) => {
    const data = parseJson(r.sheet_data, {});
    return {
      sheetUid: r.sheet_uid,
      unit: r.unit,
      title: r.title,
      code: r.code,
      manufacturingProcessModel: r.manufacturing_process_model || data.manufacturingProcessModel || "",
      controlPlan: r.control_plan || data.controlPlan || "",
      auditorName: r.auditor_name || data.auditor || "",
      submittedAt: r.submitted_at,
      approvalStatus: r.approval_status,
    };
  });

  return res.status(200).json(new ApiResponse(200, actuals, "Auditor plan actuals fetched"));
});

// ==========================================
// 5. NC-LIST SHEETS & ROWS (WITH ACCESS CONTROL)
// ==========================================

export const getNcSheets = asyncHandler(async (req, res) => {
  const { unit, year, monthIdx } = req.query;
  let rows = [];
  if (await hasSqlPool()) {
    let sql = "SELECT * FROM process_audit_nc_sheets WHERE 1=1";
    const params = [];
    if (unit) {
      sql += " AND unit = ?";
      params.push(unit);
    }
    if (year !== undefined && year !== "") {
      sql += " AND year = ?";
      params.push(Number(year));
    }
    if (monthIdx !== undefined && monthIdx !== "") {
      sql += " AND month_idx = ?";
      params.push(Number(monthIdx));
    }
    sql += " ORDER BY created_at DESC";
    [rows] = await executeQuery(sql, params);
  } else {
    const store = readProcessAuditStore();
    rows = store.ncSheets
      .filter(
        (r) =>
          (!unit || r.unit === unit) &&
          (year === undefined || year === "" || Number(r.year) === Number(year)) &&
          (monthIdx === undefined || monthIdx === "" || Number(r.month_idx) === Number(monthIdx))
      )
      .sort((a, b) => descDateCompare(a.created_at, b.created_at));
  }
  return res.status(200).json(new ApiResponse(200, rows, "NC sheets fetched"));
});

export const createNcSheet = asyncHandler(async (req, res) => {
  const { sheetUid, unit = "Bawal", year, monthIdx, title = "", sheetDate = "" } = req.body;
  if (year === undefined || monthIdx === undefined) {
    throw new ApiError("year and monthIdx are required", 400);
  }
  const uid = sheetUid || `nc_sheet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    const createdRow = {
      id: nextStoreId(store, "ncSheets"),
      sheet_uid: uid,
      unit,
      year: Number(year),
      month_idx: Number(monthIdx),
      title,
      sheet_date: sheetDate,
      created_by: actor,
      created_by_id: actorId,
      created_at: now,
      updated_at: now,
    };
    store.ncSheets.push(createdRow);
    writeProcessAuditStore(store);
    return res.status(201).json(new ApiResponse(201, createdRow, "NC sheet created"));
  }

  await executeQuery(
    `INSERT INTO process_audit_nc_sheets (sheet_uid, unit, year, month_idx, title, sheet_date, created_by, created_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [uid, unit, Number(year), Number(monthIdx), title, sheetDate, actor, actorId]
  );

  const [created] = await executeQuery("SELECT * FROM process_audit_nc_sheets WHERE sheet_uid = ?", [uid]);
  return res.status(201).json(new ApiResponse(201, created[0], "NC sheet created"));
});

export const updateNcSheet = asyncHandler(async (req, res) => {
  const { sheetUid } = req.params;
  const { title, sheetDate } = req.body || {};
  const admin = isUserAdmin(req.user);
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const idx = store.ncSheets.findIndex((s) => s.sheet_uid === sheetUid);
    if (idx < 0) throw new ApiError("NC sheet not found", 404);
    const existing = store.ncSheets[idx];
    const creator =
      (existing.created_by_id && String(existing.created_by_id) === actorId) ||
      (existing.created_by && norm(existing.created_by) === norm(actor));
    if (!admin && !creator) throw new ApiError("Only Admin or Sheet Creator can update NC sheet.", 403);

    const updated = {
      ...existing,
      title: title !== undefined ? title : existing.title,
      sheet_date: sheetDate !== undefined ? sheetDate : existing.sheet_date,
      updated_at: new Date().toISOString(),
    };
    store.ncSheets[idx] = updated;
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, updated, "NC sheet updated"));
  }

  const [sheets] = await executeQuery("SELECT * FROM process_audit_nc_sheets WHERE sheet_uid = ?", [sheetUid]);
  if (sheets.length === 0) throw new ApiError("NC sheet not found", 404);
  const existing = sheets[0];
  const creator =
    (existing.created_by_id && String(existing.created_by_id) === actorId) ||
    (existing.created_by && norm(existing.created_by) === norm(actor));
  if (!admin && !creator) throw new ApiError("Only Admin or Sheet Creator can update NC sheet.", 403);

  await executeQuery(
    `UPDATE process_audit_nc_sheets
     SET title = COALESCE(?, title),
         sheet_date = COALESCE(?, sheet_date),
         updated_at = GETDATE()
     WHERE sheet_uid = ?`,
    [title !== undefined ? title : null, sheetDate !== undefined ? sheetDate : null, sheetUid]
  );
  const [updated] = await executeQuery("SELECT * FROM process_audit_nc_sheets WHERE sheet_uid = ?", [sheetUid]);
  return res.status(200).json(new ApiResponse(200, updated[0], "NC sheet updated"));
});

export const deleteNcSheet = asyncHandler(async (req, res) => {
  const { sheetUid } = req.params;
  const admin = isUserAdmin(req.user);
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const idx = store.ncSheets.findIndex((s) => s.sheet_uid === sheetUid);
    if (idx < 0) throw new ApiError("NC sheet not found", 404);
    const existing = store.ncSheets[idx];
    const creator =
      (existing.created_by_id && String(existing.created_by_id) === actorId) ||
      (existing.created_by && norm(existing.created_by) === norm(actor));
    if (!admin && !creator) throw new ApiError("Only Admin or Sheet Creator can delete NC sheet.", 403);

    store.ncRows = store.ncRows.filter((r) => r.sheet_uid !== sheetUid);
    store.ncSheets.splice(idx, 1);
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, { sheetUid }, "NC sheet deleted"));
  }

  const [sheets] = await executeQuery("SELECT * FROM process_audit_nc_sheets WHERE sheet_uid = ?", [sheetUid]);
  if (sheets.length === 0) throw new ApiError("NC sheet not found", 404);
  const existing = sheets[0];
  const creator =
    (existing.created_by_id && String(existing.created_by_id) === actorId) ||
    (existing.created_by && norm(existing.created_by) === norm(actor));
  if (!admin && !creator) throw new ApiError("Only Admin or Sheet Creator can delete NC sheet.", 403);

  await executeQuery("DELETE FROM process_audit_nc_rows WHERE sheet_uid = ?", [sheetUid]);
  await executeQuery("DELETE FROM process_audit_nc_sheets WHERE sheet_uid = ?", [sheetUid]);
  return res.status(200).json(new ApiResponse(200, { sheetUid }, "NC sheet deleted"));
});

export const getNcRows = asyncHandler(async (req, res) => {
  const { sheetUid, unit } = req.query;
  const admin = isUserAdmin(req.user);
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

  let rows = [];
  let sheetCreatorsMap = {};

  if (await hasSqlPool()) {
    let sql = "SELECT * FROM process_audit_nc_rows WHERE 1=1";
    const params = [];
    if (sheetUid) {
      sql += " AND sheet_uid = ?";
      params.push(sheetUid);
    }
    if (unit) {
      sql += " AND unit = ?";
      params.push(unit);
    }
    sql += " ORDER BY id ASC";
    [rows] = await executeQuery(sql, params);

    if (!admin && rows.length > 0) {
      const [sheets] = await executeQuery("SELECT sheet_uid, created_by, created_by_id FROM process_audit_nc_sheets");
      sheets.forEach((s) => {
        sheetCreatorsMap[s.sheet_uid] = s;
      });
    }
  } else {
    const store = readProcessAuditStore();
    rows = store.ncRows
      .filter((r) => (!sheetUid || r.sheet_uid === sheetUid) && (!unit || r.unit === unit))
      .sort((a, b) => (a.id || 0) - (b.id || 0));

    if (!admin && rows.length > 0) {
      store.ncSheets.forEach((s) => {
        sheetCreatorsMap[s.sheet_uid] = s;
      });
    }
  }

  // Row-level access control: Admin and Sheet/Row Creator see all; Responsible Person sees ONLY assigned rows
  const visibleRows = admin
    ? rows
    : rows.filter((r) => {
        const sheet = sheetCreatorsMap[r.sheet_uid];
        const isCreator =
          (r.created_by_id && String(r.created_by_id) === actorId) ||
          (r.created_by && norm(r.created_by) === norm(actor)) ||
          (sheet?.created_by_id && String(sheet.created_by_id) === actorId) ||
          (sheet?.created_by && norm(sheet.created_by) === norm(actor));
        if (isCreator) return true;
        return isUserResponsibleForRow(req.user, r);
      });

  const formatted = visibleRows.map((r) => {
    const statusCA = computeNcStatus(r.audit_date, r.target_date_ca, r.status_ca);
    const statusPA = computeNcStatus(r.audit_date, r.target_date_pa, r.status_pa);
    return {
      id: r.row_uid,
      dbId: r.id,
      sheetUid: r.sheet_uid,
      unit: r.unit,
      auditDate: r.audit_date || "",
      departments: parseJson(r.departments, []),
      sections: parseJson(r.sections, []),
      lineAreas: parseJson(r.line_areas, []),
      ...parseJson(r.control_plan, {}),
      ...parseJson(r.pfmea, {}),
      processName: r.process_name || "",
      observations: r.observations || "",
      ...parseJson(r.evidence1, {}),
      preventiveActions: r.preventive_actions || "",
      ...parseJson(r.evidence2, {}),
      targetDateCA: r.target_date_ca || "",
      targetDatePA: r.target_date_pa || "",
      respUnits: parseJson(r.resp_units, []),
      respDeptsByUnit: parseJson(r.resp_depts_by_unit, {}),
      respStaffByUnit: parseJson(r.resp_staff_by_unit, {}),
      responsibleUserIds: parseJson(r.responsible_user_ids, []),
      statusCA,
      statusPA,
      verification: r.verification || "",
      createdBy: r.created_by || "",
      createdById: r.created_by_id || "",
    };
  });

  return res.status(200).json(new ApiResponse(200, formatted, "NC rows fetched"));
});

export const createNcRow = asyncHandler(async (req, res) => {
  const { sheetUid, unit = "Bawal", row = {} } = req.body;
  if (!sheetUid) {
    throw new ApiError("sheetUid is required", 400);
  }

  const rowUid = row.id || `nc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");
  const auditDate = row.auditDate || "";
  const statusCA = computeNcStatus(auditDate, row.targetDateCA, row.statusCA || (auditDate ? "Open" : ""));
  const statusPA = computeNcStatus(auditDate, row.targetDatePA, row.statusPA || (auditDate ? "Open" : ""));

  const rowPayload = {
    row_uid: rowUid,
    sheet_uid: sheetUid,
    unit,
    audit_date: auditDate,
    departments: JSON.stringify(row.departments || []),
    sections: JSON.stringify(row.sections || []),
    line_areas: JSON.stringify(row.lineAreas || []),
    control_plan: JSON.stringify({ controlPlan: row.controlPlan || "", controlPlanLink: row.controlPlanLink || null }),
    pfmea: JSON.stringify({ pfmea: row.pfmea || "", pfmeaLink: row.pfmeaLink || null }),
    process_name: row.processName || "",
    observations: row.observations || "",
    evidence1: JSON.stringify({
      evidence1Value: row.evidence1Value || "",
      evidence1Images: row.evidence1Images || [],
      evidence1Files: row.evidence1Files || [],
    }),
    preventive_actions: row.preventiveActions || "",
    evidence2: JSON.stringify({
      evidence2Value: row.evidence2Value || "",
      evidence2Images: row.evidence2Images || [],
      evidence2Files: row.evidence2Files || [],
    }),
    target_date_ca: row.targetDateCA || "",
    target_date_pa: row.targetDatePA || "",
    resp_units: JSON.stringify(row.respUnits || []),
    resp_depts_by_unit: JSON.stringify(row.respDeptsByUnit || {}),
    resp_staff_by_unit: JSON.stringify(row.respStaffByUnit || {}),
    responsible_user_ids: JSON.stringify(row.responsibleUserIds || []),
    status_ca: statusCA,
    status_pa: statusPA,
    verification: row.verification || "",
    created_by: actor,
    created_by_id: actorId,
  };

  if (!(await hasSqlPool())) {
    const store = readProcessAuditStore();
    const now = new Date().toISOString();
    store.ncRows.push({
      id: nextStoreId(store, "ncRows"),
      ...rowPayload,
      created_at: now,
      updated_at: now,
    });
    writeProcessAuditStore(store);
    return res.status(201).json(new ApiResponse(201, { id: rowUid, statusCA, statusPA }, "NC row created"));
  }

  await executeQuery(
    `INSERT INTO process_audit_nc_rows
     (row_uid, sheet_uid, unit, audit_date, departments, sections, line_areas,
      control_plan, pfmea, process_name, observations, evidence1, preventive_actions, evidence2,
      target_date_ca, target_date_pa, resp_units, resp_depts_by_unit, resp_staff_by_unit,
      responsible_user_ids, status_ca, status_pa, verification, created_by, created_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      rowUid,
      sheetUid,
      unit,
      auditDate,
      JSON.stringify(row.departments || []),
      JSON.stringify(row.sections || []),
      JSON.stringify(row.lineAreas || []),
      JSON.stringify({ controlPlan: row.controlPlan || "", controlPlanLink: row.controlPlanLink || null }),
      JSON.stringify({ pfmea: row.pfmea || "", pfmeaLink: row.pfmeaLink || null }),
      row.processName || "",
      row.observations || "",
      JSON.stringify({
        evidence1Value: row.evidence1Value || "",
        evidence1Images: row.evidence1Images || [],
        evidence1Files: row.evidence1Files || [],
      }),
      row.preventiveActions || "",
      JSON.stringify({
        evidence2Value: row.evidence2Value || "",
        evidence2Images: row.evidence2Images || [],
        evidence2Files: row.evidence2Files || [],
      }),
      row.targetDateCA || "",
      row.targetDatePA || "",
      JSON.stringify(row.respUnits || []),
      JSON.stringify(row.respDeptsByUnit || {}),
      JSON.stringify(row.respStaffByUnit || {}),
      JSON.stringify(row.responsibleUserIds || []),
      statusCA,
      statusPA,
      row.verification || "",
      actor,
      actorId,
    ]
  );

  return res.status(201).json(new ApiResponse(201, { id: rowUid, statusCA, statusPA }, "NC row created"));
});

const RESPONSIBLE_PERSON_ALLOWED_KEYS = new Set([
  "preventiveActions",
  "evidence2Value",
  "evidence2Images",
  "evidence2Files",
  "targetDateCA",
  "targetDatePA",
]);

export const updateNcRow = asyncHandler(async (req, res) => {
  const { rowUid } = req.params;
  const updates = req.body || {};
  const useSql = await hasSqlPool();

  let store = null;
  let rowIdx = -1;
  let existing = null;

  if (useSql) {
    const [rows] = await executeQuery("SELECT * FROM process_audit_nc_rows WHERE row_uid = ?", [rowUid]);
    if (rows.length === 0) {
      throw new ApiError("NC row not found", 404);
    }
    existing = rows[0];
  } else {
    store = readProcessAuditStore();
    rowIdx = store.ncRows.findIndex((r) => r.row_uid === rowUid);
    if (rowIdx < 0) {
      throw new ApiError("NC row not found", 404);
    }
    existing = store.ncRows[rowIdx];
  }

  const admin = isUserAdmin(req.user);
  const creator =
    (existing.created_by_id && String(existing.created_by_id) === String(req.user?.id ?? "")) ||
    (existing.created_by && norm(existing.created_by) === norm(getActorLabel(req.user)));
  const responsible = isUserResponsibleForRow(req.user, existing);

  if (!admin && !creator && !responsible) {
    throw new ApiError("You do not have permission to edit this NC row.", 403);
  }

  // Responsible Person (non-admin, non-creator) can edit ONLY Preventive Actions, Evidence2, Target Date CA & PA
  if (!admin && !creator) {
    const incomingKeys = Object.keys(updates);
    const forbidden = incomingKeys.filter((k) => !RESPONSIBLE_PERSON_ALLOWED_KEYS.has(k));
    if (forbidden.length > 0) {
      throw new ApiError(
        `Responsible Person can only edit Preventive Actions, Evidence, and Target Date (CA/PA). Forbidden: ${forbidden.join(", ")}`,
        403
      );
    }
  }

  // Only creator or admin can set Closed manually
  if ((updates.statusCA === "Closed" || updates.statusPA === "Closed") && !admin && !creator) {
    throw new ApiError("Only Admin or Sheet Creator can mark status as Closed.", 403);
  }

  const nextAuditDate = updates.auditDate !== undefined ? updates.auditDate : existing.audit_date;
  const nextTargetCA = updates.targetDateCA !== undefined ? updates.targetDateCA : existing.target_date_ca;
  const nextTargetPA = updates.targetDatePA !== undefined ? updates.targetDatePA : existing.target_date_pa;

  const rawStatusCA = updates.statusCA !== undefined ? updates.statusCA : existing.status_ca;
  const rawStatusPA = updates.statusPA !== undefined ? updates.statusPA : existing.status_pa;

  const nextStatusCA = computeNcStatus(nextAuditDate, nextTargetCA, rawStatusCA);
  const nextStatusPA = computeNcStatus(nextAuditDate, nextTargetPA, rawStatusPA);

  const curCp = parseJson(existing.control_plan, {});
  const curPf = parseJson(existing.pfmea, {});
  const curEv1 = parseJson(existing.evidence1, {});
  const curEv2 = parseJson(existing.evidence2, {});

  const updatedFields = {
    audit_date: nextAuditDate || "",
    departments: updates.departments !== undefined ? JSON.stringify(updates.departments) : existing.departments,
    sections: updates.sections !== undefined ? JSON.stringify(updates.sections) : existing.sections,
    line_areas: updates.lineAreas !== undefined ? JSON.stringify(updates.lineAreas) : existing.line_areas,
    control_plan: JSON.stringify({
      controlPlan: updates.controlPlan !== undefined ? updates.controlPlan : curCp.controlPlan || "",
      controlPlanLink: updates.controlPlanLink !== undefined ? updates.controlPlanLink : curCp.controlPlanLink || null,
    }),
    pfmea: JSON.stringify({
      pfmea: updates.pfmea !== undefined ? updates.pfmea : curPf.pfmea || "",
      pfmeaLink: updates.pfmeaLink !== undefined ? updates.pfmeaLink : curPf.pfmeaLink || null,
    }),
    process_name: updates.processName !== undefined ? updates.processName : existing.process_name,
    observations: updates.observations !== undefined ? updates.observations : existing.observations,
    evidence1: JSON.stringify({
      evidence1Value: updates.evidence1Value !== undefined ? updates.evidence1Value : curEv1.evidence1Value || "",
      evidence1Images: updates.evidence1Images !== undefined ? updates.evidence1Images : curEv1.evidence1Images || [],
      evidence1Files: updates.evidence1Files !== undefined ? updates.evidence1Files : curEv1.evidence1Files || [],
    }),
    preventive_actions: updates.preventiveActions !== undefined ? updates.preventiveActions : existing.preventive_actions,
    evidence2: JSON.stringify({
      evidence2Value: updates.evidence2Value !== undefined ? updates.evidence2Value : curEv2.evidence2Value || "",
      evidence2Images: updates.evidence2Images !== undefined ? updates.evidence2Images : curEv2.evidence2Images || [],
      evidence2Files: updates.evidence2Files !== undefined ? updates.evidence2Files : curEv2.evidence2Files || [],
    }),
    target_date_ca: nextTargetCA || "",
    target_date_pa: nextTargetPA || "",
    resp_units: updates.respUnits !== undefined ? JSON.stringify(updates.respUnits) : existing.resp_units,
    resp_depts_by_unit: updates.respDeptsByUnit !== undefined ? JSON.stringify(updates.respDeptsByUnit) : existing.resp_depts_by_unit,
    resp_staff_by_unit: updates.respStaffByUnit !== undefined ? JSON.stringify(updates.respStaffByUnit) : existing.resp_staff_by_unit,
    responsible_user_ids: updates.responsibleUserIds !== undefined ? JSON.stringify(updates.responsibleUserIds) : existing.responsible_user_ids,
    status_ca: nextStatusCA,
    status_pa: nextStatusPA,
    verification: updates.verification !== undefined ? updates.verification : existing.verification,
  };

  if (!useSql) {
    store.ncRows[rowIdx] = {
      ...existing,
      ...updatedFields,
      updated_at: new Date().toISOString(),
    };
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, { id: rowUid, statusCA: nextStatusCA, statusPA: nextStatusPA }, "NC row updated"));
  }

  await executeQuery(
    `UPDATE process_audit_nc_rows
     SET audit_date = ?,
         departments = ?,
         sections = ?,
         line_areas = ?,
         control_plan = ?,
         pfmea = ?,
         process_name = ?,
         observations = ?,
         evidence1 = ?,
         preventive_actions = ?,
         evidence2 = ?,
         target_date_ca = ?,
         target_date_pa = ?,
         resp_units = ?,
         resp_depts_by_unit = ?,
         resp_staff_by_unit = ?,
         responsible_user_ids = ?,
         status_ca = ?,
         status_pa = ?,
         verification = ?,
         updated_at = GETDATE()
     WHERE row_uid = ?`,
    [
      updatedFields.audit_date,
      updatedFields.departments,
      updatedFields.sections,
      updatedFields.line_areas,
      updatedFields.control_plan,
      updatedFields.pfmea,
      updatedFields.process_name,
      updatedFields.observations,
      updatedFields.evidence1,
      updatedFields.preventive_actions,
      updatedFields.evidence2,
      updatedFields.target_date_ca,
      updatedFields.target_date_pa,
      updatedFields.resp_units,
      updatedFields.resp_depts_by_unit,
      updatedFields.resp_staff_by_unit,
      updatedFields.responsible_user_ids,
      updatedFields.status_ca,
      updatedFields.status_pa,
      updatedFields.verification,
      rowUid,
    ]
  );

  return res.status(200).json(new ApiResponse(200, { id: rowUid, statusCA: nextStatusCA, statusPA: nextStatusPA }, "NC row updated"));
});

export const deleteNcRow = asyncHandler(async (req, res) => {
  const { rowUid } = req.params;
  const useSql = await hasSqlPool();
  let store = null;
  let rowIdx = -1;
  let existing = null;

  if (useSql) {
    const [rows] = await executeQuery("SELECT * FROM process_audit_nc_rows WHERE row_uid = ?", [rowUid]);
    if (rows.length === 0) {
      throw new ApiError("NC row not found", 404);
    }
    existing = rows[0];
  } else {
    store = readProcessAuditStore();
    rowIdx = store.ncRows.findIndex((r) => r.row_uid === rowUid);
    if (rowIdx < 0) {
      throw new ApiError("NC row not found", 404);
    }
    existing = store.ncRows[rowIdx];
  }

  const admin = isUserAdmin(req.user);
  const creator =
    (existing.created_by_id && String(existing.created_by_id) === String(req.user?.id ?? "")) ||
    (existing.created_by && norm(existing.created_by) === norm(getActorLabel(req.user)));

  if (!admin && !creator) {
    throw new ApiError("Only Admin or Sheet Creator can delete NC rows.", 403);
  }

  if (!useSql) {
    store.ncRows.splice(rowIdx, 1);
    writeProcessAuditStore(store);
    return res.status(200).json(new ApiResponse(200, { id: rowUid }, "NC row deleted"));
  }

  await executeQuery("DELETE FROM process_audit_nc_rows WHERE row_uid = ?", [rowUid]);
  return res.status(200).json(new ApiResponse(200, { id: rowUid }, "NC row deleted"));
});
