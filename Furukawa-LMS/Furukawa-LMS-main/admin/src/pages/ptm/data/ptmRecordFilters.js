/**
 * ptmRecordFilters.js
 * Comprehensive filtering, visibility, and status classification for PTM sheets.
 * Follows identical business rules as PDCA:
 * 1. Scope tabs: Plant, Department, Self PTM (no CFT).
 * 2. Independent completion:
 *    - Plant: all sheet points
 *    - Department: points assigned to the department (independent completion)
 *    - Self PTM: points assigned to the employee (independent completion)
 * 3. Status: Ongoing (Not-Started, In-Progress, Delay) and Done (Done).
 */

export const PTM_VALID_UNITS = ['Bawal', 'Gujrat', 'All'];

export const PTM_STATUS_OPTIONS = [
  { value: 'Not-Started', label: 'Not-Started', color: 'bg-blue-50 text-blue-800 border-blue-300' },
  { value: 'In-Progress', label: 'In-Progress', color: 'bg-yellow-50 text-yellow-800 border-yellow-300' },
  { value: 'Done', label: 'Done', color: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
  { value: 'Delay', label: 'Delay', color: 'bg-rose-50 text-rose-700 border-rose-300' },
];

export const PTM_STATUS_VALUES = PTM_STATUS_OPTIONS.map((opt) => opt.value);

export const PTM_PHASE_OPTIONS = [
  '1: Plan & Define',
  '2: Product & Process Design',
  '3: Product & Process Development',
  '4: Product & Process Validation',
  '5: Feedback & Corrective Action',
  'Other'
];

export function normalizePtmStatus(status) {
  if (!status) return 'Not-Started';
  const s = String(status).trim().toLowerCase();
  if (s === 'open' || s === 'not-started' || s === 'not started') return 'Not-Started';
  if (s === 'in progress' || s === 'in-progress' || s === 'inprogress') return 'In-Progress';
  if (s === 'closed' || s === 'done' || s === 'completed' || s === 'complete') return 'Done';
  if (s === 'delay' || s === 'delayed') return 'Delay';
  return status;
}

export function normalizeDateToYMD(val) {
  if (!val) return '';
  const lines = String(val)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const text = lines.length > 0 ? lines[lines.length - 1] : '';
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const match = text.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{2}|\d{4})$/);
  if (!match) return '';
  const [, day, month, rawYear] = match;
  const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function getFormattedCurrentDate(dateObj = new Date()) {
  const d = dateObj instanceof Date && !isNaN(dateObj) ? dateObj : new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
}

export function getTodayYMD(dateObj = new Date()) {
  const d = dateObj instanceof Date && !isNaN(dateObj) ? dateObj : new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${year}-${month}-${day}`;
}

export function getRowRevisions(row) {
  if (!row) return [];
  if (Array.isArray(row.revisions) && row.revisions.length > 0) {
    return row.revisions;
  }
  const rawRev = String(row.noOfTimesRevised || '').trim();
  if (!rawRev || rawRev === '0') return [];

  const lines = rawRev.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const failureLines = String(row.reasonOfFailure || '').split(/\r?\n/).map(l => l.trim());
  const actionLines = String(row.actionTaken || '').split(/\r?\n/).map(l => l.trim());

  return lines.map((line, idx) => {
    let tag = line;
    if (!/^\d+\)/.test(tag)) {
      tag = `${idx + 1}) ${tag}`;
    }
    return {
      revisionNo: idx + 1,
      tag,
      date: tag.replace(/^\d+\)\s*/, ''),
      reasonOfFailure: failureLines[idx] || (idx === 0 ? row.reasonOfFailure || '' : ''),
      actionTaken: actionLines[idx] || (idx === 0 ? row.actionTaken || '' : '')
    };
  });
}

export function evaluatePtmRowStatus(row, currentDate = new Date()) {
  if (!row) return { hitMiss: '', status: 'Not-Started' };

  const isFilled = (d) => {
    if (!d) return false;
    const s = String(d).trim().toUpperCase();
    return s !== '' && s !== 'N/A' && s !== '—' && s !== '-';
  };

  const today = getTodayYMD(currentDate);
  const startActual = isFilled(row.startDateActual) ? normalizeDateToYMD(row.startDateActual) : '';
  const endPlan = isFilled(row.endDatePlan) ? normalizeDateToYMD(row.endDatePlan) : '';
  const endActual = isFilled(row.endDateActual) ? normalizeDateToYMD(row.endDateActual) : '';
  const revised = isFilled(row.revisedDate) ? normalizeDateToYMD(row.revisedDate) : '';

  // Active target deadline to meet
  const targetDeadline = revised || endPlan;

  // Once HIT/MISS is filled for the first time, it cannot be changed
  const existingHitMiss = (row.hitMiss === 'HIT' || row.hitMiss === 'MISS') ? row.hitMiss : '';
  let hitMiss = existingHitMiss || '';
  let status = normalizePtmStatus(row.status || 'Not-Started');

  // Done status cannot be filled automatically; it can only be set manually by sheet creator/admin.
  // If the sheet creator/admin already manually set status to 'Done', preserve it.
  const isManuallyDone = status === 'Done';

  // Rule 1: When End Date (Actual) is filled
  if (endActual) {
    if (targetDeadline) {
      if (endActual <= targetDeadline) {
        hitMiss = 'HIT';
        status = isManuallyDone ? 'Done' : (status === 'Delay' ? 'In-Progress' : status);
      } else {
        hitMiss = 'MISS';
        status = isManuallyDone ? 'Done' : 'Delay';
      }
    } else {
      hitMiss = 'HIT';
      status = isManuallyDone ? 'Done' : status;
    }
  } else {
    // End Date (Actual) is NOT filled yet
    if (targetDeadline && today > targetDeadline) {
      // Deadline has passed without completion
      hitMiss = 'MISS';
      status = isManuallyDone ? 'Done' : 'Delay';
    } else if (revised) {
      // Revised date filled, work is ongoing towards new target
      hitMiss = '';
      status = isManuallyDone ? 'Done' : 'In-Progress';
    } else if (startActual) {
      // Start date actual selected and not missed
      hitMiss = '';
      status = isManuallyDone ? 'Done' : 'In-Progress';
    } else {
      hitMiss = '';
      status = isManuallyDone ? 'Done' : 'Not-Started';
    }
  }

  if (existingHitMiss) {
    hitMiss = existingHitMiss;
  }

  // Ensure status never automatically becomes 'Done'
  if (!isManuallyDone && status === 'Done') {
    status = 'In-Progress';
  }

  return { hitMiss, status };
}

export const PTM_DEPARTMENTS_LIST = [
  'Quality',
  'PE',
  'Assembly',
  'C&C',
  'PPC',
  'HR',
  'Store',
  'D&D',
  'Marketing',
  'Finance',
  'Safety',
  'Maintenance',
  'SRC'
];

const PTM_DEPT_ALIASES = {
  quality: ['quality', 'qa', 'qc', 'src quality'],
  pe: ['pe', 'process engineering'],
  prod: ['prod', 'production', 'assembly', 'cc', 'c&c', 'die casting', 'wiring harness', 'stamping'],
  production: ['prod', 'production', 'assembly', 'cc', 'c&c', 'die casting', 'wiring harness', 'stamping'],
  assembly: ['assembly', 'prod', 'production'],
  cc: ['cc', 'c&c', 'crimping', 'prod'],
  'c&c': ['cc', 'c&c', 'crimping', 'prod'],
  ppc: ['ppc'],
  hr: ['hr', 'human resources'],
  scm: ['scm', 'store', 'warehouse', 'logistics'],
  store: ['scm', 'store', 'warehouse'],
  dd: ['dd', 'd&d', 'design'],
  'd&d': ['dd', 'd&d', 'design'],
  mkt: ['mkt', 'marketing', 'sales'],
  marketing: ['mkt', 'marketing', 'sales'],
  fa: ['fa', 'f&a', 'finance', 'accounts'],
  'f&a': ['fa', 'f&a', 'finance', 'accounts'],
  finance: ['fa', 'f&a', 'finance', 'accounts'],
  maintenance: ['maintenance', 'plant maintenance', 'pe'],
  safety: ['safety', 'ehs safety', 'ehs', 'hr'],
  src: ['src', 'quality']
};

export function normalizeDeptName(name) {
  if (!name) return '';
  return String(name).trim().toLowerCase();
}

export function doesPtmRowBelongToDepartment(row, targetDept) {
  if (!row || !targetDept) return false;
  const target = normalizeDeptName(targetDept);
  if (!target) return false;

  const validAliases = PTM_DEPT_ALIASES[target] || [target];

  // 1. Direct row.department or row.dept match
  const rowDept = normalizeDeptName(row.department || row.dept);
  if (rowDept && validAliases.some(alias => rowDept.includes(alias) || alias.includes(rowDept))) {
    return true;
  }

  // 1b. Responsible Person Department match
  const respDept = normalizeDeptName(row.responsiblePersonDept);
  if (respDept && validAliases.some(alias => respDept.includes(alias) || alias.includes(respDept))) {
    return true;
  }

  // 1c. Department in respDeptsByUnit
  if (row.respDeptsByUnit && typeof row.respDeptsByUnit === 'object') {
    const allDepts = Object.values(row.respDeptsByUnit).flat();
    for (const d of allDepts) {
      const normD = normalizeDeptName(d);
      if (normD && validAliases.some(alias => normD.includes(alias) || alias.includes(normD))) {
        return true;
      }
    }
  }

  // 1d. Department in staffEmployees
  if (Array.isArray(row.staffEmployees)) {
    for (const emp of row.staffEmployees) {
      const empDept = normalizeDeptName(emp?.department);
      if (empDept && validAliases.some(alias => empDept.includes(alias) || alias.includes(empDept))) {
        return true;
      }
    }
  }

  // 2. Check row.departments dictionary
  if (row.departments && typeof row.departments === 'object') {
    for (const [key, val] of Object.entries(row.departments)) {
      if (val && String(val).trim() !== '' && String(val).trim() !== '-') {
        const normKey = normalizeDeptName(key);
        if (validAliases.some(alias => normKey === alias || normKey.includes(alias) || alias.includes(normKey))) {
          return true;
        }
      }
    }
  }

  return false;
}

export function doesPtmRowBelongToUser(row, currentUser) {
  if (!row || !currentUser) return false;
  const userCode = String(currentUser.code || currentUser.empId || currentUser.employeeCode || currentUser.id || '').trim().toLowerCase();
  const userName = String(currentUser.name || currentUser.fullName || currentUser.userName || '').trim().toLowerCase();

  const pic = String(row.pic || row.responsiblePerson || row.staff || row.staffName || row.staffEmployee || '').trim().toLowerCase();
  const picCode = String(row.staffCode || row.empCode || row.picCode || row.staffId || row.employeeId || '').trim().toLowerCase();

  if (userCode && (picCode === userCode || pic.includes(userCode))) return true;
  if (userName && userName.length > 2 && pic.includes(userName)) return true;

  if (Array.isArray(row.staffEmployees)) {
    for (const emp of row.staffEmployees) {
      const empCode = String(emp?.code || emp?.empId || emp?.id || '').trim().toLowerCase();
      const empName = String(emp?.name || '').trim().toLowerCase();
      if (userCode && empCode && empCode === userCode) return true;
      if (userName && empName && (empName === userName || (userName.length > 2 && empName.includes(userName)))) return true;
    }
  }

  return false;
}

export function isPtmRowDone(row) {
  if (!row) return false;
  const st = String(row.status || '').trim().toLowerCase();
  return st === 'done' || st === 'closed' || st === 'complete' || st === 'completed';
}

export function isActivePtmRow(row) {
  if (!row) return false;
  return Boolean(
    (row.activity && String(row.activity).trim() !== '') ||
    (row.deliverable && String(row.deliverable).trim() !== '') ||
    (row.reqName && String(row.reqName).trim() !== '') ||
    (row.phaseName && String(row.phaseName).trim() !== '') ||
    (row.status && String(row.status).trim() !== '')
  );
}

export function getPtmSheetRows(item) {
  if (!item) return [];
  if (Array.isArray(item.sheet?.rows) && item.sheet.rows.length > 0) {
    return item.sheet.rows;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(`ptm_rows_item_${item.id}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
  }
  return [];
}

/**
 * Classifies a PTM sheet into 'Ongoing' or 'Done' based on scope:
 * - Plant: all active rows
 * - Department: points assigned to target department (independent completion)
 * - Self PTM: points assigned to employee (independent completion)
 */
export function classifyPTMSheetStatus(sheet, scope = 'Company', options = {}) {
  const { targetDept, currentUser } = options;
  const rows = getPtmSheetRows(sheet);
  const activeRows = rows.filter(isActivePtmRow);

  let relevantRows = [];
  if (scope === 'Self PTM') {
    relevantRows = activeRows.filter(r => doesPtmRowBelongToUser(r, currentUser));
    // If no individual row has the user's name but the user created the sheet
    if (relevantRows.length === 0 && currentUser && isPtmRecordCreator(sheet, currentUser)) {
      relevantRows = activeRows;
    }
  } else if (scope === 'Department') {
    const deptToUse = targetDept || getUserDepartment(currentUser) || sheet.department;
    relevantRows = activeRows.filter(r => doesPtmRowBelongToDepartment(r, deptToUse));
    // If no row has explicit department ticks, but sheet belongs to this department
    if (relevantRows.length === 0 && deptToUse && normalizeDeptName(sheet.department) === normalizeDeptName(deptToUse)) {
      relevantRows = activeRows;
    }
  } else {
    // Plant / Company scope
    relevantRows = activeRows;
  }

  const sheetStatus = String(sheet.status || '').trim().toLowerCase();
  const isSheetExplicitlyDone = sheetStatus === 'done' || sheetStatus === 'closed' || sheetStatus === 'completed';

  let doneCount = 0;
  let ongoingCount = 0;

  if (relevantRows.length === 0) {
    if (isSheetExplicitlyDone) {
      doneCount = 1;
    } else {
      ongoingCount = 1;
    }
  } else {
    relevantRows.forEach(r => {
      if (isPtmRowDone(r)) {
        doneCount++;
      } else {
        ongoingCount++;
      }
    });
  }

  const total = relevantRows.length || 1;
  const isDone = (doneCount === total && total > 0) || (relevantRows.length === 0 && isSheetExplicitlyDone);

  return {
    section: isDone ? 'Done' : 'Ongoing',
    statusSummary: {
      done: doneCount,
      ongoing: ongoingCount,
      total
    },
    relevantPointsCount: relevantRows.length
  };
}

export function isPtmRecordCreator(item, user) {
  if (!item || !user) return false;
  const creatorCode = String(item.createdBy?.code || item.createdBy?.empId || item.createdById || '').trim().toLowerCase();
  const userCode = String(user.code || user.empId || user.employeeCode || user.employeeId || user.username || user.id || '').trim().toLowerCase();
  if (creatorCode && userCode && creatorCode === userCode) return true;

  const creatorName = String(item.createdBy?.name || item.createdBy?.fullName || '').trim().toLowerCase();
  const userName = String(user.name || user.fullName || user.userName || '').trim().toLowerCase();
  if (creatorName && userName && creatorName === userName) return true;

  return false;
}

export const PTM_RESPONSIBLE_EDITABLE_COLUMNS = [
  'deliverableRequired',
  'deliverable',
  'deliverableFile',
  'duration',
  'startDatePlan',
  'startDateActual',
  'endDatePlan',
  'endDateActual',
  'hitMiss',
  'noOfTimesRevised',
  'reasonOfFailure',
  'actionTaken',
];

export function isUserPtmProjectLeader(headerInfo, currentUser) {
  if (!headerInfo || !currentUser) return false;
  const rawList = Array.isArray(headerInfo.projectLeaders) && headerInfo.projectLeaders.length > 0
    ? headerInfo.projectLeaders
    : String(headerInfo.projectLeader || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  if (rawList.length === 0) return false;

  const userName = String(currentUser.name || currentUser.fullName || currentUser.username || '').trim().toLowerCase();
  const userCode = String(currentUser.employeeId || currentUser.empId || currentUser.code || '').trim().toLowerCase();

  return rawList.some((entry) => {
    const raw = String(entry || '').trim();
    if (!raw) return false;
    const cleanName = raw.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
    const idMatch = raw.match(/\(([^)]+)\)/);
    const entryCode = idMatch ? idMatch[1].trim().toLowerCase() : '';
    if (userCode && entryCode && userCode === entryCode) return true;
    if (userName && cleanName && (cleanName === userName || raw.toLowerCase() === userName)) return true;
    return false;
  });
}

export function canUserFullEditPtmSheet(sheetItem, currentUser, rows = [], headerInfo = null) {
  if (!currentUser) return true;
  if (sheetItem && isPtmRecordCreator(sheetItem, currentUser)) return true;
  if (headerInfo && isUserPtmProjectLeader(headerInfo, currentUser)) return true;

  const isAssignedStaff = Array.isArray(rows) && rows.some((r) => doesPtmRowBelongToUser(r, currentUser));
  if (isAssignedStaff) {
    return false;
  }

  const hasSheetCreator = Boolean(
    sheetItem?.createdBy?.name || sheetItem?.createdBy?.code || sheetItem?.createdById
  );
  if (hasSheetCreator) {
    const isAdmin = Boolean(
      currentUser.isAdmin === true ||
      String(currentUser.role || '').toUpperCase() === 'ADMIN' ||
      String(currentUser.role || '').toUpperCase() === 'SUPERADMIN'
    );
    return isAdmin;
  }

  return true;
}

export function canUserEditPtmRowColumn(row, colKey, currentUser, hasFullSheetAccess = true) {
  if (hasFullSheetAccess) return true;
  if (!row || !currentUser) return false;
  if (!doesPtmRowBelongToUser(row, currentUser)) return false;
  return PTM_RESPONSIBLE_EDITABLE_COLUMNS.includes(colKey);
}

export function matchesDateRange(item, fromDate = '', toDate = '') {
  if (!fromDate && !toDate) return true;
  const raw = String(item?.date || item?.auditDate || item?.createdAt || '').trim();
  if (!raw) return false;
  let date;
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dmy = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/);
  if (iso) date = `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
  else if (dmy) date = `${dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  else {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return false;
    date = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
}

export function getUserDepartment(user) {
  if (!user) return '';
  return user.department || user.deptName || user.primaryDept || (typeof user.dept === 'string' ? user.dept : '') || '';
}

/**
 * Returns the list of PTM sheets visible in a given scope (Plant, Department, Self PTM):
 * - Plant: all sheets matching selected plant
 * - Department: sheets created in Department scope + Plant sheets containing points for the department
 * - Self PTM: sheets created by employee + sheets containing points assigned to employee
 */
export function getPTMVisibleSheets(items, plant, scope, options = {}) {
  const {
    department = '',
    currentUser = null,
    search = '',
    fromDate = '',
    toDate = ''
  } = options;

  if (!Array.isArray(items)) return [];

  const query = (search || '').toLowerCase().trim();
  const targetDept = normalizeDeptName(department || getUserDepartment(currentUser));

  // 1. Plant filter: 'All' / 'All Units' / 'All Plants' matches all plants
  const plantMatches = items.filter(item => {
    if (plant && plant !== 'All' && plant !== 'All Units' && plant !== 'All Plants') {
      if (String(item.plant || '').trim().toLowerCase() !== String(plant).trim().toLowerCase()) {
        return false;
      }
    }
    if (query) {
      const matchQuery = [item.topic, item.description, item.id, item.department, item.createdBy?.name, item.createdBy?.code]
        .some(val => String(val || '').toLowerCase().includes(query));
      if (!matchQuery) return false;
    }
    if (!matchesDateRange(item, fromDate, toDate)) {
      return false;
    }
    return true;
  });

  // 2. Scope filter with visibility rules
  const results = [];
  const seenIds = new Set();

  if (scope === 'Company' || scope === 'Plant') {
    plantMatches.forEach(item => {
      if (item.scope === 'Company' || item.scope === 'Plant' || (!item.scope && !item.isSelf)) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          results.push(item);
        }
      }
    });
  } else if (scope === 'Department') {
    plantMatches.forEach(item => {
      const itemDept = normalizeDeptName(item.department);
      const isDeptSheet = item.scope === 'Department' && (!targetDept || itemDept === targetDept);

      let hasPointsForDept = false;
      if (targetDept) {
        const rows = getPtmSheetRows(item);
        hasPointsForDept = rows.some(r => isActivePtmRow(r) && doesPtmRowBelongToDepartment(r, targetDept));
      }

      if (isDeptSheet || hasPointsForDept) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          results.push(item);
        }
      }
    });
  } else if (scope === 'Self PTM' || scope === 'Self PDCA') {
    plantMatches.forEach(item => {
      const isCreator = currentUser && isPtmRecordCreator(item, currentUser);
      const isSelfFlag = item.isSelf === true || item.scope === 'Self PTM' || item.scope === 'Self PDCA';

      let hasAssignedPoints = false;
      if (currentUser) {
        const rows = getPtmSheetRows(item);
        hasAssignedPoints = rows.some(r => isActivePtmRow(r) && doesPtmRowBelongToUser(r, currentUser));
      }

      let isProjectLeader = false;
      if (currentUser) {
        let headerForLeader = item;
        if ((!item.projectLeaders || item.projectLeaders.length === 0) && !item.projectLeader && item.id) {
          try {
            const rawHeader = localStorage.getItem(`ptm_header_info_item_${item.id}`);
            if (rawHeader) headerForLeader = JSON.parse(rawHeader);
          } catch { }
        }
        isProjectLeader = isUserPtmProjectLeader(headerForLeader, currentUser);
      }

      if ((isSelfFlag && isCreator) || hasAssignedPoints || isCreator || isProjectLeader) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          results.push(item);
        }
      }
    });
  } else {
    plantMatches.forEach(item => {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        results.push(item);
      }
    });
  }

  return results;
}

/**
 * Filters visible PTM sheets by active section ('Ongoing' | 'Done').
 */
export function filterPTMRecordsBySection(sheets, scope, activeSection, options = {}) {
  if (!Array.isArray(sheets)) return [];

  return sheets.filter(sheet => {
    const { section } = classifyPTMSheetStatus(sheet, scope, options);
    if (activeSection && section !== activeSection) {
      return false;
    }
    return true;
  });
}

/**
 * Calculates counts of PTM sheets in Ongoing and Done.
 */
export function getPTMSectionCounts(sheets, scope, options = {}) {
  const counts = {
    Ongoing: 0,
    Done: 0
  };

  if (!Array.isArray(sheets)) return counts;

  sheets.forEach(sheet => {
    const { section } = classifyPTMSheetStatus(sheet, scope, options);
    if (section === 'Done') counts.Done++;
    else counts.Ongoing++;
  });

  return counts;
}

