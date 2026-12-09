import { executeQuery } from "../db/mssqlHelper.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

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

  const [docRows] = await executeQuery(docSql, docParams);
  const [archRows] = await executeQuery(archSql, archParams);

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

  const [rows] = await executeQuery(sql, params);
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

export const approveRevision = asyncHandler(async (req, res) => {
  if (!isUserAdmin(req.user)) {
    throw new ApiError("Only Admin can approve Process Audit revisions.", 403);
  }

  const { id } = req.params;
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

  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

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
    await executeQuery(
      `UPDATE process_audit_check_sheets
       SET approval_status = 'Approved', updated_at = GETDATE()
       WHERE sheet_uid = ?`,
      [rev.source_doc_key]
    );
  }

  return res.status(200).json(new ApiResponse(200, { id: rev.id, rev_uid: rev.rev_uid, status: "Approved" }, "Revision approved and live sheet updated"));
});

export const rejectRevision = asyncHandler(async (req, res) => {
  if (!isUserAdmin(req.user)) {
    throw new ApiError("Only Admin can reject Process Audit revisions.", 403);
  }

  const { id } = req.params;
  const { reason = "" } = req.body;
  if (!String(reason).trim()) {
    throw new ApiError("Rejection reason is required", 400);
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

  const actor = getActorLabel(req.user);
  const actorId = String(req.user?.id ?? req.user?._id ?? "");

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
  let sql = "SELECT * FROM process_audit_check_sheets WHERE 1=1";
  const params = [];
  if (unit) {
    sql += " AND unit = ?";
    params.push(unit);
  }
  sql += " ORDER BY created_at DESC";
  const [rows] = await executeQuery(sql, params);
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
    title,
    code,
    revNo,
    department,
    manufacturingProcessModel,
    controlPlan,
    auditorName,
    sheetData,
  } = req.body;

  const [existing] = await executeQuery("SELECT * FROM process_audit_check_sheets WHERE sheet_uid = ?", [sheetUid]);
  if (existing.length === 0) {
    throw new ApiError("Check sheet not found", 404);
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
  const [rows] = await executeQuery(sql, params);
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
  let sql = `SELECT sheet_uid, unit, title, code, manufacturing_process_model, control_plan, auditor_name, submitted_at, approval_status, sheet_data
             FROM process_audit_check_sheets
             WHERE submitted_at IS NOT NULL`;
  const params = [];
  if (unit) {
    sql += " AND unit = ?";
    params.push(unit);
  }
  sql += " ORDER BY submitted_at DESC";

  const [rows] = await executeQuery(sql, params);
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
  const [rows] = await executeQuery(sql, params);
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

  await executeQuery(
    `INSERT INTO process_audit_nc_sheets (sheet_uid, unit, year, month_idx, title, sheet_date, created_by, created_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [uid, unit, Number(year), Number(monthIdx), title, sheetDate, actor, actorId]
  );

  const [created] = await executeQuery("SELECT * FROM process_audit_nc_sheets WHERE sheet_uid = ?", [uid]);
  return res.status(201).json(new ApiResponse(201, created[0], "NC sheet created"));
});

export const getNcRows = asyncHandler(async (req, res) => {
  const { sheetUid, unit } = req.query;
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
  const [rows] = await executeQuery(sql, params);

  const formatted = rows.map((r) => {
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

  const [rows] = await executeQuery("SELECT * FROM process_audit_nc_rows WHERE row_uid = ?", [rowUid]);
  if (rows.length === 0) {
    throw new ApiError("NC row not found", 404);
  }
  const existing = rows[0];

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
      nextAuditDate || "",
      updates.departments !== undefined ? JSON.stringify(updates.departments) : existing.departments,
      updates.sections !== undefined ? JSON.stringify(updates.sections) : existing.sections,
      updates.lineAreas !== undefined ? JSON.stringify(updates.lineAreas) : existing.line_areas,
      JSON.stringify({
        controlPlan: updates.controlPlan !== undefined ? updates.controlPlan : curCp.controlPlan || "",
        controlPlanLink: updates.controlPlanLink !== undefined ? updates.controlPlanLink : curCp.controlPlanLink || null,
      }),
      JSON.stringify({
        pfmea: updates.pfmea !== undefined ? updates.pfmea : curPf.pfmea || "",
        pfmeaLink: updates.pfmeaLink !== undefined ? updates.pfmeaLink : curPf.pfmeaLink || null,
      }),
      updates.processName !== undefined ? updates.processName : existing.process_name,
      updates.observations !== undefined ? updates.observations : existing.observations,
      JSON.stringify({
        evidence1Value: updates.evidence1Value !== undefined ? updates.evidence1Value : curEv1.evidence1Value || "",
        evidence1Images: updates.evidence1Images !== undefined ? updates.evidence1Images : curEv1.evidence1Images || [],
        evidence1Files: updates.evidence1Files !== undefined ? updates.evidence1Files : curEv1.evidence1Files || [],
      }),
      updates.preventiveActions !== undefined ? updates.preventiveActions : existing.preventive_actions,
      JSON.stringify({
        evidence2Value: updates.evidence2Value !== undefined ? updates.evidence2Value : curEv2.evidence2Value || "",
        evidence2Images: updates.evidence2Images !== undefined ? updates.evidence2Images : curEv2.evidence2Images || [],
        evidence2Files: updates.evidence2Files !== undefined ? updates.evidence2Files : curEv2.evidence2Files || [],
      }),
      nextTargetCA || "",
      nextTargetPA || "",
      updates.respUnits !== undefined ? JSON.stringify(updates.respUnits) : existing.resp_units,
      updates.respDeptsByUnit !== undefined ? JSON.stringify(updates.respDeptsByUnit) : existing.resp_depts_by_unit,
      updates.respStaffByUnit !== undefined ? JSON.stringify(updates.respStaffByUnit) : existing.resp_staff_by_unit,
      updates.responsibleUserIds !== undefined ? JSON.stringify(updates.responsibleUserIds) : existing.responsible_user_ids,
      nextStatusCA,
      nextStatusPA,
      updates.verification !== undefined ? updates.verification : existing.verification,
      rowUid,
    ]
  );

  return res.status(200).json(new ApiResponse(200, { id: rowUid, statusCA: nextStatusCA, statusPA: nextStatusPA }, "NC row updated"));
});

export const deleteNcRow = asyncHandler(async (req, res) => {
  const { rowUid } = req.params;
  const [rows] = await executeQuery("SELECT * FROM process_audit_nc_rows WHERE row_uid = ?", [rowUid]);
  if (rows.length === 0) {
    throw new ApiError("NC row not found", 404);
  }
  const existing = rows[0];
  const admin = isUserAdmin(req.user);
  const creator =
    (existing.created_by_id && String(existing.created_by_id) === String(req.user?.id ?? "")) ||
    (existing.created_by && norm(existing.created_by) === norm(getActorLabel(req.user)));

  if (!admin && !creator) {
    throw new ApiError("Only Admin or Sheet Creator can delete NC rows.", 403);
  }

  await executeQuery("DELETE FROM process_audit_nc_rows WHERE row_uid = ?", [rowUid]);
  return res.status(200).json(new ApiResponse(200, { id: rowUid }, "NC row deleted"));
});
