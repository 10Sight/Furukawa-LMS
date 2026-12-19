import jwt from "jsonwebtoken";
import ENV from "../configs/env.config.js";
import { ApiError } from "./ApiError.js";

// Reading and checking an access token without touching the database, for the places
// that have to decide something before a user can be loaded: how large a request body
// to accept (middlewares/bodyLimits.middleware.js) and who a socket belongs to
// (services/sheetLiveSync.js). The full login check is verifyJWT in
// middlewares/auth.middleware.js, which also loads the user.

// Access tokens are signed with HS256 (jsonwebtoken's default for a string secret). Pinning
// it means a token can never choose how it is checked (no "none", no other algorithm).
const VERIFY_OPTIONS = Object.freeze({ algorithms: ["HS256"] });

const BEARER = /^Bearer\s+(\S+)\s*$/i;

const asTokenString = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

// Where an HTTP request carries its access token: the cookie, an "Authorization: Bearer"
// header, or a ?token= query parameter (used by download links that can't set headers).
export const readAccessToken = (req) => {
    const fromCookie = asTokenString(req?.cookies?.accessToken);
    if (fromCookie) return fromCookie;
    const header = req?.header?.("Authorization");
    const bearer = typeof header === "string" ? BEARER.exec(header)?.[1] : null;
    if (bearer) return bearer;
    // A repeated ?token= arrives as an array; take none rather than guess.
    return asTokenString(req?.query?.token);
};

// Checks the signature, algorithm and expiry, and that the token names a user. Returns the
// decoded payload or throws ApiError(401).
export const verifyAccessToken = (token) => {
    let decoded;
    try {
        decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET, VERIFY_OPTIONS);
    } catch (error) {
        if (error?.name === "TokenExpiredError") {
            throw new ApiError("Access Token expired! Please login again.", 401);
        }
        throw new ApiError("Invalid Access Token!", 401);
    }
    // Every token this server issues expires and carries a user id; one without either was
    // not made here.
    const hasId = decoded && decoded.id !== undefined && decoded.id !== null && decoded.id !== "";
    if (!hasId || typeof decoded.exp !== "number") {
        throw new ApiError("Invalid Access Token!", 401);
    }
    return decoded;
};

// Whether verifyJWT would get past the token itself: signature, algorithm and expiry only.
export const isAcceptableAccessToken = (token) => {
    if (!token || typeof token !== "string") return false;
    try {
        verifyAccessToken(token);
        return true;
    } catch {
        return false;
    }
};
