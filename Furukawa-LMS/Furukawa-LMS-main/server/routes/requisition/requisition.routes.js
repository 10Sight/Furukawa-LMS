import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { saveToLocal, deleteFromLocal } from '../../utils/fileStorage.util.js';
import { query } from '../../db/requisition/db.js';
import { poolPromise } from '../../db/connectDB.js';
import { executeQuery } from '../../db/mssqlHelper.js';
import plantRoutes from './plantRoutes.js';
import generalTestRoutes from './generalTestRoutes.js';
import eventTestRoutes from './eventTestRoutes.js';
import machineLabRoutes from './machineLabRoutes.js';
import sendMail from '../../utils/mail.util.js';
import { listLocalAdminEmails, readLocalUsersStore } from '../../db/localUserStore.js';
import { readSystemSettingsStore } from '../../db/systemSettingsStore.js';
import {
  updateLocalRequisition,
  listLocalTestingMethods,
  createLocalTestingMethod,
  updateLocalTestingMethod,
  deleteLocalTestingMethod,
  listLocalSupplierTestReports,
  createLocalSupplierTestReport,
  updateLocalSupplierTestReport,
  deleteLocalSupplierTestReport,
} from '../../db/requisition/requisitionLocalStore.js';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Loads synced SDP sections snapshot from disk when central MSSQL is offline.
 * Prefers snapshots whose sections carry valid departmentId/departmentName links,
 * and enriches runtime sections from persistence store when needed.
 */
function loadCachedSdpSections() {
  const candidates = [
    path.resolve(__dirname, '../../db/pdca/pdca_persistence_store.json'),
    path.resolve(__dirname, '../../db/pdca/pdca_runtime_store.json'),
  ];

  const metaByKey = new Map();
  let bestSections = [];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const secs = Array.isArray(parsed?.sections) ? parsed.sections : [];
      if (secs.length === 0) continue;

      for (const s of secs) {
        if (s?.departmentId && s?.departmentName) {
          const idKey = s.id !== undefined && s.id !== null ? `id:${s.id}` : '';
          const nameKey = s.name ? `name:${String(s.name).trim().toLowerCase()}` : '';
          const info = { departmentId: s.departmentId, departmentName: String(s.departmentName).trim() };
          if (idKey && !metaByKey.has(idKey)) metaByKey.set(idKey, info);
          if (nameKey && !metaByKey.has(nameKey)) metaByKey.set(nameKey, info);
        }
      }

      const hasDeptLinks = secs.some((s) => s?.departmentId && s?.departmentName);
      if (hasDeptLinks && bestSections.length === 0) {
        bestSections = secs;
      } else if (bestSections.length === 0) {
        bestSections = secs;
      }
    } catch {
      // Try next snapshot candidate
    }
  }

  return bestSections.map((sec) => {
    if (sec?.departmentId && sec?.departmentName) return sec;
    const idKey = sec?.id !== undefined && sec?.id !== null ? `id:${sec.id}` : '';
    const nameKey = sec?.name ? `name:${String(sec.name).trim().toLowerCase()}` : '';
    const linked = (idKey && metaByKey.get(idKey)) || (nameKey && metaByKey.get(nameKey));
    return linked ? { ...sec, ...linked } : sec;
  });
}

// Fetch active Departments from the SDP database (with cached DB snapshot fallback when offline)
router.get('/departments', async (req, res) => {
  try {
    const pool = await poolPromise;
    if (pool) {
      try {
        const [rows] = await executeQuery(
          'SELECT id, name, uniCode FROM departments WHERE (isDeleted IS NULL OR isDeleted = 0) ORDER BY name ASC'
        );
        if (Array.isArray(rows) && rows.length > 0) {
          const normalized = rows
            .map((r) => ({
              id: r.id,
              name: String(r.name || '').trim(),
              uniCode: r.uniCode || '',
            }))
            .filter((r) => r.name);
          return res.json({ success: true, data: normalized });
        }
      } catch (dbErr) {
        console.warn('[Requisition Departments] Live MSSQL query failed, falling back to cached snapshot:', dbErr.message);
      }
    }

    const cachedSections = loadCachedSdpSections();
    const deptMap = new Map();
    for (const sec of cachedSections) {
      if (sec.departmentId && sec.departmentName && !deptMap.has(sec.departmentId)) {
        deptMap.set(sec.departmentId, {
          id: sec.departmentId,
          name: String(sec.departmentName).trim(),
        });
      }
    }
    const departments = Array.from(deptMap.values()).sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      success: true,
      data: departments,
    });
  } catch (error) {
    console.error('[Requisition Departments Error]:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve departments.', error: error.message });
  }
});

// Fetch active Sections from the SDP database (optionally filtered by departmentId, with cached DB snapshot fallback)
router.get('/sections', async (req, res) => {
  try {
    const { departmentId } = req.query;
    const hasDeptFilter = departmentId && departmentId !== 'ALL' && departmentId !== 'undefined' && departmentId !== 'null';
    const parsedDeptId = hasDeptFilter ? Number(departmentId) : null;

    const pool = await poolPromise;
    if (pool) {
      try {
        let sql = `
          SELECT s.id, s.name, s.uniCode, s.departmentId, d.name AS departmentName
          FROM [sections] s
          LEFT JOIN departments d ON s.departmentId = d.id
          WHERE (s.isActive = 1 OR s.isActive IS NULL)
        `;
        const params = [];

        if (Number.isInteger(parsedDeptId) && parsedDeptId > 0) {
          sql += ' AND s.departmentId = ?';
          params.push(parsedDeptId);
        }

        sql += ' ORDER BY s.name ASC';

        const [rows] = await executeQuery(sql, params);
        if (Array.isArray(rows) && rows.length > 0) {
          const normalized = rows
            .map((r) => ({
              id: r.id,
              name: String(r.name || '').trim(),
              uniCode: r.uniCode || '',
              departmentId: r.departmentId,
              departmentName: String(r.departmentName || '').trim(),
            }))
            .filter((r) => r.name);
          return res.json({ success: true, data: normalized });
        }
      } catch (dbErr) {
        console.warn('[Requisition Sections] Live MSSQL query failed, falling back to cached snapshot:', dbErr.message);
      }
    }

    const cachedSections = loadCachedSdpSections();
    const sections = cachedSections
      .filter((sec) => !Number.isInteger(parsedDeptId) || parsedDeptId <= 0 || Number(sec.departmentId) === parsedDeptId)
      .map((sec) => ({
        id: sec.id,
        name: String(sec.name || '').trim(),
        uniCode: sec.uniCode || '',
        departmentId: sec.departmentId,
        departmentName: String(sec.departmentName || '').trim(),
      }))
      .filter((sec) => sec.name)
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      success: true,
      data: sections,
    });
  } catch (error) {
    console.error('[Requisition Sections Error]:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve sections.', error: error.message });
  }
});

router.get('/dashboard/overview', async (req, res) => {
  try {
    const plantParam = req.query.plant || 'Bawal';
    let plants = [];
    try {
      const plantsRes = await query('SELECT * FROM plants WHERE is_active = 1 ORDER BY is_default DESC, name ASC;');
      plants = plantsRes.recordset || [];
    } catch (e) {
      console.warn('[Requisition Overview] Plants query fallback:', e.message);
    }
    const defaultPlant = plants.find((p) => p.is_default) || plants[0] || null;
    let genCount = 0;
    let evtCount = 0;
    try {
      const genCountRes = await query(`
        SELECT COUNT(*) AS total
        FROM general_test_requisitions g
        INNER JOIN plants p ON g.plant_id = p.id
        WHERE @plantParam = 'All Units' OR p.name = @plantParam;
      `, { plantParam });
      genCount = genCountRes.recordset[0]?.total || 0;

      const evtCountRes = await query(`
        SELECT COUNT(*) AS total
        FROM event_test_requisitions e
        INNER JOIN plants p ON e.plant_id = p.id
        WHERE @plantParam = 'All Units' OR p.name = @plantParam;
      `, { plantParam });
      evtCount = evtCountRes.recordset[0]?.total || 0;
    } catch (e) { }

    res.json({
      success: true,
      selectedPlant: plantParam,
      defaultPlant: defaultPlant ? defaultPlant.name : 'Bawal',
      defaultRequisitionType: defaultPlant ? defaultPlant.default_requisition_type : 'General Test Requisition',
      plants,
      metrics: {
        generalTestRequisitionsCount: genCount,
        eventTestRequisitionsCount: evtCount,
        total: genCount + evtCount,
      },
    });
  } catch (error) {
    console.error('[Requisition Dashboard Overview Error]:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve dashboard overview.', error: error.message });
  }
});

const escapeHtml = (val = '') =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const resolveAdminEmails = async () => {
  const emailSet = new Set();
  const pool = await poolPromise;
  if (pool) {
    try {
      const [rows] = await executeQuery(
        "SELECT email FROM users WHERE (isDeleted = 0 OR isDeleted IS NULL) AND (isAdmin = 1 OR role IN ('ADMIN', 'SUPERADMIN')) AND email IS NOT NULL AND LTRIM(RTRIM(email)) <> ''"
      );
      (rows || []).forEach((r) => {
        if (r?.email) emailSet.add(String(r.email).trim().toLowerCase());
      });
    } catch (err) {
      console.warn('[Requisition Admin Recipients] SQL query failed:', err.message);
    }
  }
  listLocalAdminEmails().forEach((em) => emailSet.add(em));

  const settings = readSystemSettingsStore();
  if (settings?.fromEmail) emailSet.add(String(settings.fromEmail).trim().toLowerCase());
  if (emailSet.size === 0 && settings?.adminEmail) {
    emailSet.add(String(settings.adminEmail).trim().toLowerCase());
  }
  return Array.from(emailSet);
};

// Fetch active Admin recipient email(s) for requisition submissions/emails
router.get('/admin-recipients', async (req, res) => {
  try {
    const emails = await resolveAdminEmails();
    res.json({ success: true, data: emails });
  } catch (error) {
    console.error('[Requisition Admin Recipients Error]:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve admin recipients.', error: error.message });
  }
});

// Fetch active CMS/LMS user names for Received By Name dropdown
router.get('/receiver-names', async (req, res) => {
  try {
    const names = new Set();
    const pool = await poolPromise;
    if (pool) {
      try {
        const [rows] = await executeQuery(
          "SELECT fullName, userName FROM users WHERE (isDeleted = 0 OR isDeleted IS NULL) AND (fullName IS NOT NULL OR userName IS NOT NULL)"
        );
        (rows || []).forEach((r) => {
          const val = String(r?.fullName || r?.userName || '').trim();
          if (val) names.add(val);
        });
      } catch (dbErr) {
        console.warn('[Requisition Receiver Names] SQL query failed:', dbErr.message);
      }
    }
    const localUsers = readLocalUsersStore()?.users || [];
    localUsers
      .filter((u) => !u?.isDeleted)
      .forEach((u) => {
        const val = String(u?.fullName || u?.name || u?.userName || '').trim();
        if (val) names.add(val);
      });

    ['Rakesh Sharma', 'Amit Kumar', 'Pankaj Kumar', 'Joy Dastidar'].forEach((n) => names.add(n));
    res.json({ success: true, data: Array.from(names).sort((a, b) => a.localeCompare(b)) });
  } catch (error) {
    console.error('[Requisition Receiver Names Error]:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve receiver names.', error: error.message });
  }
});

// Send formatted checksheet email to Admin / chosen recipients
router.post('/send-email', async (req, res) => {
  try {
    const {
      requisitionId,
      requisitionType = 'General Test Requisition',
      to,
      cc = '',
      subject,
      note = '',
      topic = 'Q.A. LAB REQUISITION',
      unit = 'Bawal',
      department = '',
      section = '',
      submittedBy = 'Authorized User',
      submittedById = '',
      formData = {},
      rows = [],
    } = req.body || {};

    let recipients = Array.isArray(to)
      ? to
      : String(to || '')
          .split(/[,;\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);

    if (recipients.length === 0) {
      recipients = await resolveAdminEmails();
    }

    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Recipient email address is required.',
      });
    }

    const emailSubject =
      (subject && String(subject).trim()) ||
      `[${requisitionType}] ${topic} (${unit})`;

    const settings = readSystemSettingsStore();
    const appUrl = (settings?.appUrl || 'http://localhost:5173').replace(/\/$/, '');
    const sheetLink = requisitionId ? `${appUrl}/cms/requisition/topic/${encodeURIComponent(requisitionId)}` : `${appUrl}/cms/requisition`;

    const isEvent = requisitionType === 'Event Test Requisition';
    const col1Label = isEvent ? 'Required Test' : 'Characteristics';
    const col2Label = isEvent ? 'Standard Name' : 'Specified';

    const tableRowsHtml = (Array.isArray(rows) ? rows : [])
      .map((r, idx) => `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;">${escapeHtml(r.sNo || idx + 1)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(isEvent ? (r.requiredTest || '') : (r.characteristics || ''))}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(isEvent ? (r.standardName || '') : (r.specified || ''))}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.actual || '')}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.status || '')}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.machineName || '')}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.remarks || '')}</td>
        </tr>
      `)
      .join('');

    const htmlBody = `
      <div style="font-family:Arial,sans-serif;max-width:780px;margin:0 auto;color:#0f172a;">
        <div style="background:#1e3a8a;color:#ffffff;padding:16px 20px;border-radius:8px 8px 0 0;">
          <h2 style="margin:0;font-size:18px;">${escapeHtml(requisitionType)}</h2>
          <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">Submitted to Admin for Review — ${escapeHtml(topic)}</p>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:none;padding:18px 20px;border-radius:0 0 8px 8px;background:#ffffff;">
          ${note ? `<p style="background:#f8fafc;border-left:4px solid #2563eb;padding:10px 12px;margin:0 0 14px;font-size:13px;"><strong>Message:</strong> ${escapeHtml(note)}</p>` : ''}
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
            <tr>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Requisition Name</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(topic)}</td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Unit / Plant</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(unit)}</td>
            </tr>
            <tr>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Department</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(department || formData.deptt || '-')}</td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Section</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(section || '-')}</td>
            </tr>
            <tr>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Part Name / No</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(formData.partName || '-')} / ${escapeHtml(formData.partNo || '-')}</td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Project / Lot No</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(formData.projectName || '-')} / ${escapeHtml(formData.lotNo || '-')}</td>
            </tr>
            <tr>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Submitted By</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(submittedBy)}${submittedById ? ` (${escapeHtml(submittedById)})` : ''}</td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;"><strong>Approval Status</strong></td>
              <td style="padding:5px 8px;border:1px solid #e2e8f0;">${escapeHtml(formData.approvalStatus || 'Pending')}</td>
            </tr>
          </table>
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">S.No</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(col1Label)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(col2Label)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">Actual</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">Status</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">Machine Name</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;">Remarks</th>
              </tr>
            </thead>
            <tbody>${tableRowsHtml}</tbody>
          </table>
          <p style="margin:12px 0 0;font-size:13px;">
            <a href="${escapeHtml(sheetLink)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:9px 16px;border-radius:6px;font-weight:bold;">Open Checksheet in Admin Portal</a>
          </p>
        </div>
      </div>
    `;

    const mailResult = await sendMail(recipients.join(', '), emailSubject, htmlBody, [], cc);

    if (requisitionId && !(await poolPromise)) {
      const typeKey = isEvent ? 'event' : 'general';
      updateLocalRequisition(typeKey, requisitionId, {
        requisitionName: topic,
        topic,
        department: department || formData.deptt || '',
        section,
        plantName: unit,
        submittedToAdmin: true,
        submittedBy,
        submittedById,
        submittedAt: new Date().toISOString(),
        emailedTo: recipients.join(', '),
        emailedAt: new Date().toISOString(),
        formData,
        rows,
      });
    }

    res.json({
      success: true,
      message: `Checksheet emailed to ${recipients.join(', ')} and routed to Admin.`,
      data: {
        recipients,
        messageId: mailResult?.messageId || null,
        response: mailResult?.response || null,
      },
    });
  } catch (error) {
    console.error('[Requisition Send Email Error]:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to send checksheet email.',
    });
  }
});

// =========================================================================
// QA-LAB DOCUMENT UPLOAD (IMAGE, PDF, EXCEL, PPT ONLY; MAX 200 MB)
// =========================================================================
const QA_LAB_MAX_FILE_BYTES = 200 * 1024 * 1024;
const qaLabTempDir = path.join(process.cwd(), 'uploads', 'tmp');

const qaLabStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(qaLabTempDir)) {
      fs.mkdirSync(qaLabTempDir, { recursive: true });
    }
    cb(null, qaLabTempDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname || '')}`);
  },
});

function detectQaLabFormat(file) {
  const mime = String(file?.mimetype || '').toLowerCase();
  const ext = path.extname(file?.originalname || '').toLowerCase();
  if (mime.startsWith('video/') || /\.(mp4|webm|ogg|mov|mkv|avi|wmv|flv)$/i.test(ext)) {
    return null;
  }
  if (mime === 'application/pdf' || ext === '.pdf') return 'PDF';
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|svg)$/i.test(ext)) return 'IMAGE';
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv' ||
    /\.(xlsx?|csv)$/i.test(ext)
  ) {
    return 'EXCEL';
  }
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    /\.(pptx?)$/i.test(ext)
  ) {
    return 'PPT';
  }
  return null;
}

const qaLabUpload = multer({
  storage: qaLabStorage,
  limits: { fileSize: QA_LAB_MAX_FILE_BYTES },
  fileFilter: (req, file, cb) => {
    const fmt = detectQaLabFormat(file);
    if (!fmt) {
      return cb(new Error('Only Image, PDF, Excel, and PPT files are allowed (videos are not permitted).'), false);
    }
    cb(null, true);
  },
});

router.post('/upload', (req, res) => {
  qaLabUpload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      const isTooLarge = uploadErr.code === 'LIMIT_FILE_SIZE';
      return res.status(400).json({
        success: false,
        message: isTooLarge
          ? 'File exceeds maximum allowed limit of 200 MB.'
          : (uploadErr.message || 'File upload failed.'),
      });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file selected.' });
    }
    try {
      const format = detectQaLabFormat(req.file) || 'PDF';
      const saved = await saveToLocal(req.file, 'requisition');
      if (!saved.success) {
        return res.status(500).json({ success: false, message: saved.error || 'Failed to save uploaded file.' });
      }
      return res.json({
        success: true,
        data: {
          url: saved.url,
          fileName: saved.fileName || req.file.originalname,
          fileSize: saved.size || req.file.size,
          format,
          mimeType: req.file.mimetype || '',
          uploadingDate: new Date().toISOString(),
        },
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message || 'Failed to store uploaded file.' });
    }
  });
});

// Permanently delete a directly uploaded checksheet attachment inside /uploads/requisition/
router.delete('/attachment', async (req, res) => {
  try {
    const fileUrl = String(req.body?.fileUrl || req.query?.fileUrl || '').trim();
    if (!fileUrl) {
      return res.status(400).json({ success: false, message: 'Attachment fileUrl is required.' });
    }
    if (!fileUrl.startsWith('/uploads/requisition/') || fileUrl.includes('..')) {
      return res.status(400).json({ success: false, message: 'Invalid attachment URL.' });
    }

    const uploadsRoot = path.resolve(process.cwd(), 'uploads', 'requisition');
    const resolvedTarget = path.resolve(process.cwd(), fileUrl.replace(/^\/+/, ''));
    if (!resolvedTarget.startsWith(uploadsRoot + path.sep)) {
      return res.status(400).json({ success: false, message: 'Invalid attachment path.' });
    }

    const ok = await deleteFromLocal(fileUrl);
    return res.json({
      success: Boolean(ok),
      message: ok ? 'Attachment deleted permanently.' : 'Failed to delete attachment file.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to permanently delete attachment.',
    });
  }
});

// =========================================================================
// TESTING METHODS CRUD
// =========================================================================
router.get('/testing-methods', (req, res) => {
  try {
    const items = listLocalTestingMethods({
      plant: req.query.plant,
      search: req.query.search,
    });
    res.json({ success: true, count: items.length, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load testing methods.', error: error.message });
  }
});

router.post('/testing-methods', (req, res) => {
  try {
    const body = req.body || {};
    const title = body.name || body.methodName || body.fileName;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Testing method name or file is required.' });
    }
    const created = createLocalTestingMethod(body);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create testing method.', error: error.message });
  }
});

router.put('/testing-methods/:id', (req, res) => {
  try {
    const updated = updateLocalTestingMethod(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Testing method not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update testing method.', error: error.message });
  }
});

router.delete('/testing-methods/:id', async (req, res) => {
  try {
    const existing = listLocalTestingMethods().find((r) => String(r.id) === String(req.params.id));
    const ok = deleteLocalTestingMethod(req.params.id);
    if (!ok) {
      return res.status(404).json({ success: false, message: 'Testing method not found.' });
    }
    if (existing?.fileUrl) {
      await deleteFromLocal(existing.fileUrl);
    }
    res.json({ success: true, message: 'Testing method deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete testing method.', error: error.message });
  }
});

// =========================================================================
// SUPPLIER TEST REPORTS CRUD
// =========================================================================
router.get('/supplier-test-reports', (req, res) => {
  try {
    const items = listLocalSupplierTestReports({
      plant: req.query.plant,
      search: req.query.search,
    });
    res.json({ success: true, count: items.length, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load supplier test reports.', error: error.message });
  }
});

router.post('/supplier-test-reports', (req, res) => {
  try {
    const body = req.body || {};
    const title = body.name || body.reportNo || body.supplierName || body.fileName;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Supplier test report name or file is required.' });
    }
    const created = createLocalSupplierTestReport(body);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create supplier test report.', error: error.message });
  }
});

router.put('/supplier-test-reports/:id', (req, res) => {
  try {
    const updated = updateLocalSupplierTestReport(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Supplier test report not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update supplier test report.', error: error.message });
  }
});

router.delete('/supplier-test-reports/:id', async (req, res) => {
  try {
    const existing = listLocalSupplierTestReports().find((r) => String(r.id) === String(req.params.id));
    const ok = deleteLocalSupplierTestReport(req.params.id);
    if (!ok) {
      return res.status(404).json({ success: false, message: 'Supplier test report not found.' });
    }
    if (existing?.fileUrl) {
      await deleteFromLocal(existing.fileUrl);
    }
    res.json({ success: true, message: 'Supplier test report deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete supplier test report.', error: error.message });
  }
});

router.use('/plants', plantRoutes);
router.use('/machine-lab', machineLabRoutes);
router.use('/general-tests', generalTestRoutes);
router.use('/general-test-requisitions', generalTestRoutes);
router.use('/requisitions/general', generalTestRoutes);
router.use('/event-tests', eventTestRoutes);

export default router;
