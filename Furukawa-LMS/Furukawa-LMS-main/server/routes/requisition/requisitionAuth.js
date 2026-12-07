import verifyJWT from '../../middlewares/auth.middleware.js';
import { isCompletionRequest } from '../../models/requisition/approvalHelpers.js';

/**
 * Enforces JWT authentication on checksheet updates only when attempting
 * to mark a checksheet as Complete, so normal edits and submits are never
 * blocked by short-lived access token expiry.
 */
export function verifyJWTIfCompleting(req, res, next) {
    if (isCompletionRequest(req.body)) {
        return verifyJWT(req, res, next);
    }
    return next();
}
