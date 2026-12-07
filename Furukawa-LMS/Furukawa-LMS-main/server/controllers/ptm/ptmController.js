import { executeQuery } from '../../db/mssqlHelper.js';
import { pool } from '../../db/connectDB.js';
import PTMModel from '../../models/ptm/ptm.model.js';
import { isUserAdmin } from '../../utils/ptm/authCheck.js';

const stripHeavyRowPayloads = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const { deliverableFile, deliverableFiles, ...rest } = row;
    return rest;
  });
};

export async function getAllPTM(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const [[rows], [sheetRows]] = await Promise.all([
      executeQuery('SELECT * FROM dbo.ptm_items ORDER BY created_at DESC'),
      executeQuery("SELECT sheet_key, header_info, rows_data FROM dbo.ptm_sheets WHERE sheet_key LIKE 'item_%'")
    ]);
    const sheetMap = new Map();
    for (const s of sheetRows) {
      let parsedHeader = null;
      let parsedRows = [];
      try {
        if (s.header_info) parsedHeader = JSON.parse(s.header_info);
      } catch {}
      try {
        if (s.rows_data) parsedRows = stripHeavyRowPayloads(JSON.parse(s.rows_data));
      } catch {}
      sheetMap.set(s.sheet_key, { headerInfo: parsedHeader, rows: parsedRows });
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
    await PTMModel.snapshotSheetRevision(`item_${id}`, {
      savedBy: req.headers['x-user-name'] || '',
      reason: 'delete',
    });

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

    return res.json({ success: true, message: 'PTM item deleted' });
  } catch (error) {
    console.error('Error deleting PTM item:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete PTM item' });
  }
}
