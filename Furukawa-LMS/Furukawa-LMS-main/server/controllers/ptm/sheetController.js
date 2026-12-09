import { executeQuery } from '../../db/mssqlHelper.js';
import PTMModel from '../../models/ptm/ptm.model.js';
import { isUserAdmin } from '../../utils/ptm/authCheck.js';

const stripInlineAttachmentData = (file) => {
  if (!file || typeof file !== 'object') return file;
  if (typeof file.url === 'string' && file.url.length > 2048 && file.url.startsWith('data:')) {
    return { ...file, url: '', isLazy: true };
  }
  return file;
};

const sanitizeRowsForSheetLoad = (rows) => {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const next = { ...row };
    if (next.deliverableFile) {
      next.deliverableFile = stripInlineAttachmentData(next.deliverableFile);
    }
    if (Array.isArray(next.deliverableFiles)) {
      next.deliverableFiles = next.deliverableFiles.map(stripInlineAttachmentData);
    }
    return next;
  });
};

const restoreLazyAttachmentUrls = (incomingRows, existingRows) => {
  if (!Array.isArray(incomingRows) || !Array.isArray(existingRows) || existingRows.length === 0) {
    return incomingRows;
  }
  const existingById = new Map();
  for (const r of existingRows) {
    if (r && r.id) existingById.set(String(r.id), r);
  }

  const restoreFile = (file, prevFiles, idx) => {
    if (!file || typeof file !== 'object' || !file.isLazy || file.url) return file;
    const match =
      prevFiles.find((pf) => pf && file.id && pf.id === file.id) ||
      prevFiles[idx];
    if (match && match.url) {
      const { isLazy, ...clean } = file;
      return { ...clean, url: match.url };
    }
    return file;
  };

  return incomingRows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const prevRow = row.id ? existingById.get(String(row.id)) : null;
    if (!prevRow) return row;

    const prevFiles = Array.isArray(prevRow.deliverableFiles) && prevRow.deliverableFiles.length > 0
      ? prevRow.deliverableFiles
      : (prevRow.deliverableFile ? [prevRow.deliverableFile] : []);

    if (prevFiles.length === 0) return row;

    let changed = false;
    const next = { ...row };
    if (next.deliverableFile && next.deliverableFile.isLazy && !next.deliverableFile.url) {
      next.deliverableFile = restoreFile(next.deliverableFile, prevFiles, 0);
      changed = true;
    }
    if (Array.isArray(next.deliverableFiles)) {
      const restoredList = next.deliverableFiles.map((f, idx) => {
        if (f && f.isLazy && !f.url) {
          changed = true;
          return restoreFile(f, prevFiles, idx);
        }
        return f;
      });
      if (changed) next.deliverableFiles = restoredList;
    }
    return changed ? next : row;
  });
};

export async function getSheet(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { key } = req.params;
    const [rows] = await executeQuery(
      'SELECT header_info, rows_data FROM dbo.ptm_sheets WHERE sheet_key = ?',
      [key]
    );
    const row = rows?.[0];

    if (!row) {
      return res.json({ success: true, data: null });
    }

    const parsedRows = row.rows_data ? sanitizeRowsForSheetLoad(JSON.parse(row.rows_data)) : null;

    return res.json({
      success: true,
      data: {
        headerInfo: row.header_info ? JSON.parse(row.header_info) : null,
        rows: parsedRows,
      },
    });
  } catch (error) {
    console.error('Error fetching sheet data:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch sheet data' });
  }
}

const lastAutoSnapshotByKey = new Map();
const AUTO_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;

export async function saveSheet(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { key } = req.params;
    const { headerInfo, rows, isAutoSave } = req.body;

    // Check if rows are being deleted from an existing sheet and preserve any lazy-loaded attachment URLs
    let rowsToSave = rows;
    if (Array.isArray(rows)) {
      const [existingRowsResult] = await executeQuery(
        'SELECT rows_data FROM dbo.ptm_sheets WHERE sheet_key = ?',
        [key]
      );
      const existingRow = existingRowsResult?.[0];
      if (existingRow && existingRow.rows_data) {
        try {
          const existingRows = JSON.parse(existingRow.rows_data);
          if (Array.isArray(existingRows) && existingRows.length > 0) {
            const newRowIds = new Set(rows.map((r) => r && r.id).filter(Boolean));
            const hasDeletedRow =
              existingRows.some((r) => r && r.id && !newRowIds.has(r.id)) ||
              rows.length < existingRows.length;
            if (hasDeletedRow && !(await isUserAdmin(req))) {
              return res.status(403).json({
                success: false,
                message: 'Forbidden: Only administrators have permission to delete rows from the sheet.',
              });
            }
            rowsToSave = restoreLazyAttachmentUrls(rows, existingRows);
          }
        } catch (err) {
          console.warn('Error checking row permissions:', err);
        }
      }
    }

    const headerStr = headerInfo ? JSON.stringify(headerInfo) : null;
    const rowsStr = rowsToSave ? JSON.stringify(rowsToSave) : null;

    const now = Date.now();
    const lastSnapshotAt = lastAutoSnapshotByKey.get(key) || 0;
    const shouldSnapshot = !isAutoSave || (now - lastSnapshotAt >= AUTO_SNAPSHOT_INTERVAL_MS);

    if (shouldSnapshot) {
      lastAutoSnapshotByKey.set(key, now);
      await PTMModel.snapshotSheetRevision(key, {
        savedBy: req.headers['x-user-name'] || '',
        reason: isAutoSave ? 'autosave' : 'save',
      });
    }

    await PTMModel.upsertSheet(key, headerStr, rowsStr);

    return res.json({ success: true, message: 'Sheet data saved successfully' });
  } catch (error) {
    console.error('Error saving sheet data:', error);
    return res.status(500).json({ success: false, message: 'Failed to save sheet data' });
  }
}

export async function getSheetRevisions(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { key } = req.params;
    const [revisions] = await executeQuery(
      `SELECT id, sheet_key AS sheetKey, row_count AS rowCount, saved_by AS savedBy, reason, created_at AS createdAt
       FROM dbo.ptm_sheet_revisions
       WHERE sheet_key = ?
       ORDER BY id DESC`,
      [key]
    );
    return res.json({ success: true, data: revisions });
  } catch (error) {
    console.error('Error fetching sheet revisions:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch sheet revisions' });
  }
}

export async function restoreSheetRevision(req, res) {
  try {
    await PTMModel.ensureInitialized();
    if (!(await isUserAdmin(req))) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only administrators can restore sheet revisions.',
      });
    }
    const { key, revisionId } = req.params;
    const [revRows] = await executeQuery(
      'SELECT header_info, rows_data FROM dbo.ptm_sheet_revisions WHERE id = ? AND sheet_key = ?',
      [Number(revisionId), key]
    );
    const rev = revRows?.[0];
    if (!rev) {
      return res.status(404).json({ success: false, message: 'Revision not found' });
    }

    await PTMModel.snapshotSheetRevision(key, {
      savedBy: req.headers['x-user-name'] || '',
      reason: 'pre-restore',
    });

    await PTMModel.upsertSheet(key, rev.header_info ?? null, rev.rows_data ?? null);

    return res.json({
      success: true,
      message: 'Sheet revision restored successfully',
      data: {
        headerInfo: rev.header_info ? JSON.parse(rev.header_info) : null,
        rows: rev.rows_data ? JSON.parse(rev.rows_data) : [],
      },
    });
  } catch (error) {
    console.error('Error restoring sheet revision:', error);
    return res.status(500).json({ success: false, message: 'Failed to restore sheet revision' });
  }
}

export async function getSheetDeliverable(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { key } = req.params;
    const { rowId, fileIndex = '0' } = req.query;
    const idx = Number(fileIndex) || 0;

    const [rows] = await executeQuery(
      'SELECT header_info, rows_data FROM dbo.ptm_sheets WHERE sheet_key = ?',
      [key]
    );
    const sheetRow = rows?.[0];
    if (!sheetRow || !sheetRow.rows_data) {
      return res.status(404).json({ success: false, message: 'PTM sheet not found' });
    }

    const parsedRows = JSON.parse(sheetRow.rows_data);
    const targetRow = Array.isArray(parsedRows)
      ? parsedRows.find((r) => String(r?.id) === String(rowId))
      : null;

    if (!targetRow) {
      return res.status(404).json({ success: false, message: 'PTM row not found' });
    }

    const files = Array.isArray(targetRow.deliverableFiles) && targetRow.deliverableFiles.length > 0
      ? targetRow.deliverableFiles
      : (targetRow.deliverableFile ? [targetRow.deliverableFile] : []);

    const file = files[idx];
    if (!file) {
      return res.status(404).json({ success: false, message: 'Deliverable attachment not found' });
    }

    return res.json({
      success: true,
      data: {
        sheetKey: key,
        rowId: targetRow.id,
        fileIndex: idx,
        file,
      },
    });
  } catch (error) {
    console.error('Error fetching PTM deliverable:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch PTM deliverable' });
  }
}

export async function updateSheetDeliverable(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { key } = req.params;
    const { rowId, fileIndex = 0, file } = req.body || {};
    const idx = Number(fileIndex) || 0;

    if (!rowId || !file || !file.url) {
      return res.status(400).json({ success: false, message: 'Missing rowId or file payload' });
    }

    const [rows] = await executeQuery(
      'SELECT header_info, rows_data FROM dbo.ptm_sheets WHERE sheet_key = ?',
      [key]
    );
    const sheetRow = rows?.[0];
    if (!sheetRow || !sheetRow.rows_data) {
      return res.status(404).json({ success: false, message: 'PTM sheet not found' });
    }

    const parsedRows = JSON.parse(sheetRow.rows_data);
    if (!Array.isArray(parsedRows)) {
      return res.status(400).json({ success: false, message: 'Invalid sheet rows data' });
    }

    const targetIdx = parsedRows.findIndex((r) => String(r?.id) === String(rowId));
    if (targetIdx === -1) {
      return res.status(404).json({ success: false, message: 'PTM row not found' });
    }

    const targetRow = parsedRows[targetIdx];
    const existingFiles = Array.isArray(targetRow.deliverableFiles) && targetRow.deliverableFiles.length > 0
      ? [...targetRow.deliverableFiles]
      : (targetRow.deliverableFile ? [targetRow.deliverableFile] : []);

    if (idx < 0 || idx >= existingFiles.length) {
      existingFiles[idx] = file;
    } else {
      existingFiles[idx] = { ...existingFiles[idx], ...file };
    }

    parsedRows[targetIdx] = {
      ...targetRow,
      deliverableFiles: existingFiles,
      deliverableFile: existingFiles[0] || null,
    };

    await PTMModel.snapshotSheetRevision(key, {
      savedBy: req.headers['x-user-name'] || '',
      reason: 'deliverable-excel-save',
    });

    await PTMModel.upsertSheet(key, sheetRow.header_info ?? null, JSON.stringify(parsedRows));

    return res.json({
      success: true,
      message: 'Deliverable Excel saved to PTM successfully',
      data: {
        sheetKey: key,
        rowId: targetRow.id,
        fileIndex: idx,
        file: existingFiles[idx],
      },
    });
  } catch (error) {
    console.error('Error updating PTM deliverable:', error);
    return res.status(500).json({ success: false, message: 'Failed to save deliverable to PTM' });
  }
}
