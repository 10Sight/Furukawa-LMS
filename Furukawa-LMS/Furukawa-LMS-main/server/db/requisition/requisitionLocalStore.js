import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
    parseApprovalDetails,
    resolvePersistedApproval,
    resolveCompletionStatus,
} from '../../models/requisition/approvalHelpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LOCAL_REQUISITION_STORE_PATH = path.join(__dirname, 'requisition_runtime_store.json');

const getBucketKey = (typeKey) => (typeKey === 'event' ? 'eventTests' : 'generalTests');
const getDefaultTypeLabel = (typeKey) =>
    typeKey === 'event' ? 'Event Test Requisition' : 'General Test Requisition';

export function readLocalRequisitionStore() {
    try {
        if (fs.existsSync(LOCAL_REQUISITION_STORE_PATH)) {
            const raw = fs.readFileSync(LOCAL_REQUISITION_STORE_PATH, 'utf-8').trim();
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    generalTests: Array.isArray(parsed?.generalTests) ? parsed.generalTests : [],
                    eventTests: Array.isArray(parsed?.eventTests) ? parsed.eventTests : [],
                    testingMethods: Array.isArray(parsed?.testingMethods) ? parsed.testingMethods : [],
                    supplierTestReports: Array.isArray(parsed?.supplierTestReports) ? parsed.supplierTestReports : [],
                };
            }
        }
    } catch (err) {
        console.warn('[requisitionLocalStore] Failed reading store:', err.message);
    }
    return { generalTests: [], eventTests: [], testingMethods: [], supplierTestReports: [] };
}

export function writeLocalRequisitionStore(store) {
    const dir = path.dirname(LOCAL_REQUISITION_STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_REQUISITION_STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function hydrateLocalRecord(record, typeKey, index = 0) {
    const parsedApproval = parseApprovalDetails(
        record.approvedBy || record.formData?.approvedBy || '',
        record.status || ''
    );
    const approvalStatus = record.formData?.approvalStatus || parsedApproval.approvalStatus || '';
    const completionStatus = resolveCompletionStatus({ payload: record, formData: record.formData });
    return {
        ...record,
        sNo: index + 1,
        requisitionType: record.requisitionType || getDefaultTypeLabel(typeKey),
        topic: record.topic || record.requisitionName || record.requisition_name || getDefaultTypeLabel(typeKey),
        requisitionName: record.requisitionName || record.requisition_name || record.topic || getDefaultTypeLabel(typeKey),
        unit: record.unit || record.plantName || record.plant_name || 'Bawal',
        plantName: record.plantName || record.unit || record.plant_name || 'Bawal',
        completionStatus,
        completedAt: record.completedAt || '',
        completedBy: record.completedBy || '',
        approvalStatus: approvalStatus || 'Pending',
        approvalName: record.formData?.approvalName || parsedApproval.approvalName || '',
        approvalDate: record.formData?.approvalDate || parsedApproval.approvalDate || '',
        rejectionReason: record.formData?.rejectionReason || parsedApproval.rejectionReason || '',
        formData: {
            ...(record.formData || {}),
            approvedBy: record.formData?.approvedBy || record.approvedBy || '',
            approvalStatus,
            approvalName: record.formData?.approvalName || parsedApproval.approvalName || '',
            approvalDate: record.formData?.approvalDate || parsedApproval.approvalDate || '',
            rejectionReason: record.formData?.rejectionReason || parsedApproval.rejectionReason || '',
            completionStatus,
        },
        rows: Array.isArray(record.rows) ? record.rows : [],
    };
}

export function listLocalRequisitions(typeKey, { plant, plant_name, department, search, status } = {}) {
    const store = readLocalRequisitionStore();
    const bucket = store[getBucketKey(typeKey)] || [];
    const effectivePlant = String(plant_name || plant || '').trim().toLowerCase();

    const filtered = bucket.filter((r) => {
        if (effectivePlant && effectivePlant !== 'all units' && effectivePlant !== 'all') {
            const recPlant = String(r.plantName || r.unit || r.plant_name || 'Bawal').trim().toLowerCase();
            if (recPlant !== effectivePlant) return false;
        }
        if (department && department !== 'All Departments') {
            if (String(r.department || '').trim().toLowerCase() !== String(department).trim().toLowerCase()) {
                return false;
            }
        }
        if (status) {
            if (String(r.status || '').trim().toLowerCase() !== String(status).trim().toLowerCase()) {
                return false;
            }
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            const match =
                String(r.topic || r.requisitionName || '').toLowerCase().includes(q) ||
                String(r.description || '').toLowerCase().includes(q) ||
                String(r.department || '').toLowerCase().includes(q) ||
                String(r.section || '').toLowerCase().includes(q) ||
                String(r.createdByName || '').toLowerCase().includes(q);
            if (!match) return false;
        }
        return true;
    });

    return filtered.map((item, idx) => hydrateLocalRecord(item, typeKey, idx));
}

export function getLocalRequisitionById(typeKey, id) {
    const store = readLocalRequisitionStore();
    const primaryBucket = store[getBucketKey(typeKey)] || [];
    const foundPrimary = primaryBucket.find((r) => String(r.id) === String(id));
    if (foundPrimary) return hydrateLocalRecord(foundPrimary, typeKey, 0);

    const otherKey = typeKey === 'event' ? 'general' : 'event';
    const otherBucket = store[getBucketKey(otherKey)] || [];
    const foundOther = otherBucket.find((r) => String(r.id) === String(id));
    return foundOther ? hydrateLocalRecord(foundOther, otherKey, 0) : null;
}

export function createLocalRequisition(typeKey, payload = {}) {
    const store = readLocalRequisitionStore();
    const bucketKey = getBucketKey(typeKey);
    const formData = payload.formData || {};
    const { approvedBy, status, completionStatus } = resolvePersistedApproval({ payload, formData });
    const nowIso = new Date().toISOString();
    const prefix = typeKey === 'event' ? 'evt' : 'gen';
    const id = payload.id || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const title = payload.requisitionName || payload.requisition_name || payload.topic || getDefaultTypeLabel(typeKey);
    const plantName = payload.plantName || payload.plant_name || payload.plant || payload.unit || 'Bawal';

    const record = {
        id,
        topic: title,
        requisitionName: title,
        requisition_name: title,
        description: payload.description || '',
        department: payload.department || formData.deptt || '',
        section: payload.section || '',
        plantName,
        plant_name: plantName,
        unit: plantName,
        requisitionType: payload.requisitionType || getDefaultTypeLabel(typeKey),
        eventTrigger:
            payload.eventTrigger ||
            (typeKey === 'event' ? 'New Development' : ''),
        date:
            formData.date ||
            payload.date ||
            payload.slip_date ||
            new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        time: formData.time || payload.time || payload.slip_time || '',
        createdByName: payload.createdByName || payload.createdBy || payload.created_by || 'Authorized User',
        createdById: payload.createdById || payload.created_by_id || 'USER',
        avatarText: payload.avatarText || (typeKey === 'event' ? 'ET' : 'GT'),
        avatarBg:
            payload.avatarBg ||
            (typeKey === 'event'
                ? 'bg-violet-100 text-violet-700 border-violet-200'
                : 'bg-blue-100 text-blue-700 border-blue-200'),
        status,
        completionStatus,
        completedAt: completionStatus === 'Complete' ? (payload.completedAt || nowIso) : '',
        completedBy: completionStatus === 'Complete' ? (payload.completedBy || payload.createdByName || '') : '',
        approvedBy,
        submittedToAdmin: Boolean(payload.submittedToAdmin),
        submittedBy: payload.submittedBy || '',
        submittedById: payload.submittedById || '',
        submittedAt: payload.submittedAt || '',
        emailedTo: payload.emailedTo || '',
        emailedAt: payload.emailedAt || '',
        formData: {
            ...formData,
            approvedBy,
            completionStatus,
        },
        rows: Array.isArray(payload.rows) ? payload.rows : [],
        createdAt: nowIso,
        updatedAt: nowIso,
    };

    store[bucketKey].unshift(record);
    writeLocalRequisitionStore(store);
    return hydrateLocalRecord(record, typeKey, 0);
}

export function updateLocalRequisition(typeKey, id, payload = {}) {
    const store = readLocalRequisitionStore();
    const bucketKey = getBucketKey(typeKey);
    const idx = store[bucketKey].findIndex((r) => String(r.id) === String(id));
    if (idx === -1) {
        return createLocalRequisition(typeKey, { ...payload, id });
    }

    const existing = store[bucketKey][idx];
    const existingCompletion = resolveCompletionStatus({ payload: existing, formData: existing.formData });
    if (existingCompletion === 'Complete') {
        return { blockedComplete: true };
    }

    const formData = payload.formData !== undefined ? payload.formData : existing.formData || {};
    const { approvedBy, status, completionStatus } = resolvePersistedApproval({ payload, formData, existing });
    const title = payload.requisitionName || payload.requisition_name || payload.topic || existing.requisitionName;
    const plantName = payload.plantName || payload.plant_name || payload.plant || payload.unit || existing.plantName || 'Bawal';
    const nowIso = new Date().toISOString();

    const updated = {
        ...existing,
        topic: title,
        requisitionName: title,
        requisition_name: title,
        description: payload.description !== undefined ? payload.description : existing.description,
        department: payload.department !== undefined ? payload.department : (formData.deptt || existing.department),
        section: payload.section !== undefined ? payload.section : existing.section,
        plantName,
        plant_name: plantName,
        unit: plantName,
        status,
        completionStatus,
        completedAt: completionStatus === 'Complete' ? (payload.completedAt || existing.completedAt || nowIso) : (existing.completedAt || ''),
        completedBy: completionStatus === 'Complete' ? (payload.completedBy || payload.updatedBy || existing.completedBy || '') : (existing.completedBy || ''),
        approvedBy,
        submittedToAdmin: payload.submittedToAdmin !== undefined ? Boolean(payload.submittedToAdmin) : Boolean(existing.submittedToAdmin),
        submittedBy: payload.submittedBy !== undefined ? payload.submittedBy : (existing.submittedBy || ''),
        submittedById: payload.submittedById !== undefined ? payload.submittedById : (existing.submittedById || ''),
        submittedAt: payload.submittedAt !== undefined ? payload.submittedAt : (existing.submittedAt || ''),
        emailedTo: payload.emailedTo !== undefined ? payload.emailedTo : (existing.emailedTo || ''),
        emailedAt: payload.emailedAt !== undefined ? payload.emailedAt : (existing.emailedAt || ''),
        formData: {
            ...(existing.formData || {}),
            ...(payload.formData || {}),
            approvedBy,
            completionStatus,
        },
        rows: Array.isArray(payload.rows) ? payload.rows : (existing.rows || []),
        updatedAt: nowIso,
    };

    store[bucketKey][idx] = updated;
    writeLocalRequisitionStore(store);
    return hydrateLocalRecord(updated, typeKey, idx);
}

export function deleteLocalRequisition(typeKey, id) {
    const store = readLocalRequisitionStore();
    const bucketKey = getBucketKey(typeKey);
    const target = store[bucketKey].find((r) => String(r.id) === String(id));
    if (!target) return false;
    const existingCompletion = resolveCompletionStatus({ payload: target, formData: target.formData });
    if (existingCompletion === 'Complete') {
        return { blockedComplete: true };
    }
    store[bucketKey] = store[bucketKey].filter((r) => String(r.id) !== String(id));
    writeLocalRequisitionStore(store);
    return true;
}

function listMasterBucket(bucketKey, { plant, search } = {}) {
    const store = readLocalRequisitionStore();
    const list = Array.isArray(store[bucketKey]) ? store[bucketKey] : [];
    const effectivePlant = String(plant || '').trim().toLowerCase();
    const q = String(search || '').trim().toLowerCase();

    return list.filter((item) => {
        if (effectivePlant && effectivePlant !== 'all units' && effectivePlant !== 'all') {
            const recPlant = String(item.plantName || item.unit || item.plant || 'Bawal').trim().toLowerCase();
            if (recPlant !== effectivePlant) return false;
        }
        if (q) {
            const hay = Object.values(item)
                .filter((v) => typeof v === 'string' || typeof v === 'number')
                .join(' ')
                .toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
}

export function listLocalTestingMethods(filters = {}) {
    return listMasterBucket('testingMethods', filters);
}

export function createLocalTestingMethod(payload = {}) {
    const store = readLocalRequisitionStore();
    const nowIso = new Date().toISOString();
    const plantName = payload.plantName || payload.unit || payload.plant || 'Bawal';
    const displayName = payload.name || payload.methodName || payload.fileName || '';
    const uploadDate = payload.uploadingDate || payload.date || nowIso;
    const record = {
        id: payload.id || `tm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: displayName,
        methodName: payload.methodName || displayName,
        methodCode: payload.methodCode || '',
        format: String(payload.format || '').toUpperCase(),
        uploadingDate: uploadDate,
        fileUrl: payload.fileUrl || '',
        fileName: payload.fileName || '',
        fileSize: Number(payload.fileSize) || 0,
        mimeType: payload.mimeType || '',
        parameter: payload.parameter || '',
        specification: payload.specification || '',
        equipment: payload.equipment || '',
        department: payload.department || '',
        plantName,
        unit: plantName,
        documentRef: payload.documentRef || '',
        remarks: payload.remarks || '',
        date: payload.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        createdByName: payload.createdByName || 'Authorized User',
        createdById: payload.createdById || 'USER',
        createdAt: nowIso,
        updatedAt: nowIso,
    };
    store.testingMethods.unshift(record);
    writeLocalRequisitionStore(store);
    return record;
}

export function updateLocalTestingMethod(id, payload = {}) {
    const store = readLocalRequisitionStore();
    const idx = store.testingMethods.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;
    const existing = store.testingMethods[idx];
    const plantName = payload.plantName || payload.unit || payload.plant || existing.plantName || 'Bawal';
    const nextName = payload.name !== undefined ? payload.name : (payload.methodName !== undefined ? payload.methodName : (existing.name || existing.methodName || ''));
    const updated = {
        ...existing,
        ...payload,
        id: existing.id,
        name: nextName,
        methodName: payload.methodName !== undefined ? payload.methodName : nextName,
        plantName,
        unit: plantName,
        updatedAt: new Date().toISOString(),
    };
    store.testingMethods[idx] = updated;
    writeLocalRequisitionStore(store);
    return updated;
}

export function deleteLocalTestingMethod(id) {
    const store = readLocalRequisitionStore();
    const prevLen = store.testingMethods.length;
    store.testingMethods = store.testingMethods.filter((r) => String(r.id) !== String(id));
    if (store.testingMethods.length === prevLen) return false;
    writeLocalRequisitionStore(store);
    return true;
}

export function listLocalSupplierTestReports(filters = {}) {
    return listMasterBucket('supplierTestReports', filters);
}

export function createLocalSupplierTestReport(payload = {}) {
    const store = readLocalRequisitionStore();
    const nowIso = new Date().toISOString();
    const plantName = payload.plantName || payload.unit || payload.plant || 'Bawal';
    const displayName = payload.name || payload.reportNo || payload.supplierName || payload.fileName || '';
    const uploadDate = payload.uploadingDate || payload.testDate || payload.date || nowIso;
    const record = {
        id: payload.id || `str-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: displayName,
        reportNo: payload.reportNo || displayName,
        supplierName: payload.supplierName || '',
        format: String(payload.format || '').toUpperCase(),
        uploadingDate: uploadDate,
        fileUrl: payload.fileUrl || '',
        fileName: payload.fileName || '',
        fileSize: Number(payload.fileSize) || 0,
        mimeType: payload.mimeType || '',
        partName: payload.partName || '',
        partNo: payload.partNo || '',
        lotNo: payload.lotNo || '',
        testDate: payload.testDate || new Date().toISOString().slice(0, 10),
        resultStatus: payload.resultStatus || 'Pending',
        documentRef: payload.documentRef || '',
        remarks: payload.remarks || '',
        plantName,
        unit: plantName,
        department: payload.department || '',
        date: payload.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        createdByName: payload.createdByName || 'Authorized User',
        createdById: payload.createdById || 'USER',
        createdAt: nowIso,
        updatedAt: nowIso,
    };
    store.supplierTestReports.unshift(record);
    writeLocalRequisitionStore(store);
    return record;
}

export function updateLocalSupplierTestReport(id, payload = {}) {
    const store = readLocalRequisitionStore();
    const idx = store.supplierTestReports.findIndex((r) => String(r.id) === String(id));
    if (idx === -1) return null;
    const existing = store.supplierTestReports[idx];
    const plantName = payload.plantName || payload.unit || payload.plant || existing.plantName || 'Bawal';
    const nextName = payload.name !== undefined ? payload.name : (payload.reportNo !== undefined ? payload.reportNo : (existing.name || existing.reportNo || ''));
    const updated = {
        ...existing,
        ...payload,
        id: existing.id,
        name: nextName,
        reportNo: payload.reportNo !== undefined ? payload.reportNo : nextName,
        plantName,
        unit: plantName,
        updatedAt: new Date().toISOString(),
    };
    store.supplierTestReports[idx] = updated;
    writeLocalRequisitionStore(store);
    return updated;
}

export function deleteLocalSupplierTestReport(id) {
    const store = readLocalRequisitionStore();
    const prevLen = store.supplierTestReports.length;
    store.supplierTestReports = store.supplierTestReports.filter((r) => String(r.id) !== String(id));
    if (store.supplierTestReports.length === prevLen) return false;
    writeLocalRequisitionStore(store);
    return true;
}

