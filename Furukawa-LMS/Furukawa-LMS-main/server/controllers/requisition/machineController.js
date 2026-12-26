import { LabMachineModel } from '../../models/requisition/labMachineModel.js';
import { MachineFolderModel } from '../../models/requisition/machineFolderModel.js';
import { isDuplicateError } from '../../models/requisition/machineLabTables.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { findUnitByKey } from '../../utils/unitRegistry.js';
import { resolveWriteUnitId, unitFilterSql } from '../../utils/unitScope.util.js';
import { loadMachine, parseId, parseText } from './machineLabHelpers.js';

/** Unit names as the pages send them ("Bawal"). "Gujarat" is accepted for "Gujrat". */
async function findUnit(name) {
    const text = String(name || '').trim();
    if (!text) return null;
    const unit = (await findUnitByKey(text)) || (/^gujarat$/i.test(text) ? await findUnitByKey('Gujrat') : null);
    if (!unit) throw new ApiError(`Unit "${text}" does not exist.`, 400);
    return unit;
}

async function parseMachine(body = {}) {
    const folderId = parseId(body.folderId, 'folder');
    if (!(await MachineFolderModel.getById(folderId))) throw new ApiError('The selected folder does not exist.', 400);
    return {
        folderId,
        name: parseText(body.name, 'Machine name', { max: 150, required: true }),
        code: parseText(body.code, 'Machine code', { max: 50, required: true }).toUpperCase(),
    };
}

const rethrow = (error, machine) => {
    throw isDuplicateError(error) ? new ApiError(`Code ${machine.code} is already used by another machine in this unit.`, 409) : error;
};

/** GET /machines?unit=&folderId=&search= */
export const getMachines = asyncHandler(async (req, res) => {
    const { unit, folderId, search } = req.query;
    const scopeParams = [];
    const scopeSql = unitFilterSql(req, 'm.unitId', scopeParams);
    const machines = await LabMachineModel.getAll({
        unitId: unit && !/^all( units)?$/i.test(unit) ? (await findUnit(unit)).id : null,
        folderId: folderId ? parseId(folderId, 'folder id') : null,
        search: String(search || '').trim().slice(0, 150),
        scopeSql,
        scopeParams,
    });
    res.json({ success: true, count: machines.length, data: machines });
});

/** GET /machines/:id */
export const getMachineById = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await loadMachine(req) });
});

/** POST /machines { name, code, folderId, unit } */
export const createMachine = asyncHandler(async (req, res) => {
    const machine = await parseMachine(req.body);
    const unitId = await resolveWriteUnitId(req, (await findUnit(req.body.unit))?.id);
    if (!unitId) throw new ApiError('No unit is set for this machine.', 400);
    const created = await LabMachineModel.create({ ...machine, unitId }, req.user.id).catch((error) => rethrow(error, machine));
    res.status(201).json({ success: true, message: `Machine "${created.name}" added.`, data: created });
});

/** PUT /machines/:id { name, code, folderId }. The unit of a machine does not change. */
export const updateMachine = asyncHandler(async (req, res) => {
    const { id } = await loadMachine(req);
    const machine = await parseMachine(req.body);
    const updated = await LabMachineModel.update(id, machine, req.user.id).catch((error) => rethrow(error, machine));
    res.json({ success: true, message: `Machine "${updated.name}" updated.`, data: updated });
});

/** DELETE /machines/:id */
export const deleteMachine = asyncHandler(async (req, res) => {
    const machine = await loadMachine(req);
    await LabMachineModel.delete(machine.id, req.user.id);
    res.json({ success: true, message: `Machine "${machine.name}" deleted.` });
});
