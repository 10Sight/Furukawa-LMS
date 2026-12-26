/**
 * Shared helpers to parse and synchronize checksheet approval metadata
 * (`Approved`, `Rejected`, `Pending`) across SQL requisition models.
 */

export function parseApprovalDetails(approvedBy = '', recordStatus = '') {
    const rawApproved = String(approvedBy || '').trim();
    const rawStatus = String(recordStatus || '').trim();

    const match = rawApproved.match(
        /^(.*?)\s*\(([^)]+)\)\s*-\s*(Approved|Rejected)(?:\s*\|\s*Reason:\s*(.*))?$/i
    );

    if (match) {
        const statusWord = match[3].toLowerCase() === 'approved' ? 'Approved' : 'Rejected';
        return {
            approvalStatus: statusWord,
            approvalName: match[1].trim(),
            approvalDate: match[2].trim(),
            rejectionReason: (match[4] || '').trim(),
        };
    }

    if (rawStatus.toLowerCase() === 'approved') {
        return {
            approvalStatus: 'Approved',
            approvalName: '',
            approvalDate: '',
            rejectionReason: '',
        };
    }

    if (rawStatus.toLowerCase() === 'rejected' || rawStatus.toLowerCase() === 'reject') {
        return {
            approvalStatus: 'Rejected',
            approvalName: '',
            approvalDate: '',
            rejectionReason: '',
        };
    }

    return {
        approvalStatus: '',
        approvalName: '',
        approvalDate: '',
        rejectionReason: '',
    };
}

export function resolveCompletionStatus({ payload = {}, formData = {}, existing = null } = {}) {
    const candidates = [
        payload.completionStatus,
        formData?.completionStatus,
        payload.status,
        existing?.completionStatus,
        existing?.formData?.completionStatus,
        existing?.status,
    ];
    for (const val of candidates) {
        const norm = String(val || '').trim().toLowerCase();
        if (norm === 'complete' || norm === 'completed') {
            return 'Complete';
        }
        if (norm === 'ongoing') {
            return 'Ongoing';
        }
    }
    return 'Ongoing';
}

export function resolvePersistedApproval({ payload = {}, formData = {}, existing = null } = {}) {
    const existingApprovedBy = existing?.formData?.approvedBy ?? existing?.approved_by ?? '';
    const existingStatus = existing?.status ?? 'Active';

    const rawApprovedBy =
        formData.approvedBy !== undefined
            ? formData.approvedBy
            : payload.approvedBy !== undefined
                ? payload.approvedBy
                : payload.approved_by !== undefined
                    ? payload.approved_by
                    : existingApprovedBy;

    const approvalStatusInput = formData.approvalStatus ?? payload.approvalStatus;
    const rejectionReasonInput = formData.rejectionReason ?? payload.rejectionReason;
    const approvalNameInput = formData.approvalName ?? payload.approvalName;
    const approvalDateInput = formData.approvalDate ?? payload.approvalDate;

    let approvedBy = rawApprovedBy || '';
    if (
        approvalStatusInput === 'Rejected' &&
        rejectionReasonInput &&
        !String(approvedBy).includes('| Reason:')
    ) {
        const base =
            approvedBy ||
            `${approvalNameInput || 'Authorized User'} (${approvalDateInput || ''}) - Rejected`;
        approvedBy = `${base} | Reason: ${String(rejectionReasonInput).trim()}`;
    }

    const derived = parseApprovalDetails(approvedBy, payload.status ?? existingStatus);
    const effectiveApprovalStatus =
        approvalStatusInput === 'Approved'
            ? 'Approved'
            : approvalStatusInput === 'Rejected' || approvalStatusInput === 'Reject'
                ? 'Rejected'
                : derived.approvalStatus;

    const completionStatus = resolveCompletionStatus({ payload, formData, existing });

    let status = payload.status !== undefined ? payload.status : existingStatus;
    if (completionStatus === 'Complete') {
        status = 'Complete';
    } else if (effectiveApprovalStatus === 'Approved') {
        status = 'Approved';
    } else if (effectiveApprovalStatus === 'Rejected') {
        status = 'Rejected';
    } else if (!status || String(status).toLowerCase() === 'complete' || String(status).toLowerCase() === 'completed') {
        status = 'Active';
    }

    return {
        approvedBy,
        status,
        approvalStatus: effectiveApprovalStatus,
        completionStatus,
    };
}

/**
 * True for Admins and SuperAdmins, and for users whose role has the given permission.
 */
export function hasPermission(user, permission) {
    if (!user || typeof user !== 'object') return false;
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

    let perms = user.customRole?.permissions;
    if (typeof perms === 'string') {
        try {
            perms = JSON.parse(perms);
        } catch {
            perms = [];
        }
    }
    return Array.isArray(perms) && perms.includes(permission);
}

/**
 * Checks whether the authenticated user has Admin or Requisition Approver authority.
 */
export function hasRequisitionAdminAuthority(user) {
    return hasPermission(user, 'requisition:approve');
}

/**
 * Returns true when an update payload attempts to mark a requisition Complete.
 */
export function isCompletionRequest(payload = {}) {
    if (!payload || typeof payload !== 'object') return false;
    const candidates = [
        payload.completionStatus,
        payload.formData?.completionStatus,
        payload.status,
    ];
    return candidates.some((val) => {
        const norm = String(val || '').trim().toLowerCase();
        return norm === 'complete' || norm === 'completed';
    });
}


