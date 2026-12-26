import { poolPromise } from '../../db/connectDB.js';
import { getLocalRequisitionById, updateLocalRequisition } from '../../db/requisition/requisitionLocalStore.js';
import { addMachineName } from '../../models/requisition/sheetCellHelpers.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parseId, parseText } from './machineLabHelpers.js';

const MAX_ROWS = 500;

/** Same as the models' addRowMachine, for a server that runs without its database. */
function addLocalRowMachine(sheet, id, sNo, machineName) {
    const record = getLocalRequisitionById(sheet, id);
    if (!record) return null;
    const rows = [...record.rows];
    while (rows.length < sNo) rows.push({ sNo: String(rows.length + 1) });
    rows[sNo - 1] = { ...rows[sNo - 1], machineName: addMachineName(rows[sNo - 1].machineName, machineName) };
    return updateLocalRequisition(sheet, id, { rows });
}

/** `sheet` is 'general' or 'event', `model` its database model. */
export const createRowMachineHandler = (sheet, model) => asyncHandler(async (req, res) => {
    const { id } = req.params;
    const sNo = parseId(req.params.sNo, 'row number');
    if (sNo > MAX_ROWS) throw new ApiError('Invalid row number.', 400);
    const machineName = parseText(req.body?.machineName, 'Machine name', { max: 250, required: true }).replace(/\s*\n\s*/g, ' ');

    const result = (await poolPromise)
        ? await model.addRowMachine(id, sNo, machineName)
        : addLocalRowMachine(sheet, id, sNo, machineName);
    if (result === null) throw new ApiError('Requisition not found.', 404);
    if (result === false) throw new ApiError('The sheet was changed at the same time. Please try again.', 409);
    if (result.blockedComplete) throw new ApiError('Completed checksheet cannot be modified.', 403);
    res.json({ success: true, message: 'Machine saved in the sheet.' });
});
