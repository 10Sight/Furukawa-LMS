import test from 'node:test';
import assert from 'node:assert/strict';
import { canActOnRow, matchesDaily5MRouting, extractUserIdSet, resolveApprovableSources, isDaily5MQueueAdmin, summarizeApprovalGroups } from './daily5mRouting.js';

// Dept A (1) approves Dept B (2); Section B2 (22) overrides to Dept C (3); Section B3 (23) routes to
// Dept A + Section A1 (11) + Line 100. Dept D (4) has no routing.
const departments = [
    { id: 1, name: 'A' },
    { id: 2, name: 'B', daily5mApproverDeptId: 1 },
    { id: 3, name: 'C' },
    { id: 4, name: 'D' },
];
const sections = [
    { id: 11, name: 'A1', departmentId: 1 },
    { id: 21, name: 'B1', departmentId: 2 },
    { id: 22, name: 'B2', departmentId: 2, daily5mApproverDeptId: 3 },
    { id: 23, name: 'B3', departmentId: 2, daily5mApproverDeptId: 1, daily5mApproverSectionId: 11, daily5mApproverLineId: 100 },
    { id: 41, name: 'D1', departmentId: 4 },
    { id: 42, name: 'D2', departmentId: 4 },
];
// Mirrors canView5MRecord for a restricted user
const ownScopeOf = (user) => (deptId, sectionId) => {
    const depts = extractUserIdSet(user.departmentId, user.departments);
    const secs = extractUserIdSet(user.sectionId, user.sections);
    return depts.has(deptId) && (secs.size === 0 || secs.has(String(sectionId)));
};
const resolve = (user) => resolveApprovableSources(user, departments, sections, ownScopeOf(user));
const deptIds = (scope) => scope.approvableDepartments.map(d => d.id);

test('extractUserIdSet accepts ids and {id}/{_id} objects and drops empty values', () => {
    assert.deepEqual([...extractUserIdSet(1, [2, { id: 3 }, { _id: '4' }, null, ''])], ['1', '2', '3', '4']);
    assert.equal(extractUserIdSet(null, undefined).size, 0);
});

test('object-shaped assignments now match routing', () => {
    const user = { id: 9, departmentId: null, departments: [{ id: 1 }] };
    assert.equal(matchesDaily5MRouting(user, departments[1], sections[1]), true);
    assert.equal(canActOnRow(user, 5, departments[1], sections[1]).allowed, true);
});

test('Dept A approver gets Dept B except Section B2, and B3 only on the routed line', () => {
    const user = { id: 9, departmentId: 1, sectionId: 11, lineId: 100 };
    const scope = resolve(user);
    assert.equal(scope.mode, 'SCOPED');
    assert.deepEqual(scope.deptExclusions, [{ deptId: '2', sectionIds: ['22'] }]);
    const deptB = scope.approvableDepartments.find(d => d.id === '2');
    assert.equal(deptB.isRouted, true);
    assert.deepEqual(deptB.sections.map(s => s.id), ['21', '23']);

    const otherLine = resolve({ ...user, lineId: 200 });
    assert.deepEqual(otherLine.deptExclusions, [{ deptId: '2', sectionIds: ['22', '23'] }]);
});

test('Dept C approver gets only Section B2 of Dept B', () => {
    const scope = resolve({ id: 9, departmentId: 3 });
    assert.deepEqual(scope.deptInclusions, [{ deptId: '2', sectionIds: ['22'] }]);
    assert.deepEqual(scope.wholeDeptIds, ['3']);
});

test('Dept B user cannot approve Dept B sheets routed away from it', () => {
    const scope = resolve({ id: 9, departmentId: 2 });
    assert.equal(scope.mode, 'NONE');
});

test('unrouted own department follows the write-access scope, including section limits', () => {
    assert.deepEqual(resolve({ id: 9, departmentId: 4 }).wholeDeptIds, ['4']);
    const sectionLimited = resolve({ id: 9, departmentId: 4, sectionId: 41 });
    assert.deepEqual(sectionLimited.deptInclusions, [{ deptId: '4', sectionIds: ['41'] }]);
    assert.equal(sectionLimited.approvableDepartments[0].isRouted, false);
});

test('isAdmin bypasses routing and gets everything; a user with no assignments gets nothing', () => {
    const admin = { id: 1, isAdmin: true };
    assert.equal(resolveApprovableSources(admin, departments, sections, () => true).mode, 'ALL');
    assert.equal(resolve({ id: 9 }).mode, 'NONE');
});

test('role ADMIN without isAdmin is still bound by routing, like canActOnRow', () => {
    const roleAdmin = { id: 1, role: 'ADMIN', departmentId: 4 };
    const scope = resolveApprovableSources(roleAdmin, departments, sections, () => true);
    assert.equal(scope.mode, 'SCOPED');
    assert.deepEqual(deptIds(scope), ['1', '3', '4']);
});

// The queue as the controller builds it: full admins keep the global own scope and bypass routing;
// everyone else is checked against their own assignments with isAdmin cleared.
const resolveQueue = (user, globalOwnScope = () => true) => {
    const admin = isDaily5MQueueAdmin(user);
    return resolveApprovableSources(user, departments, sections, admin ? globalOwnScope : ownScopeOf(user), { bypassRouting: admin });
};

test('isDaily5MQueueAdmin: system and legacy admins yes, custom-role admin layout no', () => {
    assert.equal(isDaily5MQueueAdmin({ role: 'ADMIN' }), true);
    assert.equal(isDaily5MQueueAdmin({ role: 'superadmin' }), true);
    assert.equal(isDaily5MQueueAdmin({ role: 'STUDENT', isAdmin: true }), true);
    assert.equal(isDaily5MQueueAdmin({ role: 'CUSTOM', isAdmin: true, customRoleId: 7 }), false);
    assert.equal(isDaily5MQueueAdmin({ role: 'CUSTOM', isAdmin: false }), false);
    assert.equal(isDaily5MQueueAdmin(null), false);
});

test('custom-role user with an admin layout sees only own plus routed departments', () => {
    const user = { id: 9, role: 'CUSTOM', isAdmin: true, customRoleId: 7, departmentId: 1, sectionId: 11, lineId: 100 };
    const scope = resolveQueue(user);
    assert.notEqual(scope.mode, 'ALL');
    assert.deepEqual(deptIds(scope), ['1', '2']);
    assert.deepEqual(scope.approvableDepartments.map(d => d.isRouted), [false, true]);
    // B2 routes to Dept C, so it stays out even though the user carries isAdmin
    assert.deepEqual(scope.approvableDepartments[1].sections.map(s => s.id), ['21', '23']);
});

test('custom-role user without assignments or routes gets nothing', () => {
    const scope = resolveQueue({ id: 9, role: 'CUSTOM', isAdmin: true, customRoleId: 7 });
    assert.equal(scope.mode, 'NONE');
});

test('system ADMIN and legacy isAdmin users still get every department', () => {
    assert.equal(resolveQueue({ id: 1, role: 'ADMIN', isAdmin: true }).mode, 'ALL');
    assert.equal(resolveQueue({ id: 1, role: 'STUDENT', isAdmin: true }).mode, 'ALL');
});

test('without the option the routing bypass still follows user.isAdmin', () => {
    const user = { id: 9, role: 'CUSTOM', isAdmin: true, departmentId: 3 };
    assert.equal(resolveApprovableSources(user, departments, sections, () => true).mode, 'ALL');
});

test('summarizeApprovalGroups adds counts per department and own + routed = all', () => {
    const user = { id: 9, role: 'CUSTOM', isAdmin: true, customRoleId: 7, departmentId: 1, sectionId: 11, lineId: 100 };
    const scope = resolveQueue(user);
    const { departments: list, groupTotals } = summarizeApprovalGroups(scope.approvableDepartments, [
        { departmentId: 1, pending: 2, approved: 1, rejected: 0 },
        { departmentId: '2', pending: '3', approved: 0, rejected: 4 },
    ]);
    assert.deepEqual(list.map(d => d.counts.pending), [2, 3]);
    assert.deepEqual(groupTotals.own, { pending: 2, approved: 1, rejected: 0 });
    assert.deepEqual(groupTotals.routed, { pending: 3, approved: 0, rejected: 4 });
    assert.deepEqual(groupTotals.all, { pending: 5, approved: 1, rejected: 4 });
    // A department without sheets shows zero; no rows at all gives zero totals
    assert.deepEqual(summarizeApprovalGroups([{ id: '4', isRouted: false }], null).groupTotals.all, { pending: 0, approved: 0, rejected: 0 });
});

test('sections are marked own or routed', () => {
    // Dept A user with section A1 only: A1 is theirs; all of Dept B came through routing
    const user = { id: 9, role: 'CUSTOM', isAdmin: true, customRoleId: 7, departmentId: 1, sectionId: 11, lineId: 100 };
    const scope = resolveQueue(user);
    assert.deepEqual(scope.approvableDepartments.map(d => d.sections.map(s => [s.id, s.isRouted])), [[['11', false]], [['21', true], ['23', true]]]);
    // Dept D user without section assignments owns every D section
    const dUser = { id: 8, role: 'CUSTOM', departmentId: 4 };
    assert.deepEqual(resolveQueue(dUser).approvableDepartments[0].sections.map(s => s.isRouted), [false, false]);
});

test('summarizeApprovalGroups counts sections, and department counts include sheets without a section', () => {
    const user = { id: 9, role: 'CUSTOM', isAdmin: true, customRoleId: 7, departmentId: 1, sectionId: 11, lineId: 100 };
    const scope = resolveQueue(user);
    const { departments: list, groupTotals } = summarizeApprovalGroups(scope.approvableDepartments, [
        { departmentId: '2', sectionId: '21', pending: 2, approved: 0, rejected: 1 },
        { departmentId: '2', sectionId: '23', pending: 1, approved: 0, rejected: 0 },
        { departmentId: '2', sectionId: null, pending: 4, approved: 0, rejected: 0 },
        { departmentId: '1', sectionId: '11', pending: 0, approved: 3, rejected: 0 },
    ]);
    const deptB = list.find(d => d.id === '2');
    assert.deepEqual(deptB.sections.map(s => [s.id, s.counts.pending]), [['21', 2], ['23', 1]]);
    assert.equal(deptB.counts.pending, 7);
    assert.deepEqual(list.find(d => d.id === '1').sections[0].counts, { pending: 0, approved: 3, rejected: 0 });
    assert.deepEqual(groupTotals.routed, { pending: 7, approved: 0, rejected: 1 });
    assert.deepEqual(groupTotals.all, { pending: 7, approved: 3, rejected: 1 });
});
