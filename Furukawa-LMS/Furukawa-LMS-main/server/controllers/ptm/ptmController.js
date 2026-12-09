import { executeQuery } from '../../db/mssqlHelper.js';
import { pool } from '../../db/connectDB.js';
import PTMModel from '../../models/ptm/ptm.model.js';
import { isUserAdmin } from '../../utils/ptm/authCheck.js';

const projectSummaryRows = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row && typeof row === 'object')
    .map((row) => ({
      id: row.id,
      status: row.status,
      activity: row.activity,
      deliverable: row.deliverable,
      reqName: row.reqName,
      phaseName: row.phaseName,
      departments: row.departments,
      staffEmployees: row.staffEmployees,
      staffName: row.staffName,
      staffEmployee: row.staffEmployee,
      staffId: row.staffId,
      staffCode: row.staffCode,
      empCode: row.empCode,
      pic: row.pic,
      picCode: row.picCode,
      responsiblePerson: row.responsiblePerson,
      employeeId: row.employeeId,
      unit: row.unit,
    }));
};

const sheetSummaryCache = new Map();

export async function getAllPTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const [[rows], [sheetMetaRows]] = await Promise.all([
      executeQuery('SELECT * FROM dbo.ptm_items WHERE (is_deleted = 0 OR is_deleted IS NULL) ORDER BY created_at DESC'),
      executeQuery("SELECT sheet_key, updated_at, LEN(rows_data) AS rows_len, header_info FROM dbo.ptm_sheets WHERE sheet_key LIKE 'item_%'")
    ]);

    const staleKeys = [];
    const sheetMap = new Map();

    for (const s of sheetMetaRows) {
      const updatedMs = s.updated_at ? new Date(s.updated_at).getTime() : 0;
      const rowsLen = Number(s.rows_len || 0);
      let parsedHeader = null;
      try {
        if (s.header_info) parsedHeader = JSON.parse(s.header_info);
      } catch { }

      const cached = sheetSummaryCache.get(s.sheet_key);
      if (cached && cached.updatedMs === updatedMs && cached.rowsLen === rowsLen) {
        sheetMap.set(s.sheet_key, { headerInfo: parsedHeader, rows: cached.rows });
      } else {
        staleKeys.push({ sheetKey: s.sheet_key, updatedMs, rowsLen, headerInfo: parsedHeader });
      }
    }

    if (staleKeys.length > 0) {
      const placeholders = staleKeys.map(() => '?').join(', ');
      const [staleDataRows] = await executeQuery(
        `SELECT sheet_key, rows_data FROM dbo.ptm_sheets WHERE sheet_key IN (${placeholders})`,
        staleKeys.map((k) => k.sheetKey)
      );
      const dataByKey = new Map((staleDataRows || []).map((r) => [r.sheet_key, r.rows_data]));

      for (const meta of staleKeys) {
        let parsedRows = [];
        const rawRows = dataByKey.get(meta.sheetKey);
        try {
          if (rawRows) parsedRows = projectSummaryRows(JSON.parse(rawRows));
        } catch { }
        sheetSummaryCache.set(meta.sheetKey, {
          updatedMs: meta.updatedMs,
          rowsLen: meta.rowsLen,
          rows: parsedRows,
        });
        sheetMap.set(meta.sheetKey, { headerInfo: meta.headerInfo, rows: parsedRows });
      }
    }

    const items = rows.map((r) => {
      const sheetData = sheetMap.get(`item_${r.id}`) || { headerInfo: null, rows: [] };
      const headerInfo = sheetData.headerInfo || {};
      return {
        id: r.id,
        topic: r.topic,
        description: r.description,
        plant: r.plant,
        scope: r.scope,
        department: r.department,
        date: r.date,
        time: r.time,
        projectLeader: headerInfo.projectLeader || '',
        projectLeaders: Array.isArray(headerInfo.projectLeaders) ? headerInfo.projectLeaders : [],
        sheet: {
          headerInfo,
          rows: sheetData.rows,
        },
        createdBy: {
          name: r.owner_name,
          code: r.owner_code,
          avatarBg: r.avatar_bg || 'bg-blue-100 text-blue-700',
          initials: r.initials || 'NA',
        },
        isBlankPTM: Boolean(r.is_blank_ptm),
        isSelf: Boolean(r.is_self),
      };
    });
    return res.json({ success: true, data: items });
  } catch (error) {
    console.error('Error fetching PTM items:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch PTM items' });
  }
}

export async function createPTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const {
      id,
      topic,
      description = '',
      plant = 'Bawal',
      scope = 'Company',
      department = '',
      date = '',
      time = '',
      createdBy = {},
      isBlankPTM = true,
      isSelf = false,
    } = req.body;

    const itemId = id || `PTM-${plant === 'Gujrat' ? 'GJ' : 'BW'}-${Math.floor(100 + Math.random() * 900)}`;
    const ownerName = createdBy.name || '';
    const ownerCode = createdBy.code || '';
    const avatarBg = createdBy.avatarBg || 'bg-blue-100 text-blue-700';
    const initials = createdBy.initials || 'NA';

    await executeQuery(
      `INSERT INTO dbo.ptm_items (id, topic, description, plant, scope, department, date, time, owner_name, owner_code, avatar_bg, initials, is_blank_ptm, is_self)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itemId,
        topic,
        description,
        plant,
        scope,
        department,
        date,
        time,
        ownerName,
        ownerCode,
        avatarBg,
        initials,
        isBlankPTM ? 1 : 0,
        isSelf ? 1 : 0,
      ]
    );

    const createdItem = {
      id: itemId,
      topic,
      description,
      plant,
      scope,
      department,
      date,
      time,
      createdBy: {
        name: ownerName,
        code: ownerCode,
        avatarBg,
        initials,
      },
      isBlankPTM,
      isSelf,
    };

    return res.status(201).json({ success: true, data: createdItem });
  } catch (error) {
    console.error('Error creating PTM item:', error);
    return res.status(500).json({ success: false, message: 'Failed to create PTM item' });
  }
}

export async function updatePTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { id } = req.params;
    const {
      topic,
      description = '',
      plant = 'Bawal',
      scope = 'Company',
      department = '',
      date = '',
      time = '',
      createdBy = {},
      isSelf = false,
    } = req.body;

    const ownerName = createdBy.name || '';
    const ownerCode = createdBy.code || '';
    const avatarBg = createdBy.avatarBg || 'bg-blue-100 text-blue-700';
    const initials = createdBy.initials || 'NA';

    await executeQuery(
      `UPDATE dbo.ptm_items
       SET topic = ?, description = ?, plant = ?, scope = ?, department = ?, date = ?, time = ?,
           owner_name = ?, owner_code = ?, avatar_bg = ?, initials = ?, is_self = ?, updated_at = GETDATE()
       WHERE id = ?`,
      [
        topic,
        description,
        plant,
        scope,
        department,
        date,
        time,
        ownerName,
        ownerCode,
        avatarBg,
        initials,
        isSelf ? 1 : 0,
        id,
      ]
    );

    return res.json({
      success: true,
      data: {
        id,
        topic,
        description,
        plant,
        scope,
        department,
        date,
        time,
        createdBy: {
          name: ownerName,
          code: ownerCode,
          avatarBg,
          initials,
        },
        isSelf,
      },
    });
  } catch (error) {
    console.error('Error updating PTM item:', error);
    return res.status(500).json({ success: false, message: 'Failed to update PTM item' });
  }
}

export async function deletePTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    if (!(await isUserAdmin(req))) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only administrators have permission to delete PTM sheets.',
      });
    }
    const { id } = req.params;
    const deletedBy = String(req.headers['x-user-name'] || req.user?.fullName || req.user?.userName || 'Admin').trim();
    await PTMModel.snapshotSheetRevision(`item_${id}`, {
      savedBy: deletedBy,
      reason: 'delete',
    });

    await executeQuery(
      'UPDATE dbo.ptm_items SET is_deleted = 1, deleted_at = GETDATE(), deleted_by = ? WHERE id = ?',
      [deletedBy, id]
    );

    return res.json({ success: true, message: 'PTM item moved to Recycle Bin' });
  } catch (error) {
    console.error('Error deleting PTM item:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete PTM item' });
  }
}

export async function getPTMRecycleBin(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const [rows] = await executeQuery(
      'SELECT * FROM dbo.ptm_items WHERE is_deleted = 1 ORDER BY deleted_at DESC, updated_at DESC'
    );
    const items = (rows || []).map((r) => ({
      id: r.id,
      topic: r.topic,
      description: r.description,
      plant: r.plant,
      scope: r.scope,
      department: r.department,
      date: r.date,
      time: r.time,
      createdBy: {
        name: r.owner_name,
        code: r.owner_code,
        avatarBg: r.avatar_bg || 'bg-blue-100 text-blue-700',
        initials: r.initials || 'NA',
      },
      isBlankPTM: Boolean(r.is_blank_ptm),
      isSelf: Boolean(r.is_self),
      deletedAt: r.deleted_at || r.updated_at || null,
      deletedBy: r.deleted_by || 'Admin',
    }));
    return res.json({ success: true, data: items });
  } catch (error) {
    console.error('Error fetching PTM recycle bin:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch PTM recycle bin' });
  }
}

export async function restorePTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    if (!(await isUserAdmin(req))) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only administrators have permission to restore PTM sheets.',
      });
    }
    const { id } = req.params;
    await executeQuery(
      'UPDATE dbo.ptm_items SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, updated_at = GETDATE() WHERE id = ?',
      [id]
    );
    return res.json({ success: true, message: 'PTM item restored successfully' });
  } catch (error) {
    console.error('Error restoring PTM item:', error);
    return res.status(500).json({ success: false, message: 'Failed to restore PTM item' });
  }
}

export async function permanentDeletePTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    if (!(await isUserAdmin(req))) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only administrators have permission to permanently delete PTM sheets.',
      });
    }
    const { id } = req.params;
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM dbo.ptm_items WHERE id = ?', [id]);
      await conn.query('DELETE FROM dbo.ptm_sheets WHERE sheet_key = ?', [`item_${id}`]);
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    }
    return res.json({ success: true, message: 'PTM item permanently deleted' });
  } catch (error) {
    console.error('Error permanently deleting PTM item:', error);
    return res.status(500).json({ success: false, message: 'Failed to permanently delete PTM item' });
  }
}
