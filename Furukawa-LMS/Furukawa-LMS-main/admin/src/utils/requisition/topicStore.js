export const createEmptyFormData = () => ({
    date: '',
    time: '',
    projectName: '',
    submissionFrequency: '',
    partName: '',
    partNo: '',
    productType: '',
    lotNo: '',
    nosOfSample: '',
    requestedName: '',
    receivedBy: '',
    receivedByName: '',
    purpose: '',
    deptt: '',
    requestBy: '',
    approvedBy: '',
    approvalStatus: '',
    approvalName: '',
    approvalDate: '',
    rejectionReason: '',
    acceptanceStatus: '',
    acceptanceName: '',
    acceptanceDate: '',
});

export const createEmptyRows = (count = 5) =>
    Array.from({ length: count }, (_, idx) => ({
        sNo: `${idx + 1}`,
        characteristics: '',
        specified: '',
        actual: '',
        status: '',
        machineName: '',
        remarks: '',
    }));

export const createEmptyEventTestFormData = () => ({
    date: '',
    time: '',
    newDevelopment: false,
    carv: false,
    runningPart: false,
    newApplicator: false,
    projectName: '',
    submissionFrequency: '',
    partName: '',
    partNo: '',
    productType: '',
    noOfCavity: '',
    lotNo: '',
    nosOfSample: '',
    lotDate: '',
    manufacturingLocation: '',
    materialName: '',
    materialGradeClass: '',
    fmeUniquePart: '',
    fasUniquePart: '',
    customerDirectedPart: '',
    supplierInspectionReport: '',
    supplierInspectionReportSubOption: '',
    supplierInspectionReportAttachment: null,
    mtcReceived: '',
    partApplicabilityMatrixReceived: '',
    testingStandardReceived: '',
    testingMethod: '',
    testingMethodSubOption: '',
    testingMethodAttachment: null,
    jigFixtureRequirement: '',
    ppapDocApplicable: '',
    ppapDocReceived: '',
    requestedName: '',
    receivedBy: '',
    receivedByName: '',
    purposeForTesting: '',
    deptt: '',
    requestBy: '',
    checkedBy: '',
    verifiedBy: '',
    approvedBy: '',
    approvalStatus: '',
    approvalName: '',
    approvalDate: '',
    rejectionReason: '',
    acceptanceStatus: '',
    acceptanceName: '',
    acceptanceDate: '',
});

export const RECEIVED_BY_OPTIONS = [
    'QA Lab Incharge',
    'QA Lab Inspector',
    'QA Lab Technician',
    'QA Lead',
];

export const RECEIVED_BY_NAME_OPTIONS = [
    'Rakesh Sharma',
    'Amit Kumar',
    'Pankaj Kumar',
    'Joy Dastidar',
];

export const createEmptyEventTestRows = (count = 5) =>
    Array.from({ length: count }, (_, idx) => ({
        sNo: `${idx + 1}`,
        requiredTest: '',
        standardName: '',
        actual: '',
        status: '',
        machineName: '',
        remarks: '',
    }));

// Aliases for compatibility
export const createEmptyGeneralTestFormData = createEmptyFormData;
export const createEmptyGeneralTestRows = createEmptyRows;
export const createEmptySheet3FormData = createEmptyEventTestFormData;
export const createEmptySheet3Rows = createEmptyEventTestRows;

export const createBlankTopicSheets = () => {
    const generalSheet = {
        formData: createEmptyFormData(),
        rows: createEmptyRows(5),
    };
    const eventSheet = {
        formData: createEmptyEventTestFormData(),
        rows: createEmptyEventTestRows(5),
    };
    return {
        'General Test': {
            formData: createEmptyFormData(),
            rows: createEmptyRows(5),
        },
        'Event Test': {
            formData: createEmptyEventTestFormData(),
            rows: createEmptyEventTestRows(5),
        },
        'Sheet 1': generalSheet,
        'Sheet 2': generalSheet,
        'Sheet 3': eventSheet,
    };
};

const DEFAULT_TOPICS = [];

const MOCK_TOPIC_NAMES = new Set([
    'dfvasfa',
    'asdv',
    'testing',
    'testing 2',
    'new applicator validation - yp3',
    'carv line changeover test',
    'smg quality batch',
    'pre-production sample - yp5',
    'periodic tensile strength check',
    'smg general qa laboratory verification',
    'routine insulation breakdown check'
]);

const MOCK_IDS = new Set([
    '57c2c5da-515b-4009-80a2-8af5a841134e',
    '7b8e142c-4901-4ec1-9871-3329188a1001',
    '4f67a21b-8012-4aa3-bf72-1188392a5502',
    '992a14e1-2091-4cf1-8812-7801a2399120',
    '1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d',
    '3c51467e-d96b-47cf-9558-f94db9d80f42',
    'bce363ac-6309-432c-9827-79e6018848bd',
    '8d7e6f5a-4b3c-2d1e-0f9a-8b7c6d5e4f3a',
    '7c8d9e0f-1a2b-3c4d-5e6f-7a8b9c0d1e2f',
    '6f5e4d3c-2b1a-0f9e-8d7c-6b5a4f3e2d1c',
]);

export function normalizeSheetRows(rows, isEventTest = false) {
    if (!Array.isArray(rows) || rows.length === 0) {
        return isEventTest ? createEmptyEventTestRows(5) : createEmptyRows(5);
    }

    const isRowEmpty = (r) => {
        if (!r) return true;
        const { sNo: _sNo, ...rest } = r;
        return Object.values(rest).every((v) => !v || String(v).trim() === '');
    };

    const isAllBlank = rows.every(isRowEmpty);

    // If all rows are blank, clamp to default 5 rows
    if (isAllBlank) {
        return isEventTest ? createEmptyEventTestRows(5) : createEmptyRows(5);
    }

    // If rows have content, find the last row containing any user input
    let lastFilledIdx = -1;
    for (let i = rows.length - 1; i >= 0; i--) {
        if (!isRowEmpty(rows[i])) {
            lastFilledIdx = i;
            break;
        }
    }

    // Default to at least 5 rows (trimming trailing blank rows if user hasn't typed in them)
    const targetCount = Math.max(5, lastFilledIdx + 1);
    const clamped = rows.slice(0, targetCount);

    while (clamped.length < 5) {
        const nextIdx = clamped.length;
        clamped.push(
            isEventTest
                ? { sNo: `${nextIdx + 1}`, requiredTest: '', standardName: '', actual: '', status: '', machineName: '', remarks: '' }
                : { sNo: `${nextIdx + 1}`, characteristics: '', specified: '', actual: '', status: '', machineName: '', remarks: '' }
        );
    }

    // Always re-index sNo sequentially to match current array positions
    return clamped.map((r, idx) => ({
        machineName: '',
        ...r,
        sNo: `${idx + 1}`,
    }));
}

const STORAGE_KEY = 'pdca_requisition_topics_v2';
const LEGACY_STORAGE_KEY = 'pdca_requisition_topics_v1';

export function loadStoredTopics() {
    try {
        let raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            raw = localStorage.getItem(LEGACY_STORAGE_KEY);
        }
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                let updated = false;
                const normalized = parsed.map((t) => {
                    let item = t;
                    const defaultSheets = createBlankTopicSheets();
                    if (!item.sheets) {
                        item = { ...item, sheets: defaultSheets };
                        updated = true;
                    } else {
                        let sheetsUpdated = false;
                        const sheets = { ...item.sheets };

                        // Sync General Test and Event Test keys with legacy keys
                        if (!sheets['General Test'] && (sheets['Sheet 1'] || sheets['Sheet 2'])) {
                            sheets['General Test'] = sheets['Sheet 1'] || sheets['Sheet 2'];
                            sheetsUpdated = true;
                        }
                        if (!sheets['Event Test'] && sheets['Sheet 3']) {
                            sheets['Event Test'] = sheets['Sheet 3'];
                            sheetsUpdated = true;
                        }

                        ['General Test', 'Event Test', 'Sheet 1', 'Sheet 2', 'Sheet 3'].forEach((sKey) => {
                            const isEvent = sKey === 'Event Test' || sKey === 'Sheet 3';
                            if (!sheets[sKey]) {
                                sheets[sKey] = defaultSheets[sKey];
                                sheetsUpdated = true;
                            } else {
                                const normalizedRows = normalizeSheetRows(sheets[sKey].rows, isEvent);
                                if (
                                    !Array.isArray(sheets[sKey].rows) ||
                                    sheets[sKey].rows.length !== normalizedRows.length
                                ) {
                                    sheetsUpdated = true;
                                }
                                const currentFormData = sheets[sKey].formData || {};
                                let newFormData = currentFormData;
                                if (
                                    currentFormData.verifiedBy === 'Pankaj Kamra' ||
                                    currentFormData.approvedBy === 'Yadvendar Yadav'
                                ) {
                                    newFormData = {
                                        ...currentFormData,
                                        verifiedBy: currentFormData.verifiedBy === 'Pankaj Kamra' ? '' : currentFormData.verifiedBy,
                                        approvedBy: currentFormData.approvedBy === 'Yadvendar Yadav' ? '' : currentFormData.approvedBy,
                                    };
                                    sheetsUpdated = true;
                                }
                                sheets[sKey] = {
                                    ...sheets[sKey],
                                    rows: normalizedRows,
                                    formData: newFormData,
                                };
                            }
                        });
                        if (sheetsUpdated) {
                            item = { ...item, sheets };
                            updated = true;
                        }
                    }
                    if (!item.requisitionType) {
                        updated = true;
                        if (
                            item.topic === 'Testing' ||
                            item.topic === 'Testing 2' ||
                            item.topic?.toLowerCase().includes('general') ||
                            item.topic?.toLowerCase().includes('routine')
                        ) {
                            return { ...item, requisitionType: 'General Test Requisition' };
                        }
                        return { ...item, requisitionType: 'Event Test Requisition' };
                    }
                    return item;
                });

                // Filter out any mock legacy records from storage
                const cleaned = normalized.filter((item) => {
                    if (!item) return false;
                    if (MOCK_IDS.has(item.id)) return false;
                    const name = (item.topic || item.requisitionName || '').trim().toLowerCase();
                    if (MOCK_TOPIC_NAMES.has(name)) return false;
                    return true;
                });

                if (cleaned.length !== normalized.length || updated) {
                    saveStoredTopics(cleaned);
                }
                return cleaned;
            }
        }
    } catch {
        // Ignore fallback to empty array
    }
    return [];
}

export function saveStoredTopics(topics) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(topics));
    } catch {
        // Ignore quota errors
    }
}

/**
 * Resolves normalized approval details (`Approved`, `Pending`, or `Reject`)
 * from either top-level API fields or nested checksheet `formData`.
 */
export function getRequisitionApprovalInfo(item) {
    if (!item || typeof item !== 'object') {
        return {
            tabStatus: 'Pending',
            approvalStatus: 'Pending',
            approvalName: '',
            approvalDate: '',
            rejectionReason: '',
            approvedBy: '',
        };
    }

    const candidates = [
        item,
        item.formData,
        item.sheets?.['General Test']?.formData,
        item.sheets?.['Event Test']?.formData,
        item.sheets?.['Sheet 1']?.formData,
        item.sheets?.['Sheet 3']?.formData,
    ].filter(Boolean);

    let approvalStatus = '';
    let approvalName = '';
    let approvalDate = '';
    let rejectionReason = '';
    let approvedBy = '';

    for (const src of candidates) {
        if (!approvalStatus && src.approvalStatus) {
            const norm = String(src.approvalStatus).trim().toLowerCase();
            if (norm === 'approved') approvalStatus = 'Approved';
            else if (norm === 'rejected' || norm === 'reject') approvalStatus = 'Rejected';
        }
        if (!approvalName && src.approvalName) approvalName = String(src.approvalName).trim();
        if (!approvalDate && src.approvalDate) approvalDate = String(src.approvalDate).trim();
        if (!rejectionReason && src.rejectionReason) rejectionReason = String(src.rejectionReason).trim();
        if (!approvedBy && (src.approvedBy || src.approved_by)) {
            approvedBy = String(src.approvedBy || src.approved_by).trim();
        }
    }

    if ((!approvalStatus || !approvalName || !approvalDate) && approvedBy) {
        const match = approvedBy.match(
            /^(.*?)\s*\(([^)]+)\)\s*-\s*(Approved|Rejected)(?:\s*\|\s*Reason:\s*(.*))?$/i
        );
        if (match) {
            if (!approvalStatus) {
                approvalStatus = match[3].toLowerCase() === 'approved' ? 'Approved' : 'Rejected';
            }
            if (!approvalName) approvalName = match[1].trim();
            if (!approvalDate) approvalDate = match[2].trim();
            if (!rejectionReason && match[4]) rejectionReason = match[4].trim();
        }
    }

    if (!approvalStatus && item.status) {
        const st = String(item.status).trim().toLowerCase();
        if (st === 'approved') approvalStatus = 'Approved';
        else if (st === 'rejected' || st === 'reject') approvalStatus = 'Rejected';
    }

    const tabStatus =
        approvalStatus === 'Approved'
            ? 'Approved'
            : approvalStatus === 'Rejected'
                ? 'Reject'
                : 'Pending';

    return {
        tabStatus,
        approvalStatus: approvalStatus || 'Pending',
        approvalName,
        approvalDate,
        rejectionReason,
        approvedBy,
    };
}

/**
 * Resolves normalized completion status (`Ongoing` or `Complete`)
 * from either top-level record fields or nested checksheet `formData`.
 */
const ACTIVE_ROW_TEXT_FIELDS = [
    'characteristics',
    'specified',
    'requiredTest',
    'standardName',
    'actual',
    'machineName',
    'remarks',
];

export function areAllActiveRowsDone(rows = []) {
    if (!Array.isArray(rows) || rows.length === 0) return false;
    const activeRows = rows.filter((row) => {
        if (!row || typeof row !== 'object') return false;
        const normStatus = String(row.status || '').trim().toLowerCase();
        if (normStatus === 'in-progress' || normStatus === 'done') return true;
        return ACTIVE_ROW_TEXT_FIELDS.some((field) => String(row[field] || '').trim() !== '');
    });
    if (activeRows.length === 0) return false;
    return activeRows.every((row) => String(row.status || '').trim().toLowerCase() === 'done');
}

export function getRequisitionCompletionStatus(item) {
    if (!item || typeof item !== 'object') return 'Ongoing';

    const candidates = [
        item.completionStatus,
        item.formData?.completionStatus,
        item.sheets?.['General Test']?.formData?.completionStatus,
        item.sheets?.['Event Test']?.formData?.completionStatus,
        item.sheets?.['Sheet 1']?.formData?.completionStatus,
        item.sheets?.['Sheet 3']?.formData?.completionStatus,
        item.status,
    ];

    for (const val of candidates) {
        const norm = String(val || '').trim().toLowerCase();
        if (norm === 'complete' || norm === 'completed') {
            return 'Complete';
        }
    }

    const rowSets = [
        item.rows,
        item.sheets?.['General Test']?.rows,
        item.sheets?.['Event Test']?.rows,
        item.sheets?.['Sheet 1']?.rows,
        item.sheets?.['Sheet 3']?.rows,
    ];
    for (const rows of rowSets) {
        if (areAllActiveRowsDone(rows)) {
            return 'Complete';
        }
    }
    return 'Ongoing';
}

/**
 * Checks whether the current logged-in user has Admin or Role-Based authority
 * to approve/reject requisition checksheets and view Approved/Pending/Rejected pages.
 */
export function hasRequisitionAdminAuthority(user) {
    if (!user) return false;
    if (
        user.isAdmin === true ||
        user.isAdmin === 1 ||
        user.isSuperAdmin === true ||
        user.isSuperAdmin === 1 ||
        user.role === 'ADMIN' ||
        user.role === 'SUPERADMIN'
    ) {
        return true;
    }

    const layout = String(user.customRole?.targetLayout || '').toLowerCase();
    if (layout === 'admin' || layout === 'superadmin') {
        return true;
    }

    const perms = user.customRole?.permissions;
    if (Array.isArray(perms) && perms.includes('requisition:approve')) {
        return true;
    }
    if (typeof perms === 'string') {
        try {
            const parsed = JSON.parse(perms);
            if (Array.isArray(parsed) && parsed.includes('requisition:approve')) return true;
        } catch {
            // Ignore malformed permissions JSON
        }
    }

    return false;
}

/**
 * Resolves Event Test row status:
 * - 'Done' is preserved when selected manually.
 * - 'Not Started' and 'In-Progress' are derived automatically from test progress fields.
 */
export function resolveEventRowStatus(row = {}) {
    if (String(row?.status || '').trim() === 'Done') {
        return 'Done';
    }
    const hasProgress = ['actual', 'machineName', 'remarks'].some(
        (key) => String(row?.[key] || '').trim() !== ''
    );
    return hasProgress ? 'In-Progress' : 'Not Started';
}
