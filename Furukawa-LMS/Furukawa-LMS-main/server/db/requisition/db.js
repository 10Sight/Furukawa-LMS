import { poolPromise } from '../connectDB.js';

export async function query(sqlQuery, params = {}) {
  const pool = await poolPromise;
  const request = pool.request();
  if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        request.input(key, value);
      }
    }
  }
  return await request.query(sqlQuery);
}
