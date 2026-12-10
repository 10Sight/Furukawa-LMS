function getApiBase() {
  if (typeof window !== 'undefined') {
    const envBase = (typeof import.meta !== 'undefined' && import.meta?.env?.VITE_BASE_URL) || '';
    if (envBase) {
      return `${envBase.replace(/\/+$/, '')}/api`;
    }
    const rawHost = window.location.hostname || 'localhost';
    const hostname = rawHost === 'localhost' || rawHost === '::1' ? '127.0.0.1' : rawHost;
    return `http://${hostname}:3000/api`;
  }
  return '/api';
}

const API_BASE = getApiBase();

function readStoredToken() {
  try {
    return (
      sessionStorage.getItem('token') ||
      localStorage.getItem('token') ||
      sessionStorage.getItem('ptm_auth_token') ||
      (typeof window !== 'undefined' ? window.__FME_CMS_TOKEN__ : '') ||
      ''
    );
  } catch {
    return '';
  }
}

let pendingTokenPromise = null;
function waitForParentTokenIfEmbedded() {
  if (readStoredToken()) return Promise.resolve();
  if (typeof window === 'undefined' || !window.parent || window.parent === window) {
    return Promise.resolve();
  }
  if (!pendingTokenPromise) {
    pendingTokenPromise = new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
        pendingTokenPromise = null;
        resolve();
      };
      const onMsg = (event) => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type === 'fme-cms-user-context') {
          if (event.data?.user) {
            try {
              localStorage.setItem('ptm_auth_user', JSON.stringify(event.data.user));
            } catch {}
          }
          if (event.data?.token) {
            try {
              window.__FME_CMS_TOKEN__ = event.data.token;
              sessionStorage.setItem('token', event.data.token);
              sessionStorage.setItem('ptm_auth_token', event.data.token);
            } catch {}
            done();
          }
        }
      };
      const timer = setTimeout(done, 450);
      window.addEventListener('message', onMsg);
      try {
        window.parent.postMessage({ type: 'fme-cms-user-context-request', page: 'process-audit' }, window.location.origin);
      } catch {
        done();
      }
    });
  }
  return pendingTokenPromise;
}

function getAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const token = readStoredToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function request(path, options = {}) {
  await waitForParentTokenIfEmbedded();
  const res = await fetch(`${API_BASE}/process-audit${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || data?.error || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data?.data !== undefined ? data.data : data;
}

const qs = (params) => {
  const sp = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
};

export const processAuditApi = {
  // Documents & Old Archives
  getDocuments: (params) => request(`/documents${qs(params)}`),
  upsertDocument: (docKey, payload) =>
    request(`/documents/${encodeURIComponent(docKey)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Revisions
  getRevisions: (params) => request(`/revisions${qs(params)}`),
  submitRevision: (payload) =>
    request('/revisions/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approveRevision: (id) =>
    request(`/revisions/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    }),
  updateRevisionStep: (id, payload) =>
    request(`/revisions/${encodeURIComponent(id)}/step`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  rejectRevision: (id, reason) =>
    request(`/revisions/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Process Audit Check Sheets
  getCheckSheets: (params) => request(`/check-sheets${qs(params)}`),
  createCheckSheet: (payload) =>
    request('/check-sheets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCheckSheet: (sheetUid, payload) =>
    request(`/check-sheets/${encodeURIComponent(sheetUid)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Auditor Plan
  getAuditorPlanEntries: (params) => request(`/auditor-plan/entries${qs(params)}`),
  upsertAuditorPlanEntry: (entryKey, payload) =>
    request(`/auditor-plan/entries/${encodeURIComponent(entryKey)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAuditorPlanActuals: (params) => request(`/auditor-plan/actuals${qs(params)}`),

  // NC-List
  getNcSheets: (params) => request(`/nc-sheets${qs(params)}`),
  createNcSheet: (payload) =>
    request('/nc-sheets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNcSheet: (sheetUid, payload) =>
    request(`/nc-sheets/${encodeURIComponent(sheetUid)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteNcSheet: (sheetUid) =>
    request(`/nc-sheets/${encodeURIComponent(sheetUid)}`, {
      method: 'DELETE',
    }),
  getNcRows: (params) => request(`/nc-rows${qs(params)}`),
  createNcRow: (payload) =>
    request('/nc-rows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNcRow: (rowUid, updates) =>
    request(`/nc-rows/${encodeURIComponent(rowUid)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),
  deleteNcRow: (rowUid) =>
    request(`/nc-rows/${encodeURIComponent(rowUid)}`, {
      method: 'DELETE',
    }),
};

export default processAuditApi;
