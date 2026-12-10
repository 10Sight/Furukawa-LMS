import { Calendar, Users, FileText, Layers, FileSpreadsheet } from 'lucide-react';
import procedureLogo from '../assets/procedure-logo.jpeg';
import auditerListLogo from '../assets/auditer-list-logo.jpeg';
import planMarker from '../assets/plan-marker.png';
import { DEFAULT_CONTROL_PLAN_DOCUMENTS } from '../control-plan/controlPlanInitialData';
import { DEFAULT_PFMEA_DOCUMENTS } from '../pfmea/pfmeaInitialData';
export const FORM_NAMES = ['Procedure', 'Auditer List', 'Auditer Plan'];

export function loadPeDocumentSheets(pageId) {
  try {
    const raw = localStorage.getItem('pe_documents_structure_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const models = parsed?.[pageId]?.models || [];
    const collected = [];
    models.forEach((model) => {
      (model.lines || []).forEach((line) => {
        (line.checkSheets || []).forEach((sheet) => {
          collected.push({
            ...sheet,
            model: sheet.model || model.name,
            line: sheet.line || line.name,
            title: sheet.title || sheet.partName || `${model.name} - ${line.name}`,
          });
        });
      });
    });
    return collected;
  } catch {
    return [];
  }
}

export function loadPePfmeaModels() {
  try {
    const raw = localStorage.getItem('pe_documents_structure_v1');
    const parsed = raw ? JSON.parse(raw) : {};
    const models = parsed?.['pfmea']?.models || [];
    return models.map((model) => {
      const sheets = [];
      (model.lines || []).forEach((line) => {
        const lineSheets =
          line.checkSheets && line.checkSheets.length > 0
            ? line.checkSheets
            : DEFAULT_PFMEA_DOCUMENTS.map((doc, idx) => ({
                ...doc,
                id: `pfmea_${model.id}_${line.id}_${doc.id || idx}`,
                title: doc.title || doc.partName || doc.model || `PFMEA #${idx + 1}`,
                subtitle: doc.partNo || doc.docNo || doc.line || 'Check Sheet',
                createdAt: doc.createdAt || new Date().toISOString().slice(0, 10),
              }));
        lineSheets.forEach((sheet) => {
          sheets.push({
            ...sheet,
            model: sheet.model || model.name,
            modelId: model.id,
            line: sheet.line || line.name,
            lineId: line.id,
            title: sheet.title || sheet.partName || `${model.name} - ${line.name}`,
          });
        });
      });
      return {
        id: model.id,
        name: model.name,
        lines: model.lines || [],
        sheets,
      };
    });
  } catch {
    return [];
  }
}

export function loadPeControlPlanModels() {
  try {
    const raw = localStorage.getItem('pe_documents_structure_v1');
    const parsed = raw ? JSON.parse(raw) : {};
    const models = parsed?.['control-plan']?.models || [];
    return models.map((model) => {
      const sheets = [];
      (model.lines || []).forEach((line) => {
        const lineSheets =
          line.checkSheets && line.checkSheets.length > 0
            ? line.checkSheets
            : DEFAULT_CONTROL_PLAN_DOCUMENTS.map((doc, idx) => ({
                ...doc,
                id: `control-plan_${model.id}_${line.id}_${doc.id || idx}`,
                title: doc.title || doc.partName || doc.model || `Control Plan YHB Floor #${idx + 1}`,
                subtitle: doc.partNo || doc.docNo || doc.line || 'Check Sheet',
                createdAt: doc.createdAt || new Date().toISOString().slice(0, 10),
              }));
        lineSheets.forEach((sheet) => {
          sheets.push({
            ...sheet,
            model: sheet.model || model.name,
            modelId: model.id,
            line: sheet.line || line.name,
            lineId: line.id,
            title: sheet.title || sheet.partName || `${model.name} - ${line.name}`,
          });
        });
      });
      return {
        id: model.id,
        name: model.name,
        lines: model.lines || [],
        sheets,
      };
    });
  } catch {
    return [];
  }
}

export function mergeDocsWithPe(baseDocs, peDocs) {
  const byId = new Map();
  (peDocs || []).forEach((d) => {
    if (d?.id) byId.set(d.id, d);
  });
  (baseDocs || []).forEach((d) => {
    if (d?.id && !byId.has(d.id)) byId.set(d.id, d);
  });
  return Array.from(byId.values());
}

export const PROC_REVISIONS_KEY = 'process_audit_procedure_revisions_v1';
export const PROC_OLD_KEY = 'process_audit_procedure_old_v1';
export const AUDITOR_REVISIONS_KEY = 'process_audit_auditor_revisions_v1';
export const AUDITOR_OLD_KEY = 'process_audit_auditor_old_v1';
export const AUDITOR_DYN_REVS_KEY = 'process_audit_auditor_dyn_revs_v1';

export function getCurrentAuditUser() {
  try {
    const raw = localStorage.getItem('ptm_auth_user') || localStorage.getItem('user') || sessionStorage.getItem('user');
    if (raw) {
      const u = JSON.parse(raw);
      const role = u.role || (u.isAdmin ? 'ADMIN' : 'EMPLOYEE');
      const isAdmin = Boolean(
        u.isAdmin === true ||
        u.isAdmin === 1 ||
        String(role).toUpperCase() === 'ADMIN' ||
        String(role).toUpperCase() === 'SUPERADMIN'
      );
      const perms = Array.isArray(u.permissions) ? u.permissions : [];
      const canApprove = isAdmin || perms.includes('processAudit:approve') || perms.includes('procedure:approve');
      const rawDept = u.department || u.dept || u.departmentName || u.section || '';
      const department =
        typeof rawDept === 'object' && rawDept !== null
          ? String(rawDept.name || rawDept.title || '').trim()
          : String(rawDept || '').trim();
      return {
        name: u.name || u.fullName || u.username || 'User',
        employeeId: u.employeeId || u.empId || u.code || '',
        role,
        department,
        isAdmin,
        canApprove,
      };
    }
  } catch { }
  return { name: 'User', employeeId: '', role: 'EMPLOYEE', department: '', isAdmin: false, canApprove: false };
}

export function canUserApproveProcessAudit(user) {
  // Currently restricted to Admin; ready for future Roles & Permissions integration via user.canApprove
  return Boolean(user?.isAdmin || user?.canApprove);
}

export const FORM_ASSETS = {
  'procedure-logo.jpeg': procedureLogo,
  'auditer-list-logo.jpeg': auditerListLogo,
  'plan-marker.png': planMarker,
};

export function cellPosition(address) {
  const [, letters, rowText] = address.match(/^([A-Z]+)(\d+)$/);
  const column = [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
  return { row: Number(rowText), column };
}

export function mergeRange(range) {
  const [first, last = first] = range.split(':');
  const start = cellPosition(first);
  const end = cellPosition(last);
  return { first, start, rows: end.row - start.row + 1, columns: end.column - start.column + 1 };
}

export function colNumberToLetter(col) {
  let n = col;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function buildWeeklyAuditPlanForm(baseForm, periodLabel = 'May-26') {
  if (!baseForm) return baseForm;
  const mapCol = (c) => {
    if (c <= 6) return c;
    if (c === 19) return 15;
    if (c >= 16) return 12 + Math.min(c - 16, 2);
    return Math.min(c, 14);
  };
  const newWidths = [
    ...baseForm.columnWidths.slice(0, 6),
    105, 105, 105, 105, 105, 105, 105, 105,
    baseForm.columnWidths[18] || 240,
  ];
  const newRowHeights = [
    baseForm.rowHeights[0] || 30,
    baseForm.rowHeights[1] || 24,
    baseForm.rowHeights[2] || 24,
    36,
    ...baseForm.rowHeights.slice(3),
  ];

  const baseG2Cell = baseForm.cells.find(([a]) => a === 'G2');
  const baseG3Cell = baseForm.cells.find(([a]) => a === 'G3');
  const baseS3Cell = baseForm.cells.find(([a]) => a === 'S3');
  const headerStyleId = baseG3Cell?.[2] ?? baseG2Cell?.[2] ?? 0;

  const newCells = [];
  baseForm.cells.forEach(([address, value, styleId, cellType]) => {
    const { row, column } = cellPosition(address);
    if (row === 1) {
      if (column <= 6 || column === 19) {
        const nc = column === 19 ? 15 : column;
        const val = address === 'E1' ? `PROCESS AUDIT PLAN - ${periodLabel}` : value;
        newCells.push([`${colNumberToLetter(nc)}1`, val, styleId, cellType]);
      }
      return;
    }
    if (row === 2 && column <= 6) {
      newCells.push([address, value, styleId, cellType]);
      return;
    }
    if (row >= 4) {
      const nr = row + 1;
      if (column <= 6) {
        newCells.push([`${colNumberToLetter(column)}${nr}`, value, styleId, cellType]);
      } else if (column === 19) {
        newCells.push([`O${nr}`, value, styleId, cellType]);
      } else if (column >= 7 && column <= 14) {
        const cellVal = row <= 49 ? '' : value;
        newCells.push([`${colNumberToLetter(column)}${nr}`, cellVal, styleId, cellType]);
      } else if (row === 57 && column === 16) {
        newCells.push([`L${nr}`, value, styleId, cellType]);
      } else if (row === 58 && column === 15) {
        newCells.push([`L${nr}`, value, styleId, cellType]);
      }
    }
  });

  newCells.push(['G2', periodLabel, baseG2Cell?.[2] ?? headerStyleId, 'string']);
  newCells.push(['G3', 'Week-1', headerStyleId, 'string']);
  newCells.push(['I3', 'Week-2', headerStyleId, 'string']);
  newCells.push(['K3', 'Week-3', headerStyleId, 'string']);
  newCells.push(['M3', 'Week-4', headerStyleId, 'string']);
  newCells.push(['O3', baseS3Cell?.[1] || 'Remarks', baseS3Cell?.[2] ?? headerStyleId, 'string']);
  ['G4', 'I4', 'K4', 'M4'].forEach((addr) => newCells.push([addr, 'A', headerStyleId, 'string']));
  ['H4', 'J4', 'L4', 'N4'].forEach((addr) => newCells.push([addr, 'B', headerStyleId, 'string']));

  const newMerges = [
    'A1:C1',
    'E1:O1',
    'A2:A4', 'B2:B4', 'C2:C4', 'D2:D4', 'E2:E4', 'F2:F4',
    'G2:O2',
    'G3:H3', 'I3:J3', 'K3:L3', 'M3:N3',
    'O3:O4',
  ];
  baseForm.merges.forEach((range) => {
    const [first, last = first] = range.split(':');
    const s = cellPosition(first);
    const e = cellPosition(last);
    if (s.row < 4 || s.row === 57 || s.row === 58) return;
    const ns = { row: s.row + 1, column: mapCol(s.column) };
    const ne = { row: e.row + 1, column: e.column === 19 ? 15 : Math.min(mapCol(e.column), 15) };
    if (ne.column >= ns.column && ne.row >= ns.row) {
      newMerges.push(`${colNumberToLetter(ns.column)}${ns.row}:${colNumberToLetter(ne.column)}${ne.row}`);
    }
  });
  newMerges.push('A58:E58', 'F58:K58', 'L58:O58', 'A59:E59', 'F59:K59', 'L59:O59');

  return {
    ...baseForm,
    isWeeklyPlanSheet: true,
    rows: baseForm.rows + 1,
    columns: 15,
    columnWidths: newWidths,
    rowHeights: newRowHeights,
    cells: newCells,
    merges: newMerges,
  };
}

export function readSavedValues(name) {
  try {
    return JSON.parse(localStorage.getItem(`process_audit_${name}`) || '{}');
  } catch {
    return {};
  }
}

export function cssBorder(edge) {
  if (!edge) return undefined;
  const [width, color] = edge;
  const borderStyles = {
    hair: 'solid', thin: 'solid', medium: 'solid', thick: 'solid',
    dotted: 'dotted', dashed: 'dashed', dashDot: 'dashed',
    dashDotDot: 'dashed', slantDashDot: 'dashed', double: 'double',
  };
  const widths = { hair: 1, thin: 1, medium: 2, thick: 3, double: 3 };
  return `${widths[width] || 1}px ${borderStyles[width] || 'solid'} ${color}`;
}

export function getNaturalTextWidth(value, fontSizePt, bold) {
  const fontSizePx = (fontSizePt || 11) * (96 / 72);
  // Average glyph width is close enough for Excel's single-line overflow rule;
  // the cell still stops at the first populated neighboring cell.
  return [...String(value)].reduce((width, character) => (
    width + fontSizePx * (/[ilI.,' ]/.test(character) ? 0.35 : /[MW@#]/.test(character) ? 0.85 : 0.62)
  ), bold ? fontSizePx * 0.04 : 0);
}
export const FOLDERS = [
  {
    id: 'procedure',
    name: 'Procedure',
    displayName: 'Procedure Audit',
    category: 'Standard Operating Procedures',
    code: 'PRC-WH-QA-009',
    formKey: 'Procedure',
    colorTheme: 'blue',
    icon: FileText,
    badgeText: 'FRM-WH-QA-166',
    description: 'Standard Operating Procedure (PRC-WH-QA-009), audit workflow flowchart, instructions, guidelines & control criteria.',
    createLabel: 'Create Procedure Version',
  },
  {
    id: 'auditer-list',
    name: 'Auditer List',
    displayName: 'Auditor Lists',
    category: 'Auditor Directory',
    code: 'Annexure - 1',
    formKey: 'Auditer List',
    colorTheme: 'emerald',
    icon: Users,
    badgeText: 'Annexure - 1',
    description: 'Qualified process auditors directory, competence levels, training records, internal certified auditors & sign-offs.',
    createLabel: 'Create Auditor List',
  },
  {
    id: 'auditer-plan',
    name: 'Auditer Plan',
    displayName: 'Auditor Plan',
    category: 'Annual Matrices by Year',
    code: 'Plan Matrices',
    formKey: 'Auditer Plan',
    colorTheme: 'indigo',
    icon: Calendar,
    badgeText: 'Annual Matrices',
    description: 'Annual process audit schedule matrices with monthly Plan vs Actual tracking (Jan - Dec) and 3-color status stars.',
    createLabel: 'Create Annual Plan',
  },
  {
    id: 'check-sheet',
    name: 'Process Audit Check Sheet',
    displayName: 'Check Sheet',
    category: 'Process Check Sheets',
    code: 'CHK-WH-QA-047',
    formKey: 'Process Audit Check Sheet',
    colorTheme: 'cyan',
    icon: FileSpreadsheet,
    badgeText: 'CHK-WH-QA-047',
    description: 'Process Audit Check Sheet (CHK-WH-QA-047), Store checkpoints, requirement, evidence, observation, NCR status, and Kaizen.',
    createLabel: 'Create Check Sheet',
  },
  {
    id: 'nc-list',
    name: 'NC - List',
    displayName: 'NC - List (Non Conformance)',
    category: 'Non Conformance Records',
    code: 'FRM-WH-QA-028',
    formKey: 'NC-List',
    colorTheme: 'orange',
    icon: Layers,
    badgeText: 'FRM-WH-QA-028',
    description: 'Non Conformance audit records with monthly data entry and yearly auto-aggregated summary view.',
    createLabel: 'Open NC List',
  },
];

export const DEFAULT_DOCUMENTS = [];

export function readDocValues(doc) {
  if (!doc) return {};
  if (doc.valuesSnapshot && typeof doc.valuesSnapshot === 'object') {
    return doc.valuesSnapshot;
  }

  const initial = {};
  if (doc.formKey === 'Auditer Plan') {
    initial['E1'] = doc.title || (doc.year ? `PROCESS AUDIT PLAN - ${doc.year}` : 'PROCESS AUDIT PLAN');
    if (doc.year) initial['G2'] = String(doc.year);
    if (doc.revDate) initial['A1'] = `Updation Date: ${doc.revDate}`;
  } else if (doc.formKey === 'Auditer List') {
    initial['A5'] = doc.title || 'List for Process Auditors - Certified Internal Auditors';
    if (doc.revDate) initial['R4'] = `Rev Date: ${doc.revDate}`;
  } else if (doc.formKey === 'Procedure') {
    if (doc.revDate) initial['R4'] = `Rev Date: ${doc.revDate}`;
  }
  return initial;
}
export const UNITS = ['Bawal', 'Gujrat'];
