import { hasPermission } from '../../models/requisition/approvalHelpers.js';
import { LabMachineModel } from '../../models/requisition/labMachineModel.js';
import { poolPromise } from '../../db/connectDB.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { assertRecordInScope } from '../../utils/unitScope.util.js';

// Same ids as SYSTEM_PERMISSIONS in rolesPermissions.controller.js
export const MACHINE_LAB_MANAGE = 'machine_lab:manage';
export const MACHINE_LAB_COMPLETE = 'machine_lab:complete';

/** Admins and SuperAdmins always pass; others need the permission on their role. */
export const requirePermission = (permission) => (req, res, next) =>
    next(hasPermission(req.user, permission) ? undefined : new ApiError('You do not have permission to do this.', 403));

// Without a connection executeQuery answers with an empty list, which would look like "no machines"
export const requireDatabase = asyncHandler(async (req, res, next) => {
    if (!(await poolPromise)) throw new ApiError('The database is not available. Please try again later.', 503);
    next();
});

export function parseId(value, label) {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError(`Invalid ${label}.`, 400);
    return id;
}

/** Trimmed text; throws when it is required and empty, or too long for its column. */
export function parseText(value, label, { max, required = false }) {
    const text = String(value ?? '').trim();
    if (required && !text) throw new ApiError(`${label} is required.`, 400);
    if (text.length > max) throw new ApiError(`${label} can have at most ${max} characters.`, 400);
    return text;
}

/** The machine of the request, checked against the user's unit. */
export async function loadMachine(req) {
    const machine = await LabMachineModel.getById(parseId(req.params.id, 'machine id'));
    if (!machine) throw new ApiError('Machine not found. It may have been deleted.', 404);
    await assertRecordInScope(req, machine);
    return machine;
}
