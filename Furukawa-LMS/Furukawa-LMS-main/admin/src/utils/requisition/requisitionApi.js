/**
 * Requisition API Client
 * Connects frontend admin requisition pages with backend endpoints in requisition.routes.js (/api/requisition)
 */

import axiosInstance from '../../services/requests/axiosInstance.js';

const BASE_PATH = '/api/requisition';

export const requisitionApi = {
    /**
     * Dashboard Overview metrics & plant details
     */
    async getDashboardOverview(plant = 'Bawal') {
        const response = await axiosInstance.get(`${BASE_PATH}/dashboard/overview`, {
            params: { plant },
        });
        return response.data;
    },

    /**
     * List all active plants
     */
    async getPlants() {
        const response = await axiosInstance.get(`${BASE_PATH}/plants`);
        return response.data?.data || response.data || [];
    },

    /**
     * Get default plant
     */
    async getDefaultPlant() {
        const response = await axiosInstance.get(`${BASE_PATH}/plants/default`);
        return response.data?.data || response.data;
    },

    /**
     * List all active departments from the real SDP database
     */
    async getDepartments() {
        try {
            const response = await axiosInstance.get(`${BASE_PATH}/departments`);
            const d = response.data?.data;
            const list = Array.isArray(d)
                ? d
                : Array.isArray(d?.departments)
                    ? d.departments
                    : Array.isArray(response.data?.departments)
                        ? response.data.departments
                        : Array.isArray(response.data)
                            ? response.data
                            : [];
            if (list.length > 0) return list;
        } catch (err) {
            console.warn('[requisitionApi] Failed to fetch departments:', err);
        }

        try {
            const fallbackRes = await axiosInstance.get('/api/dashboard/departments');
            const depts = fallbackRes.data?.data?.departments;
            return Array.isArray(depts) ? depts : [];
        } catch {
            return [];
        }
    },

    /**
     * List active sections from the real SDP database, optionally filtered by department ID
     */
    async getSections(departmentId) {
        try {
            const params = {};
            if (departmentId && departmentId !== 'ALL') {
                params.departmentId = departmentId;
            }
            const response = await axiosInstance.get(`${BASE_PATH}/sections`, { params });
            const d = response.data?.data;
            const list = Array.isArray(d)
                ? d
                : Array.isArray(d?.sections)
                    ? d.sections
                    : Array.isArray(response.data?.sections)
                        ? response.data.sections
                        : Array.isArray(response.data)
                            ? response.data
                            : [];
            if (list.length > 0) return list;
        } catch (err) {
            console.warn('[requisitionApi] Failed to fetch sections:', err);
        }

        if (departmentId && departmentId !== 'ALL') {
            try {
                const fallbackRes = await axiosInstance.get('/api/dashboard/sections', {
                    params: { departmentId },
                });
                const secs = fallbackRes.data?.data?.sections;
                return Array.isArray(secs)
                    ? secs.map((s) => ({ ...s, departmentId }))
                    : [];
            } catch {
                return [];
            }
        }
        return [];
    },

    // =========================================================================
    // GENERAL TEST REQUISITIONS
    // =========================================================================

    /**
     * Fetch paginated list of General Test Requisitions with filters
     */
    async getGeneralTests(params = {}) {
        const response = await axiosInstance.get(`${BASE_PATH}/general-tests`, {
            params,
        });
        return response.data;
    },

    /**
     * Fetch single General Test Requisition with full form data & rows
     */
    async getGeneralTestById(id) {
        const response = await axiosInstance.get(`${BASE_PATH}/general-tests/${id}`);
        return response.data?.data || response.data;
    },

    /**
     * Create a new General Test Requisition
     */
    async createGeneralTest(payload) {
        const response = await axiosInstance.post(`${BASE_PATH}/general-tests`, payload);
        return response.data?.data || response.data;
    },

    /**
     * Update an existing General Test Requisition
     */
    async updateGeneralTest(id, payload) {
        const response = await axiosInstance.put(`${BASE_PATH}/general-tests/${id}`, payload);
        return response.data?.data || response.data;
    },

    /**
     * Delete a General Test Requisition
     */
    async deleteGeneralTest(id, deletedBy = 'System') {
        const response = await axiosInstance.delete(`${BASE_PATH}/general-tests/${id}`, {
            data: { deletedBy },
        });
        return response.data;
    },

    // =========================================================================
    // EVENT TEST REQUISITIONS
    // =========================================================================

    /**
     * Fetch list of Event Test Requisitions with filters
     */
    async getEventTests(params = {}) {
        const response = await axiosInstance.get(`${BASE_PATH}/event-tests`, {
            params,
        });
        return response.data;
    },

    /**
     * Fetch single Event Test Requisition with full form data & rows
     */
    async getEventTestById(id) {
        const response = await axiosInstance.get(`${BASE_PATH}/event-tests/${id}`);
        return response.data?.data || response.data;
    },

    /**
     * Create a new Event Test Requisition
     */
    async createEventTest(payload) {
        const response = await axiosInstance.post(`${BASE_PATH}/event-tests`, payload);
        return response.data?.data || response.data;
    },

    /**
     * Update an existing Event Test Requisition
     */
    async updateEventTest(id, payload) {
        const response = await axiosInstance.put(`${BASE_PATH}/event-tests/${id}`, payload);
        return response.data?.data || response.data;
    },

    /**
     * Delete an Event Test Requisition
     */
    async deleteEventTest(id, deletedBy = 'System') {
        const response = await axiosInstance.delete(`${BASE_PATH}/event-tests/${id}`, {
            data: { deleted_by: deletedBy },
        });
        return response.data;
    },

    // =========================================================================
    // ADMIN RECIPIENTS & CHECKSHEET EMAIL DISPATCH
    // =========================================================================

    async getAdminRecipients() {
        try {
            const response = await axiosInstance.get(`${BASE_PATH}/admin-recipients`);
            return Array.isArray(response.data?.data) ? response.data.data : [];
        } catch (err) {
            console.warn('[requisitionApi] Failed to fetch admin recipients:', err);
            return [];
        }
    },

    async getReceiverNames() {
        try {
            const response = await axiosInstance.get(`${BASE_PATH}/receiver-names`);
            return Array.isArray(response.data?.data) ? response.data.data : [];
        } catch (err) {
            console.warn('[requisitionApi] Failed to fetch receiver names:', err);
            return [];
        }
    },

    async sendRequisitionEmail(payload) {
        const response = await axiosInstance.post(`${BASE_PATH}/send-email`, payload);
        return response.data;
    },

    // =========================================================================
    // TESTING METHODS
    // =========================================================================

    async getTestingMethods(params = {}) {
        const response = await axiosInstance.get(`${BASE_PATH}/testing-methods`, { params });
        return response.data;
    },

    async createTestingMethod(payload) {
        const response = await axiosInstance.post(`${BASE_PATH}/testing-methods`, payload);
        return response.data?.data || response.data;
    },

    async updateTestingMethod(id, payload) {
        const response = await axiosInstance.put(`${BASE_PATH}/testing-methods/${id}`, payload);
        return response.data?.data || response.data;
    },

    async deleteTestingMethod(id) {
        const response = await axiosInstance.delete(`${BASE_PATH}/testing-methods/${id}`);
        return response.data;
    },

    // =========================================================================
    // SUPPLIER TEST REPORTS
    // =========================================================================

    async getSupplierTestReports(params = {}) {
        const response = await axiosInstance.get(`${BASE_PATH}/supplier-test-reports`, { params });
        return response.data;
    },

    async createSupplierTestReport(payload) {
        const response = await axiosInstance.post(`${BASE_PATH}/supplier-test-reports`, payload);
        return response.data?.data || response.data;
    },

    async updateSupplierTestReport(id, payload) {
        const response = await axiosInstance.put(`${BASE_PATH}/supplier-test-reports/${id}`, payload);
        return response.data?.data || response.data;
    },

    async deleteSupplierTestReport(id) {
        const response = await axiosInstance.delete(`${BASE_PATH}/supplier-test-reports/${id}`);
        return response.data;
    },

    // =========================================================================
    // QA-LAB FILE UPLOAD (PDF, IMAGE, EXCEL, PPT — UP TO 200 MB)
    // =========================================================================

    async uploadFile(file, onUploadProgress) {
        const formData = new FormData();
        formData.append('file', file);
        const response = await axiosInstance.post(`${BASE_PATH}/upload`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 0,
            onUploadProgress,
        });
        return response.data?.data || response.data;
    },

    async deleteAttachment(fileUrl) {
        const response = await axiosInstance.delete(`${BASE_PATH}/attachment`, {
            data: { fileUrl },
        });
        return response.data;
    },
};

export default requisitionApi;
