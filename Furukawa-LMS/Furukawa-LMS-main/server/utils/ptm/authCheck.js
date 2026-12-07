import jwt from 'jsonwebtoken';
import ENV from '../../configs/env.config.js';
import { executeQuery } from '../../db/mssqlHelper.js';
import PTMModel from '../../models/ptm/ptm.model.js';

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

export async function isUserAdmin(req = {}) {
  const headers = req.headers || {};
  const query = req.query || {};
  const body = req.body || {};

  // 1. Direct req.user object if set by JWT or session middleware
  if (req.user) {
    const role = String(req.user.role || '').toUpperCase();
    if (req.user.isAdmin === true || role === 'ADMIN' || role === 'SUPERADMIN') {
      return true;
    }
  }

  // 2. Authorization Bearer token check (signature verified via JWT)
  const authHeader = headers.authorization || headers.Authorization;
  if (authHeader) {
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET);
        if (decoded && (!decoded.exp || decoded.exp * 1000 > Date.now())) {
          const role = String(decoded.role || '').toUpperCase();
          if (decoded.isAdmin === true || role === 'ADMIN' || role === 'SUPERADMIN') {
            return true;
          }
        }
      } catch {}
    }
  }

  // 3. Query / Header / Body fallback for username lookup in MSSQL dbo.ptm_users
  const username = headers['x-user-name'] || query.username || body?.username;
  if (username) {
    try {
      await PTMModel.ensureInitialized();
      const [rows] = await executeQuery(
        'SELECT role FROM dbo.ptm_users WHERE LOWER(username) = LOWER(?)',
        [String(username).trim()]
      );
      const user = rows?.[0];
      if (user) {
        const role = String(user.role || '').toUpperCase();
        if (role === 'ADMIN' || role === 'SUPERADMIN') {
          return true;
        }
      }
    } catch {}
  }

  return false;
}

export default {
  isUserAdmin,
  decodeTokenPayload,
};
