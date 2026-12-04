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

// Segregation of Duties: can `actingUser` approve/reject a row filled by `rowSubmitterId`,
// sourced from `department` / `section`? Self-approval is never allowed, even for admins.
// Configured routing restricts approval to users in the resolved target dept/section/line,
// unless the acting user is an admin (emergency override for routing only, not for self-approval).
export function canActOnRow(actingUser, rowSubmitterId, department, section) {
    if (rowSubmitterId && String(actingUser.id) === String(rowSubmitterId)) {
        return { allowed: false, reason: "You cannot approve or reject your own submission" };
    }

    const routing = resolveDaily5MRouting(department, section);
    if (routing) {
        if (actingUser.isAdmin) return { allowed: true };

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

// Which source departments/sections `user` can approve sheets of, for the approval queue.
// A source is approvable when the user could both open the sheet for editing and pass canActOnRow:
//   - routing configured -> the user is in the routed target (admins, `user.isAdmin`, bypass routing
//     exactly as canActOnRow does);
//   - no routing         -> `ownScope(departmentId, sectionId)`, the caller's write-access rule
//     (canView5MRecord on the server), since canActOnRow itself allows anyone then.
// Sheets whose section isn't in `sections` (e.g. deleted) follow the department-level answer,
// like canActOnRow does when the section can't be loaded. Self-submitted sheets are filtered by
// the caller.
//
// Returns { mode: 'ALL' | 'NONE' | 'SCOPED', wholeDeptIds, deptExclusions, deptInclusions,
// approvableDepartments }: wholeDeptIds are departments approvable in full, deptExclusions
// [{ deptId, sectionIds }] departments approvable except some sections, deptInclusions
// [{ deptId, sectionIds }] departments where only those sections are approvable.
// approvableDepartments [{ id, name, isRouted, sections: [{ id, name }] }] feeds the filters.
export function resolveApprovableSources(user, departments, sections, ownScope) {
    const sets = userAssignmentSets(user);
    const sectionsByDept = new Map();
    for (const section of sections || []) {
        const key = String(section.departmentId);
        if (!sectionsByDept.has(key)) sectionsByDept.set(key, []);
        sectionsByDept.get(key).push(section);
    }

    const isApprovable = (department, section) => {
        const routing = resolveDaily5MRouting(department, section);
        if (routing) return Boolean(user?.isAdmin) || mismatchReasonForSets(sets, routing) === null;
        return Boolean(ownScope(String(department.id), section ? String(section.id) : null));
    };

    const result = { mode: 'SCOPED', wholeDeptIds: [], deptExclusions: [], deptInclusions: [], approvableDepartments: [] };
    let everything = true;
    for (const department of departments || []) {
        const deptId = String(department.id);
        const children = sectionsByDept.get(deptId) || [];
        const wholeDept = isApprovable(department, null);
        const allowed = [];
        const denied = [];
        for (const section of children) (isApprovable(department, section) ? allowed : denied).push(section);

        if (wholeDept && denied.length === 0) result.wholeDeptIds.push(deptId);
        else if (wholeDept) result.deptExclusions.push({ deptId, sectionIds: denied.map(s => String(s.id)) });
        else if (allowed.length > 0) result.deptInclusions.push({ deptId, sectionIds: allowed.map(s => String(s.id)) });
        if (!wholeDept || denied.length > 0) everything = false;
        if (!wholeDept && allowed.length === 0) continue;

        result.approvableDepartments.push({
            id: deptId,
            name: department.name,
            isRouted: !sets.depts.has(deptId),
            sections: allowed.map(s => ({ id: String(s.id), name: s.name })),
        });
    }

    if (result.approvableDepartments.length === 0) return { ...result, mode: 'NONE' };
    // Every known source is approvable: no filter needed (also covers sheets of unknown departments)
    if (everything) return { ...result, mode: 'ALL' };
    return result;
}
