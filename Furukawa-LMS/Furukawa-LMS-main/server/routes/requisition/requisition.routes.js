import express from 'express';
import { query } from '../../db/requisition/db.js';
import plantRoutes from './plantRoutes.js';
import generalTestRoutes from './generalTestRoutes.js';
import eventTestRoutes from './eventTestRoutes.js';

const router = express.Router();

router.get('/dashboard/overview', async (req, res) => {
  try {
    const plantParam = req.query.plant || 'Bawal';
    const plantsRes = await query('SELECT * FROM plants WHERE is_active = 1 ORDER BY is_default DESC, name ASC;');
    const plants = plantsRes.recordset || [];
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
    } catch (e) {}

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

router.use('/plants', plantRoutes);
router.use('/general-tests', generalTestRoutes);
router.use('/general-test-requisitions', generalTestRoutes);
router.use('/requisitions/general', generalTestRoutes);
router.use('/event-tests', eventTestRoutes);

export default router;
