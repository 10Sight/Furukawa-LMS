import { executeQuery } from '../../db/mssqlHelper.js';
import { poolPromise } from '../../db/connectDB.js';
import { findLocalUserById } from '../../db/localUserStore.js';
import { readAccessToken, verifyAccessToken } from '../accessToken.js';

// Reads a token's payload WITHOUT checking its signature. Never use the result to decide
// what someone may do; it is only good for labels (e.g. whose default mail list to show).
export function decodeTokenPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length >= 2) {
    try {
      const payloadStr = Buffer.from(parts[1], 'base64url').toString('utf8');
      return JSON.parse(payloadStr);
    } catch {}
  }
  return null;
}

const BLOCKED_STATUSES = new Set(['LEFT', 'SUSPENDED', 'BANNED']);

const isAdminRole = (role, isAdminFlag) => {
  const normalized = String(role || '').toUpperCase();
  return Boolean(isAdminFlag === true || isAdminFlag === 1 || normalized === 'ADMIN' || normalized === 'SUPERADMIN');
};

const isActiveAdmin = (user) =>
  Boolean(user) &&
  !(user.isDeleted === true || user.isDeleted === 1) &&
  !BLOCKED_STATUSES.has(String(user.status || '').toUpperCase()) &&
  isAdminRole(user.role, user.isAdmin);

// Whether the request comes from an admin. Only proof counts: the user verifyJWT loaded, or a
// valid access token whose user is an admin right now in the database. Headers such as
// X-User-Name, X-User-Code, X-User-Id or a ?username= are typed by the client and are never
// trusted here; nor are role claims inside the token, which go stale when a role changes.
export async function isUserAdmin(req = {}) {
  if (req.user) return isActiveAdmin(req.user);

  const token = readAccessToken(req);
  if (!token) return false;

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return false;
  }

  try {
    const dbPool = await poolPromise;
    if (!dbPool) return isActiveAdmin(findLocalUserById(decoded.id));

    const id = Number(decoded.id);
    if (!Number.isSafeInteger(id) || id <= 0) return false;
    const [rows] = await executeQuery(
      'SELECT role, isAdmin, isDeleted, status FROM dbo.users WHERE id = ?',
      [id]
    );
    return isActiveAdmin(rows?.[0]);
  } catch (error) {
    // Fail closed: when we can't tell, the answer is "not an admin".
    console.error('[PTM_AUTH] Admin check failed:', error?.message || error);
    return false;
  }
}

export default {
  isUserAdmin,
  decodeTokenPayload,
};
