// Single source of truth for Daily 5M approval routing, imported directly (no build step)
// by both server/controllers/daily5MRecord.controller.js and
// admin/src/pages/CMS/Daily5MRecording.jsx. Keeping the rule in one place means the client's
// approve/reject button visibility can never drift from what the server actually enforces.
// Pure and dependency-free so it works unmodified under both Node ESM and the Vite bundler.

// A section's own routing overrides its parent department's; department-level routing is the
// fallback when the section has none configured.
export function resolveDaily5MRouting(department, section) {
    if (section && section.daily5mApproverDeptId) {
        return {
            deptId: section.daily5mApproverDeptId,
            sectionId: section.daily5mApproverSectionId || null,
            lineId: section.daily5mApproverLineId || null,
        };
    }

    if (department && department.daily5mApproverDeptId) {
        return {
            deptId: department.daily5mApproverDeptId,
            sectionId: department.daily5mApproverSectionId || null,
            lineId: department.daily5mApproverLineId || null,
        };
    }

    return null;
}

// Whether `user` may approve/reject Daily 5M rows at all: full admins (see isDaily5MQueueAdmin) and
// holders of daily5m:approve. A custom role with an "admin" layout (isAdmin = 1, role 'CUSTOM') needs
// the permission like any other custom role. Only custom roles carry daily5m:approve; no built-in
// role grants it (server/controllers/rolesPermissions.controller.js DEFAULT_ROLES).
export function hasDaily5MApprovePermission(user) {
    if (isDaily5MQueueAdmin(user)) return true;
    const permissions = user?.customRole?.permissions;
    return Array.isArray(permissions) && permissions.includes('daily5m:approve');
}

// Segregation of Duties: can `actingUser` approve/reject a row filled by `rowSubmitterId`,
// sourced from `department` / `section`? Self-approval is never allowed, even for admins.
// The user needs the approve permission (hasDaily5MApprovePermission). Configured routing
// restricts approval to users in the resolved target dept/section/line, unless the acting user
// is a full admin (emergency override for routing only, not for self-approval).
export function canActOnRow(actingUser, rowSubmitterId, department, section) {
    if (rowSubmitterId && String(actingUser.id) === String(rowSubmitterId)) {
        return { allowed: false, reason: "You cannot approve or reject your own submission" };
    }

    if (!hasDaily5MApprovePermission(actingUser)) {
        return { allowed: false, reason: "You do not have permission to approve or reject Daily 5M records" };
    }

    const routing = resolveDaily5MRouting(department, section);
    if (routing) {
        if (isDaily5MQueueAdmin(actingUser)) return { allowed: true };

        const reason = routingMismatchReason(actingUser, routing);
        if (reason) return { allowed: false, reason };
    }

    return { allowed: true };
}

// The user's single assignment plus its multi-assignment list as a set of string ids. List items
// may be plain ids or { id } / { _id } objects; empty values are dropped.
export function extractUserIdSet(single, many) {
    const raw = [single, ...(Array.isArray(many) ? many : [])];
    return new Set(
        raw
            .map((v) => (v && typeof v === "object" ? (v.id ?? v._id) : v))
            .filter((v) => v !== null && v !== undefined && v !== "")
            .map(String)
    );
}

const userAssignmentSets = (user) => ({
    depts: extractUserIdSet(user?.departmentId, user?.departments),
    sections: extractUserIdSet(user?.sectionId, user?.sections),
    lines: extractUserIdSet(user?.lineId, user?.lines),
});

// Why a user with these assignment sets is outside the resolved routing target (dept, then
// optional section/line), or null when they belong to it.
function mismatchReasonForSets(sets, routing) {
    if (!sets.depts.has(String(routing.deptId))) {
        return "You are not authorized to approve or reject records for this department";
    }
    if (routing.sectionId && !sets.sections.has(String(routing.sectionId))) {
        return "You are not authorized to approve or reject records for this section";
    }
    if (routing.lineId && !sets.lines.has(String(routing.lineId))) {
        return "You are not authorized to approve or reject records for this line";
    }
    return null;
}

function routingMismatchReason(user, routing) {
    return mismatchReasonForSets(userAssignmentSets(user), routing);
}

// True only when `department` / `section` has approval routing configured AND `user` belongs to
// the routed dept/section/line. Unlike canActOnRow (which allows everyone when nothing is
// configured), this is safe to use for granting a routed approver read access to a source
// department's records they could not otherwise see.
export function matchesDaily5MRouting(user, department, section) {
    const routing = resolveDaily5MRouting(department, section);
    return Boolean(user && routing) && routingMismatchReason(user, routing) === null;
}

// Full admins for the approval queue: system ADMIN / SUPERADMIN users, and legacy accounts carrying
// the isAdmin flag without a custom role. A custom role whose layout is "admin" also stores
// isAdmin = 1 (role = 'CUSTOM'); those users are limited to their own departments plus the ones
// routed to them, instead of seeing every department.
export function isDaily5MQueueAdmin(user) {
    const role = String(user?.role || '').toUpperCase();
    if (role === 'ADMIN' || role === 'SUPERADMIN') return true;
    return Boolean(user?.isAdmin) && role !== 'CUSTOM';
}

// Departments/sections the approval queue (Pending / Approved / Rejected tabs) shows `user`, and
// which of them they may approve. One pass over the org tree classifies every node twice:
//   - approvable: the user holds the approve permission (`options.canApprove`) and could both open
//     the sheet for editing and pass canActOnRow:
//       routing configured -> the user is in the routed target (or `options.bypassRouting`);
//       no routing         -> `ownScope(departmentId, sectionId)`, the caller's write-access rule
//                             (canView5MRecord on the server), since canActOnRow allows anyone then.
//   - visible: approvable, or `options.canReadAll` (daily5m:read / dashboard_manage), or the user's
//     own scope, or routed to the user (they can open those sheets read-only even without approving).
// Sheets whose section isn't in `sections` (e.g. deleted) follow the department-level answer,
// like canActOnRow does when the section can't be loaded. Self-submission is judged per record by
// the caller.
//
// Returns { visible, approvable, departments, approvableDepartments, classifySource }:
//   visible / approvable: { mode: 'ALL' | 'NONE' | 'SCOPED', wholeDeptIds, deptExclusions,
//     deptInclusions } SQL scope descriptors (Daily5MRecord.buildApprovalScopeClause): wholeDeptIds
//     are departments included in full, deptExclusions [{ deptId, sectionIds }] departments except
//     those sections, deptInclusions [{ deptId, sectionIds }] only those sections. Compressing the
//     tree this way keeps the SQL parameter count at O(D + S) at worst, never O(D * S).
//   departments: visible departments [{ id, name, group, isRouted, canApprove, isViewOnly,
//     sections: [{ same fields }] }] for the filters; approvableDepartments: the same list cut down
//     to approvable departments and sections.
//   group: 'own' when the user is assigned to it (a section is theirs when its department is and they
//     have no section assignments or are assigned to it, as canView5MRecord), else 'routed' when
//     approvable, else 'viewOnly'. The three are disjoint. isRouted === (group === 'routed').
//   classifySource(departmentId, sectionId) -> { group, canApprove } for one record's source, O(1).
// O(U + D + S) time and space.
export function resolveQueueSources(user, departments, sections, ownScope, options = {}) {
    const sets = userAssignmentSets(user);
    const canApproveRole = Boolean(options.canApprove);
    const canReadAll = Boolean(options.canReadAll);
    const bypassRouting = Boolean(options.bypassRouting);
    const sectionsByDept = new Map();
    for (const section of sections || []) {
        const key = String(section.departmentId);
        if (!sectionsByDept.has(key)) sectionsByDept.set(key, []);
        sectionsByDept.get(key).push(section);
    }

    const classify = (department, section) => {
        const own = Boolean(ownScope(String(department.id), section ? String(section.id) : null));
        const routing = resolveDaily5MRouting(department, section);
        const routedToUser = Boolean(routing) && mismatchReasonForSets(sets, routing) === null;
        const canApprove = canApproveRole && (routing ? (bypassRouting || routedToUser) : own);
        return { canApprove, canView: canApprove || canReadAll || own || routedToUser };
    };

    const newScope = () => ({ mode: 'SCOPED', wholeDeptIds: [], deptExclusions: [], deptInclusions: [], everything: true });
    const addToScope = (scope, deptId, whole, allowed, denied) => {
        if (whole && denied.length === 0) scope.wholeDeptIds.push(deptId);
        else if (whole) scope.deptExclusions.push({ deptId, sectionIds: denied });
        else if (allowed.length > 0) scope.deptInclusions.push({ deptId, sectionIds: allowed });
        if (!whole || denied.length > 0) scope.everything = false;
    };
    const finishScope = ({ everything, ...scope }) => {
        const empty = scope.wholeDeptIds.length + scope.deptExclusions.length + scope.deptInclusions.length === 0;
        if (empty) return { ...scope, mode: 'NONE' };
        // Every known source is in: no filter needed (also covers sheets of unknown departments)
        if (everything) return { ...scope, mode: 'ALL' };
        return scope;
    };
    const groupOf = (assigned, canApprove) => (assigned ? 'own' : canApprove ? 'routed' : 'viewOnly');
    const node = (id, name, group, canApprove) => ({
        id, name, group, isRouted: group === 'routed', canApprove, isViewOnly: !canApprove,
    });

    const visible = newScope();
    const approvable = newScope();
    const result = { departments: [], approvableDepartments: [] };
    // deptId -> { assigned, canApprove (department level), sections: Map<sectionId, { group, canApprove }> }
    const lookup = new Map();
    for (const department of departments || []) {
        const deptId = String(department.id);
        const assigned = sets.depts.has(deptId);
        const whole = classify(department, null);
        const sectionInfo = new Map();
        const view = { allowed: [], denied: [] };
        const approve = { allowed: [], denied: [] };
        const visibleSections = [];
        for (const section of sectionsByDept.get(deptId) || []) {
            const sectionId = String(section.id);
            const { canApprove, canView } = classify(department, section);
            const sectionAssigned = assigned && (sets.sections.size === 0 || sets.sections.has(sectionId));
            const group = groupOf(sectionAssigned, canApprove);
            sectionInfo.set(sectionId, { group, canApprove });
            (canView ? view.allowed : view.denied).push(sectionId);
            (canApprove ? approve.allowed : approve.denied).push(sectionId);
            if (canView) visibleSections.push(node(sectionId, section.name, group, canApprove));
        }
        lookup.set(deptId, { assigned, canApprove: whole.canApprove, sections: sectionInfo });
        addToScope(visible, deptId, whole.canView, view.allowed, view.denied);
        addToScope(approvable, deptId, whole.canApprove, approve.allowed, approve.denied);
        if (!whole.canView && visibleSections.length === 0) continue;

        const deptCanApprove = whole.canApprove || approve.allowed.length > 0;
        const entry = { ...node(deptId, department.name, groupOf(assigned, deptCanApprove), deptCanApprove), sections: visibleSections };
        result.departments.push(entry);
        if (deptCanApprove) {
            result.approvableDepartments.push({ ...entry, sections: visibleSections.filter(s => s.canApprove) });
        }
    }

    const approvableScope = finishScope(approvable);
    const classifySource = (departmentId, sectionId) => {
        const info = lookup.get(String(departmentId));
        if (!info) {
            // A department missing from the list: only an "everything" approver may act on it
            const canApprove = approvableScope.mode === 'ALL';
            return { group: canApprove ? 'routed' : 'viewOnly', canApprove };
        }
        const section = sectionId !== null && sectionId !== undefined && sectionId !== ''
            ? info.sections.get(String(sectionId))
            : undefined;
        if (section) return section;
        return { group: groupOf(info.assigned, info.canApprove), canApprove: info.canApprove };
    };

    return { ...result, visible: finishScope(visible), approvable: approvableScope, classifySource };
}

const APPROVAL_COUNT_KEYS = ['pending', 'approved', 'rejected'];
const zeroCounts = () => ({ pending: 0, approved: 0, rejected: 0 });

const addCounts = (target, counts) => { for (const key of APPROVAL_COUNT_KEYS) target[key] += counts[key]; };
const sourceKey = (departmentId, sectionId) => `${departmentId}|${sectionId ?? ''}`;

// Adds per-tab sheet counts to each listed department and section, and totals them per group.
// `countsBySource` is [{ departmentId, sectionId, pending, approved, rejected }], one row per
// source department + section (sectionId null for sheets without one); rows without sectionId
// count for the department only.
// Department counts include all their sheets, also those without a (known) section, so a
// department's sections may add up to less than its own count. The groups (`group` from
// resolveQueueSources: own / routed / viewOnly; isRouted for entries without one) are disjoint, so
// they add up to all listed departments; `all` also counts sheets of departments missing from the
// list (full admins and all-department readers only).
// O(D + S + R): two Maps built from the rows in one pass, one pass over departments and sections.
export function summarizeApprovalGroups(listedDepartments, countsBySource) {
    const byDept = new Map();
    const bySection = new Map();
    const all = zeroCounts();
    for (const row of countsBySource || []) {
        const counts = zeroCounts();
        for (const key of APPROVAL_COUNT_KEYS) counts[key] = Number(row?.[key]) || 0;
        addCounts(all, counts);
        const deptId = String(row?.departmentId);
        if (!byDept.has(deptId)) byDept.set(deptId, zeroCounts());
        addCounts(byDept.get(deptId), counts);
        if (row?.sectionId !== null && row?.sectionId !== undefined && row?.sectionId !== '') {
            const key = sourceKey(deptId, String(row.sectionId));
            if (!bySection.has(key)) bySection.set(key, zeroCounts());
            addCounts(bySection.get(key), counts);
        }
    }
    const groupTotals = { own: zeroCounts(), routed: zeroCounts(), viewOnly: zeroCounts(), all };
    const departments = (listedDepartments || []).map((department) => {
        const counts = byDept.get(String(department.id)) || zeroCounts();
        const group = groupTotals[department.group] ? department.group : (department.isRouted ? 'routed' : 'own');
        addCounts(groupTotals[group], counts);
        const sections = (department.sections || []).map((section) => ({
            ...section,
            counts: bySection.get(sourceKey(String(department.id), String(section.id))) || zeroCounts(),
        }));
        return { ...department, counts, sections };
    });
    return { departments, groupTotals };
}
