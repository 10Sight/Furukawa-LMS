import { authSession } from "../../utils/authSession.js";
import { getActiveUnitHeaders } from "../../utils/activeUnit.js";
import axios from "axios";

const ENV_BASE = import.meta?.env?.VITE_BASE_URL;
const rawHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
const hostname = (rawHost === "localhost" || rawHost === "::1") ? "127.0.0.1" : rawHost;
export const BASE_URL = ENV_BASE || `http://${hostname}:3000`;
// const BASE_URL = "https://swargaya-learning-management-system-3vcz.onrender.com";

const axiosInstance = axios.create({ baseURL: BASE_URL, withCredentials: true });

let cachedUserRaw = null;
let cachedUserHeaders = null;

const getUserFallbackHeaders = (userRaw) => {
    if (!userRaw) return null;
    if (typeof userRaw === 'string' && userRaw === cachedUserRaw && cachedUserHeaders) {
        return cachedUserHeaders;
    }
    try {
        const u = typeof userRaw === 'object' ? userRaw : JSON.parse(userRaw);
        const headers = {};
        const code = u.employeeId || u.empId || u.code || u.userName;
        if (code) headers['X-User-Code'] = code;
        if (u.id || u._id) headers['X-User-Id'] = u.id || u._id;
        if (u.name || u.fullName) headers['X-User-Name'] = u.name || u.fullName;
        const deptCandidates = [
            u.department?.name || (typeof u.department === 'string' ? u.department : ''),
            u.deptName,
            u.actualDeptName,
            ...(Array.isArray(u.departments) ? u.departments.map(d => (typeof d === 'string' ? d : (d?.name || d?.deptName || ''))) : []),
            ...(Array.isArray(u.assignments) ? u.assignments.map(a => a?.deptName || a?.department || '') : []),
            u.section?.name || u.sectionName || (typeof u.section === 'string' ? u.section : '')
        ].map(v => String(v || '').trim()).filter(Boolean);
        const uniqueDepts = Array.from(new Set(deptCandidates));
        if (uniqueDepts.length > 0) headers['X-User-Department'] = uniqueDepts.join(',');

        if (typeof userRaw === 'string') {
            cachedUserRaw = userRaw;
            cachedUserHeaders = headers;
        }
        return headers;
    } catch {
        return null;
    }
};

// Request interceptor - for authentication token handling
axiosInstance.interceptors.request.use(
    (config) => {
        let token = authSession.getItem('token');
        if (!token) {
            try {
                token = sessionStorage.getItem('token') || localStorage.getItem('token');
            } catch {}
        }
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        // SuperAdmin's header unit switcher (ignored by the server for everyone else).
        Object.assign(config.headers, getActiveUnitHeaders());

        // Also pass X-User-Code and X-User-Id headers as fallback for iframe context
        try {
            const userRaw = authSession.getItem('user') || sessionStorage.getItem('user') || localStorage.getItem('user');
            const fallbackHeaders = getUserFallbackHeaders(userRaw);
            if (fallbackHeaders) {
                Object.assign(config.headers, fallbackHeaders);
            }
        } catch {}

        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

let refreshTokenPromise = null;

// Response interceptor - for handling auth errors globally
axiosInstance.interceptors.response.use(
    (response) => {
        return response;
    },
    async (error) => {
        const originalRequest = error.config;
        const status = error.response?.status;
        const reqUrl = String(originalRequest?.url || '');
        const isAuthEndpoint = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/refresh-token');

        if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
            originalRequest._retry = true;
            try {
                if (!refreshTokenPromise) {
                    refreshTokenPromise = axios
                        .post(`${BASE_URL}/api/v1/auth/refresh-token`, {}, { withCredentials: true })
                        .then((res) => {
                            const newAccessToken = res?.data?.data?.accessToken;
                            if (newAccessToken) {
                                authSession.setItem('token', newAccessToken);
                            }
                            return newAccessToken || null;
                        })
                        .finally(() => {
                            refreshTokenPromise = null;
                        });
                }

                const newToken = await refreshTokenPromise;
                if (newToken) {
                    originalRequest.headers = originalRequest.headers || {};
                    originalRequest.headers.Authorization = `Bearer ${newToken}`;
                    return axiosInstance(originalRequest);
                }
            } catch {
                // Refresh failed (e.g. refresh token expired/missing) — clear stale session below
            }

            authSession.setItem('isLoggedIn', 'false');
            authSession.removeItem('token');
            authSession.removeItem('user');
            if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
                window.location.assign('/login');
            }
        }

        console.error('Axios Error:', {
            url: error.config?.url,
            method: error.config?.method,
            status: error.response?.status,
            statusText: error.response?.statusText,
            data: error.response?.data,
            message: error.message
        });

        // Handle 401 errors globally if needed
        if (error.response?.status === 401) {
            console.warn('Unauthorized request - token may be invalid or expired');
        }

        // Handle 404 errors (only warn about missing endpoint when no structured API error message is returned)
        if (error.response?.status === 404 && !error.response?.data?.message) {
            console.warn('API endpoint not found:', error.config?.url);
        }

        return Promise.reject(error);
    }
);

export default axiosInstance;
