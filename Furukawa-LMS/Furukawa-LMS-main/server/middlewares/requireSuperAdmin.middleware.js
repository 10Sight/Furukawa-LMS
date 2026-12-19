import { ApiError } from "../utils/ApiError.js";
import { isSuperAdmin } from "../utils/unitScope.util.js";

/**
 * Lets only role === 'SUPERADMIN' through. ADMIN, isAdmin and custom roles (whatever their
 * targetLayout or permissions) get 403. Use after verifyJWT.
 */
export const requireSuperAdmin = (req, res, next) => {
    if (!req.user) return next(new ApiError("You are not logged in!", 401));
    if (!isSuperAdmin(req.user)) {
        return next(new ApiError("Access denied. Only the SuperAdmin can do this.", 403));
    }
    return next();
};

export default requireSuperAdmin;
