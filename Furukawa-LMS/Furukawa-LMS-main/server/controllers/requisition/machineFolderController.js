import { MachineFolderModel } from '../../models/requisition/machineFolderModel.js';
import { isDuplicateError } from '../../models/requisition/machineLabTables.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parseId, parseText } from './machineLabHelpers.js';

function parseFolder(body = {}) {
    const codePrefix = parseText(body.codePrefix, 'Code prefix', { max: 4, required: true }).toUpperCase();
    if (!/^[A-Z0-9]+$/.test(codePrefix)) throw new ApiError('Code prefix can only have letters and numbers.', 400);
    return {
        name: parseText(body.name, 'Folder name', { max: 100, required: true }),
        codePrefix,
        description: parseText(body.description, 'Description', { max: 255 }),
    };
}

/** A folder that can be changed; the default ones cannot. */
async function loadCustomFolder(req) {
    const folder = await MachineFolderModel.getById(parseId(req.params.id, 'folder id'));
    if (!folder) throw new ApiError('Folder not found.', 404);
    if (folder.isDefault) throw new ApiError(`"${folder.name}" is a default folder and cannot be changed.`, 403);
    return folder;
}

const rethrow = (error, folder) => {
    throw isDuplicateError(error) ? new ApiError(`A folder named "${folder.name}" already exists.`, 409) : error;
};

/** GET /folders */
export const getMachineFolders = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await MachineFolderModel.getAll() });
});

/** POST /folders { name, codePrefix, description } */
export const createMachineFolder = asyncHandler(async (req, res) => {
    const folder = parseFolder(req.body);
    const created = await MachineFolderModel.create(folder, req.user.id).catch((error) => rethrow(error, folder));
    res.status(201).json({ success: true, message: `Folder "${created.name}" created.`, data: created });
});

/** PUT /folders/:id */
export const updateMachineFolder = asyncHandler(async (req, res) => {
    const { id } = await loadCustomFolder(req);
    const folder = parseFolder(req.body);
    const updated = await MachineFolderModel.update(id, folder, req.user.id).catch((error) => rethrow(error, folder));
    res.json({ success: true, message: `Folder "${updated.name}" updated.`, data: updated });
});

/** DELETE /folders/:id */
export const deleteMachineFolder = asyncHandler(async (req, res) => {
    const folder = await loadCustomFolder(req);
    if (!(await MachineFolderModel.deleteIfEmpty(folder.id, req.user.id))) {
        throw new ApiError(`"${folder.name}" still has machines. Move or delete them first (check all units).`, 409);
    }
    res.json({ success: true, message: `Folder "${folder.name}" deleted.` });
});
