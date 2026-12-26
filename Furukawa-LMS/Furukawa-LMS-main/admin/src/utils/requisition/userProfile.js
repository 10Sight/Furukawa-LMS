/** Name of a user as shown in "Created by", e.g. "Asha Rao (FM102)". */
export function getUserDisplayName(user) {
    const name = user?.fullName || user?.name || user?.userName || user?.username;
    if (!name) return '';
    const code = getUserCode(user);
    return code ? `${name} (${code})` : name;
}

export function getUserCode(user) {
    return user?.empCode || user?.employeeId || user?.empId || user?.id || '';
}

const nameOf = (value) => (typeof value === 'string' ? value : value?.name || '');
const nameById = (list, id) => (id ? list.find((entry) => String(entry.id) === String(id))?.name || '' : '');

/**
 * Department and section names of a user. The ids are matched against the master lists first,
 * because the names stored on the user can be out of date after a rename.
 */
export function getUserDepartmentAndSection(user, departments, sections) {
    return {
        department: (nameById(departments, user?.departmentId) || user?.deptName || nameOf(user?.department)).trim(),
        section: (nameById(sections, user?.sectionId) || user?.sectionName || nameOf(user?.section)).trim(),
    };
}
