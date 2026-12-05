import { executeQuery } from '../../db/mssqlHelper.js';
import PTMModel from '../../models/ptm/ptm.model.js';

export async function getSuggestions(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const [rows] = await executeQuery('SELECT value FROM dbo.apqp_suggestions ORDER BY id ASC');
    return res.json({ success: true, data: rows.map((r) => r.value) });
  } catch (error) {
    console.error('Error fetching APQP suggestions:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch suggestions' });
  }
}

export async function addSuggestion(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { value } = req.body;
    if (!value || !value.trim()) {
      return res.status(400).json({ success: false, message: 'Value is required' });
    }
    const trimmed = value.trim();
    await executeQuery(
      `
      IF NOT EXISTS (SELECT 1 FROM dbo.apqp_suggestions WHERE value = ?)
      BEGIN
        INSERT INTO dbo.apqp_suggestions (value) VALUES (?)
      END
      `,
      [trimmed, trimmed]
    );
    return res.json({ success: true, message: 'Suggestion added', data: trimmed });
  } catch (error) {
    console.error('Error adding suggestion:', error);
    return res.status(500).json({ success: false, message: 'Failed to add suggestion' });
  }
}
