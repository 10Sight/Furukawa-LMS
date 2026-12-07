import { confirmFormDeletion } from '../../components/shared/confirmFormDeletion';
import FormZoomControls from '../../components/shared/FormZoomControls';
import ProcessAuditSendMailModal from '../../components/process-audit/ProcessAuditSendMailModal';
import auditSummaryChecksheets from './auditSummaryChecksheets.json';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Folder,
  FolderOpen,
  Plus,
  ArrowLeft,
  Calendar,
  Users,
  FileText,
  Layers,
  Trash2,
  Copy,
  Search,
  Clock,
  ChevronRight,
  Sparkles,
  Check,
  ExternalLink,
  FileSpreadsheet,
  X,
  ChevronDown,
  Building2,
  CheckCircle2,
  Square,
  RectangleHorizontal,
  Circle,
  Diamond,
  MoveRight,
  MoveDown,
  Minus,
  Type,
  Bold,
  Palette,
  Edit3,
  Send,
} from 'lucide-react';
import { employeeApi } from '../ptm/services/api';
import sourceForms from './formData.json';
import procedureFlowchart from './procedureFlowchart.json';
import '../../components/process-audit/ProcessAudit.css';
import procedureLogo from '../../components/process-audit/assets/procedure-logo.jpeg';
import auditerListLogo from '../../components/process-audit/assets/auditer-list-logo.jpeg';
import planMarker from '../../components/process-audit/assets/plan-marker.png';
import NCList from '../../components/process-audit/NCList';
import AuditorPlan, { SubNavTabs, pushAuditorPlanRevision } from '../../components/process-audit/AuditorPlan';
import ProcessAuditCheckSheet from '../../components/process-audit/ProcessAuditCheckSheet';
import PfmeaSheet from '../../components/process-audit/pfmea/PfmeaSheet';
import CreatePfmeaModal from '../../components/process-audit/pfmea/CreatePfmeaModal';
import { DEFAULT_PFMEA_DOCUMENTS } from '../../components/process-audit/pfmea/pfmeaInitialData';
import ControlPlanSheet from '../../components/process-audit/control-plan/ControlPlanSheet';
import CreateControlPlanModal from '../../components/process-audit/control-plan/CreateControlPlanModal';
import { DEFAULT_CONTROL_PLAN_DOCUMENTS } from '../../components/process-audit/control-plan/controlPlanInitialData';
import { saveControlPlanSheet, loadControlPlanSheet } from '../../components/process-audit/control-plan/controlPlanStorage';
import ProcessFlowChartSheet from '../../components/process-audit/process-flow-chart/ProcessFlowChartSheet';
import CreateProcessFlowChartModal from '../../components/process-audit/process-flow-chart/CreateProcessFlowChartModal';
import { DEFAULT_PFC_DOCUMENTS } from '../../components/process-audit/process-flow-chart/processFlowChartInitialData';
import { saveProcessFlowChartSheet, loadProcessFlowChartSheet } from '../../components/process-audit/process-flow-chart/processFlowChartStorage';
import StdDurationWatchModal from '../../components/ptm/PTM/StdDurationWatchModal';

const FORM_NAMES = ['Procedure', 'Auditer List', 'Auditer Plan'];

function loadPeDocumentSheets(pageId) {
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

function loadPeControlPlanModels() {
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

function mergeDocsWithPe(baseDocs, peDocs) {
  const byId = new Map();
  (peDocs || []).forEach((d) => {
    if (d?.id) byId.set(d.id, d);
  });
  (baseDocs || []).forEach((d) => {
    if (d?.id && !byId.has(d.id)) byId.set(d.id, d);
  });
  return Array.from(byId.values());
}

const PROC_REVISIONS_KEY = 'process_audit_procedure_revisions_v1';
const PROC_OLD_KEY = 'process_audit_procedure_old_v1';
const AUDITOR_REVISIONS_KEY = 'process_audit_auditor_revisions_v1';
const AUDITOR_OLD_KEY = 'process_audit_auditor_old_v1';
const AUDITOR_DYN_REVS_KEY = 'process_audit_auditor_dyn_revs_v1';

function getCurrentAuditUser() {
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
        name: u.name || u.fullName || u.username || 'Approver',
        employeeId: u.employeeId || u.code || '',
        role,
        department,
        isAdmin,
        canApprove,
      };
    }
  } catch { }
  return { name: 'Admin', employeeId: '', role: 'ADMIN', department: '', isAdmin: true, canApprove: true };
}

const FORM_ASSETS = {
  'procedure-logo.jpeg': procedureLogo,
  'auditer-list-logo.jpeg': auditerListLogo,
  'plan-marker.png': planMarker,
};

function cellPosition(address) {
  const [, letters, rowText] = address.match(/^([A-Z]+)(\d+)$/);
  const column = [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
  return { row: Number(rowText), column };
}

function mergeRange(range) {
  const [first, last = first] = range.split(':');
  const start = cellPosition(first);
  const end = cellPosition(last);
  return { first, start, rows: end.row - start.row + 1, columns: end.column - start.column + 1 };
}

function colNumberToLetter(col) {
  let n = col;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWeeklyAuditPlanForm(baseForm, periodLabel = 'May-26') {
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

function readSavedValues(name) {
  try {
    return JSON.parse(localStorage.getItem(`process_audit_${name}`) || '{}');
  } catch {
    return {};
  }
}

function cssBorder(edge) {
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

function getNaturalTextWidth(value, fontSizePt, bold) {
  const fontSizePx = (fontSizePt || 11) * (96 / 72);
  // Average glyph width is close enough for Excel's single-line overflow rule;
  // the cell still stops at the first populated neighboring cell.
  return [...String(value)].reduce((width, character) => (
    width + fontSizePx * (/[ilI.,' ]/.test(character) ? 0.35 : /[MW@#]/.test(character) ? 0.85 : 0.62)
  ), bold ? fontSizePx * 0.04 : 0);
}

function FlowchartDrawing({ width, height }) {
  const arrowId = 'procedure-flowchart-arrow';
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 overflow-hidden"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      <defs>
        <marker id={arrowId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M 0 0 L 8 4 L 0 8 z" fill="#000000" />
        </marker>
      </defs>
      {procedureFlowchart.items
        // The workbook drawing contains two stray connectors anchored at rows
        // 203 and 207, outside the Procedure sheet's 105-row used range. They
        // are export artifacts, not part of the form or its flowchart.
        .filter((item) => item.x < width && item.y < height && item.x + item.width > 0 && item.y + item.height > 0)
        .map((item, index) => {
          const centerX = item.x + item.width / 2;
          const centerY = item.y + item.height / 2;
          const rotation = item.rotation ? `rotate(${item.rotation} ${centerX} ${centerY})` : undefined;
          const strokeProps = {
            stroke: item.stroke || 'none',
            strokeWidth: item.strokeWidth || 0,
            markerEnd: item.arrowEnd ? `url(#${arrowId})` : undefined,
            markerStart: item.arrowStart ? `url(#${arrowId})` : undefined,
          };

          if (item.kind === 'connector') {
            let d;
            if (item.geometry.startsWith('bentConnector')) {
              const reversed = item.rotation === 180;
              const startX = reversed ? item.endX : item.startX;
              const startY = reversed ? item.endY : item.startY;
              const endX = reversed ? item.startX : item.endX;
              const endY = reversed ? item.startY : item.endY;
              if (item.name === 'AutoShape 86') {
                const outerX = 288;
                const actualStartY = 1260.611;
                d = `M ${startX} ${actualStartY} H ${outerX} V ${endY} H ${endX}`;
              } else if (item.name === 'AutoShape 87') {
                const outerX = 288;
                const actualStartY = 1896.333;
                d = `M ${startX} ${actualStartY} H ${outerX} V ${endY} H ${endX}`;
              } else {
                const middleY = startY + (endY - startY) * 0.5;
                d = `M ${startX} ${startY} V ${middleY} H ${endX} V ${endY}`;
              }
            } else {
              d = `M ${item.startX} ${item.startY} L ${item.endX} ${item.endY}`;
            }
            return <path key={`${item.name}-${index}`} d={d} fill="none" strokeLinejoin="round" strokeLinecap="round" {...strokeProps} />;
          }

          let shape;
          if (item.geometry === 'diamond') {
            shape = (
              <polygon
                points={`${centerX},${item.y} ${item.x + item.width},${centerY} ${centerX},${item.y + item.height} ${item.x},${centerY}`}
                fill={item.fill || 'none'}
                {...strokeProps}
              />
            );
          } else if (item.geometry === 'ellipse' || item.geometry === 'arc') {
            shape = (
              <ellipse
                cx={centerX}
                cy={centerY}
                rx={item.width / 2}
                ry={item.height / 2}
                fill={item.fill || 'none'}
                {...strokeProps}
              />
            );
          } else {
            shape = (
              <rect
                x={item.x}
                y={item.y}
                width={item.width}
                height={item.height}
                fill={item.fill || 'none'}
                {...strokeProps}
              />
            );
          }

          return (
            <g key={`${item.name}-${index}`} transform={rotation}>
              {shape}
              {item.text && (
                <foreignObject x={item.x} y={item.y} width={item.width} height={item.height}>
                  <div
                    xmlns="http://www.w3.org/1999/xhtml"
                    style={{
                      boxSizing: 'border-box',
                      display: 'flex',
                      width: '100%',
                      height: '100%',
                      alignItems: item.textAnchor === 'ctr' ? 'center' : item.textAnchor === 'b' ? 'flex-end' : 'flex-start',
                      justifyContent: item.textAlign === 'center' ? 'center' : item.textAlign === 'right' ? 'flex-end' : 'flex-start',
                      padding: `${item.padding[0]}px ${item.padding[1]}px ${item.padding[2]}px ${item.padding[3]}px`,
                      color: item.textColor,
                      fontFamily: item.fontName,
                      fontSize: `${item.fontSize}pt`,
                      fontWeight: item.bold ? 'bold' : 'normal',
                      fontStyle: item.italic ? 'italic' : 'normal',
                      lineHeight: 'normal',
                      textAlign: item.textAlign,
                      whiteSpace: 'pre-wrap',
                      overflow: 'hidden',
                    }}
                  >
                    {item.text}
                  </div>
                </foreignObject>
              )}
            </g>
          );
        })}
    </svg>
  );
}

function StarIcon({ color, size = 36, className = '' }) {
  const styles = {
    yellow: { fill: '#FFE600', stroke: '#374151' },
    green: { fill: '#4ADE80', stroke: '#15803D' },
    blue: { fill: '#4A7BB0', stroke: '#111827' },
  };
  const config = styles[color] || styles.yellow;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`inline-block select-none ${className}`}
      style={{ verticalAlign: 'middle', overflow: 'visible' }}
    >
      <polygon
        points="12,1.8 15.15,8.8 22.8,9.5 17.1,14.6 18.8,22.2 12,18.2 5.2,22.2 6.9,14.6 1.2,9.5 8.85,8.8"
        fill={config.fill}
        stroke={config.stroke}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AuditerPlanArrows({ width, height, form, values }) {
  const arrowId = 'auditer-plan-arrow';

  const colLefts = useMemo(() => {
    let acc = 0;
    return form.columnWidths.map((w) => {
      const left = acc;
      acc += w;
      return left;
    });
  }, [form.columnWidths]);

  const rowTops = useMemo(() => {
    let acc = 0;
    return form.rowHeights.map((h) => {
      const top = acc;
      acc += h;
      return top;
    });
  }, [form.rowHeights]);

  const monthColumns = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'];

  const arrows = useMemo(() => {
    const list = [];
    for (let r = 4; r <= 49; r++) {
      const rowIndex = r - 1;
      const rowTop = rowTops[rowIndex];
      const rowHeight = form.rowHeights[rowIndex];
      const centerY = rowTop + rowHeight / 2;

      const stars = [];
      monthColumns.forEach((colLetter, idx) => {
        const address = `${colLetter}${r}`;
        const val = values[address];
        if (['yellow', 'green', 'blue'].includes(val)) {
          const colIndex = 6 + idx;
          const colLeft = colLefts[colIndex];
          const colWidth = form.columnWidths[colIndex];
          const centerX = colLeft + colWidth / 2;
          stars.push({ colLetter, colIndex, centerX, color: val, address });
        }
      });

      if (stars.length >= 2) {
        const pairs = [];
        const used = new Set();

        // 1. Primary rule (as in standard audit matrices & screenshot):
        // Connect blue (delayed / rescheduled) star to the green (actual conducted) star in the same row
        for (let i = 0; i < stars.length; i++) {
          if (used.has(i)) continue;
          if (stars[i].color === 'blue') {
            for (let j = i + 1; j < stars.length; j++) {
              if (!used.has(j) && stars[j].color === 'green') {
                pairs.push([stars[i], stars[j]]);
                used.add(i);
                used.add(j);
                break;
              }
            }
          }
        }

        // 2. If exactly 2 stars in the row (e.g., in Plan row or general range), connect them directly
        if (pairs.length === 0 && stars.length === 2) {
          pairs.push([stars[0], stars[1]]);
          used.add(0);
          used.add(1);
        } else {
          // 3. Check any remaining stars not already paired
          const remaining = stars
            .map((s, idx) => ({ s, idx }))
            .filter((item) => !used.has(item.idx));

          if (remaining.length === 2) {
            pairs.push([remaining[0].s, remaining[1].s]);
          } else if (remaining.length >= 2 && remaining.length % 2 === 0) {
            for (let k = 0; k < remaining.length; k += 2) {
              pairs.push([remaining[k].s, remaining[k + 1].s]);
            }
          }
        }

        pairs.forEach(([first, second]) => {
          const startX = first.centerX + 15;
          const endX = second.centerX - 15;
          if (endX > startX + 6) {
            list.push({
              id: `arrow-row-${r}-${first.colLetter}-${second.colLetter}`,
              x1: startX,
              y1: centerY,
              x2: endX,
              y2: centerY,
            });
          }
        });
      }
    }
    return list;
  }, [values, colLefts, rowTops, form.columnWidths, form.rowHeights]);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${width}px`,
        height: `${height}px`,
        zIndex: 25,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
      viewBox={`0 0 ${width} ${height}`}
    >
      <defs>
        <marker
          id={arrowId}
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="5"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#000000" />
        </marker>
      </defs>
      {arrows.map((arr) => (
        <line
          key={arr.id}
          x1={arr.x1}
          y1={arr.y1}
          x2={arr.x2}
          y2={arr.y2}
          stroke="#000000"
          strokeWidth="2"
          strokeLinecap="round"
          markerEnd={`url(#${arrowId})`}
        />
      ))}
    </svg>
  );
}

// In-flow editors let native table layout size rows, including merged cells.
function AuditorListCell({ value, style, ...props }) {
  const ref = useRef(null);
  const resize = () => {
    const editor = ref.current;
    if (!editor) return;
    editor.style.height = '0px';
    editor.style.height = `${Math.max(28, editor.scrollHeight + 2)}px`;
  };
  useLayoutEffect(resize, [value, style?.fontFamily, style?.fontSize, style?.fontWeight]);
  useLayoutEffect(() => {
    const editor = ref.current;
    let width = editor.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (editor.offsetWidth !== width) {
        width = editor.offsetWidth;
        resize();
      }
    });
    observer.observe(editor);
    return () => observer.disconnect();
  }, []);
  return <textarea {...props} ref={ref} value={value} rows={1} wrap="soft"
    className="process-audit-excel-cell auditor-list-auto-cell"
    style={{ ...style, position: 'static', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'normal', width: '100%', minWidth: 0, maxWidth: '100%', lineHeight: 1.25, paddingTop: 4, paddingBottom: 4 }} />;
}


function applySelectionFormat(command, value) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  let node = range.commonAncestorContainer;
  if (node.nodeType === 3) node = node.parentNode;
  const editableHost = node?.closest?.('[contenteditable="true"]');
  if (!editableHost) return;
  try {
    document.execCommand('styleWithCSS', false, true);
  } catch { }
  if (command === 'fontSizePx') {
    if (!range.collapsed) {
      document.execCommand('fontSize', false, '7');
      const fontEls = editableHost.querySelectorAll('font[size="7"]');
      fontEls.forEach((el) => {
        const span = document.createElement('span');
        span.style.fontSize = `${value}px`;
        span.innerHTML = el.innerHTML;
        el.replaceWith(span);
      });
    } else {
      editableHost.style.fontSize = `${value}px`;
    }
  } else {
    document.execCommand(command, false, value);
  }
  editableHost.dispatchEvent(new Event('input', { bubbles: true }));
}

function ProcedureRichTextCell({ value, readOnly, style, onChange, ...props }) {
  const ref = useRef(null);
  const escapeToHtml = (raw) => {
    const str = String(raw ?? '');
    if (/<(span|b|strong|i|em|u|font|br|div|p)[\s>]/i.test(str)) return str;
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>');
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || document.activeElement === el) return;
    const nextHtml = escapeToHtml(value);
    if (el.innerHTML !== nextHtml) {
      el.innerHTML = nextHtml;
    }
  }, [value]);

  return (
    <div
      {...props}
      ref={ref}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      onInput={(e) => onChange(e.currentTarget.innerHTML)}
      onBlur={(e) => onChange(e.currentTarget.innerHTML)}
      className="process-audit-excel-cell"
      style={{
        ...style,
        outline: 'none',
        cursor: readOnly ? 'default' : 'text',
        overflow: 'visible',
      }}
    />
  );
}

function EditableSheet({
  name,
  form,
  values,
  onCellChange,
  documentId,
  readOnly = false,
  isRevisionSnapshot = false,
  canApprovePendingRevision = false,
  onApproveProcedure,
  onRejectProcedure,
  hodOptions = [],
  approvedDynamicRevisions = [],
  pendingRevisionRow = null,
  onPendingRevisionChange,
  onExtraRowsChange,
  procDrawTool = null,
  onClearProcDrawTool,
  procInsertShape = null,
  onOpenMonthlyPlanFromStar = null,
  isWeeklyDatePickerEnabled = false,
  employees = [],
}) {
  const rowKey = `process_audit_extra_auditors_${documentId}`;
  const [rejectModal, setRejectModal] = useState({ isOpen: false, stepAddress: null, reason: '' });
  const [removeStarConfirm, setRemoveStarConfirm] = useState({ isOpen: false, address: '' });
  const [weekDatePicker, setWeekDatePicker] = useState({ isOpen: false, address: '', weekLabel: '', date: '' });
  const [cpPicker, setCpPicker] = useState({ isOpen: false, address: '', selectedModelId: '' });
  const [cpViewerDoc, setCpViewerDoc] = useState(null);
  const [cpRemoveConfirm, setCpRemoveConfirm] = useState({ isOpen: false, address: '' });
  const [durationWatch, setDurationWatch] = useState({ isOpen: false, address: '', initialValue: '' });
  const [auditorPicker, setAuditorPicker] = useState({
    isOpen: false,
    address: '',
    search: '',
    showCustomInput: false,
    customName: '',
  });

  const parseSelectedAuditors = (rawVal) =>
    String(rawVal ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const peControlPlanModels = useMemo(() => {
    if (name !== 'Auditer Plan' || !cpPicker.isOpen) return [];
    return loadPeControlPlanModels();
  }, [name, cpPicker.isOpen]);

  const parseAuditorHourValue = (rawVal) => {
    const s = String(rawVal ?? '').trim();
    const personMatch = s.match(/(\d+)\s*Person/i);
    const auditorNum = personMatch ? Math.min(10, Math.max(1, parseInt(personMatch[1], 10))) : '';
    const hhmmMatch = s.match(/(\d{1,2}:\d{2})/);
    let timeStr = '';
    if (hhmmMatch) {
      const [h, m] = hhmmMatch[1].split(':');
      timeStr = `${String(parseInt(h, 10) || 0).padStart(2, '0')}:${String(parseInt(m, 10) || 0).padStart(2, '0')}`;
    } else {
      const hrMatch = s.match(/(\d+)\s*hour/i);
      if (hrMatch) {
        timeStr = `${String(parseInt(hrMatch[1], 10) || 0).padStart(2, '0')}:00`;
      }
    }
    return { auditorNum, timeStr };
  };

  const formatAuditorHourValue = (auditorNum, timeStr) => {
    const parts = [];
    if (auditorNum) parts.push(`${auditorNum} Person`);
    if (timeStr) parts.push(`${timeStr} hrs`);
    return parts.join(' / ');
  };
  const isStepApproved = (val) => String(val ?? '').startsWith('Approved | ');
  const isStepStamped = (val) => {
    const s = String(val ?? '');
    return s.startsWith('Approved | ') || s.startsWith('Rejected | ');
  };
  const stripRolePrefix = (val, prefix) =>
    String(val ?? '')
      .replace(new RegExp(`^${prefix}\\s*`, 'i'), '')
      .trim();
  const surfaceRef = useRef(null);
  const overlayStorageKey = `process_audit_proc_overlays_${documentId}`;
  const [procOverlays, setProcOverlays] = useState(() => {
    if (name !== 'Procedure') return [];
    try { return JSON.parse(localStorage.getItem(`process_audit_proc_overlays_${documentId}`)) || []; }
    catch { return []; }
  });
  const [selectedOverlayId, setSelectedOverlayId] = useState(null);
  const [drawDraft, setDrawDraft] = useState(null);
  const drawStartRef = useRef(null);
  const dragStateRef = useRef(null);
  const [extraRows, setExtraRows] = useState(() => {
    try { return JSON.parse(localStorage.getItem(rowKey)) || { active: [], left: [] }; }
    catch { return { active: [], left: [] }; }
  });
  const saveExtraRows = (next) => {
    setExtraRows(next);
    localStorage.setItem(rowKey, JSON.stringify(next));
    onExtraRowsChange?.(next);
  };
  const extraSection = (section) => <>
    {extraRows[section].map((row, index) => {
      const hasExtraRowData = row.slice(0, 19).some((v) => String(v ?? '').trim() !== '');
      if (readOnly && !hasExtraRowData) return null;
      return (
        <tr key={`${section}-${index}`} style={{ height: 32 }}>
          {row.slice(0, 19).map((value, column) => {
            const address = `${String.fromCharCode(65 + column)}${section === 'left' ? 17 : 8}`;
            const sourceCell = form.cells.find(cell => cell[0] === address);
            const sourceStyle = form.styles[sourceCell?.[2]] || {};
            return <td key={column} style={{ border: '1px solid #000', padding: 0, verticalAlign: sourceStyle.vertical || 'middle' }}>
              <AuditorListCell aria-label={`${section === 'left' ? 'Left auditors' : 'Process auditors'} row ${index + 1}, column ${column + 1}`} value={value} readOnly={readOnly}
                style={{ fontFamily: sourceStyle.fontName || 'Calibri', fontSize: `${Math.max(sourceStyle.fontSize || 11, 14)}pt`, textAlign: sourceStyle.horizontal || 'left', paddingLeft: 3, paddingRight: 3, background: 'transparent' }}
                onChange={event => saveExtraRows({ ...extraRows, [section]: extraRows[section].map((r, i) => i === index ? r.map((v, c) => c === column ? event.target.value : v) : r) })} />
            </td>;
          })}
          <td style={{ border: '1px solid #000', padding: '2px 4px', textAlign: 'center', verticalAlign: 'middle' }}>
            {section === 'active' && !readOnly ? (
              <button
                type="button"
                className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                onClick={() => saveExtraRows({
                  ...extraRows,
                  active: extraRows.active.filter((_, i) => i !== index),
                  left: hasExtraRowData ? [...extraRows.left, row.slice(0, 19)] : extraRows.left,
                })}
              >
                Remove
              </button>
            ) : section === 'left' && !readOnly ? (
              hasExtraRowData ? (
                <button
                  type="button"
                  className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  onClick={() => saveExtraRows({
                    ...extraRows,
                    left: extraRows.left.filter((_, i) => i !== index),
                    active: [...extraRows.active, row.slice(0, 19)],
                  })}
                >
                  Revert
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  onClick={() => saveExtraRows({
                    ...extraRows,
                    left: extraRows.left.filter((_, i) => i !== index),
                  })}
                >
                  Remove
                </button>
              )
            ) : null}
          </td>
        </tr>
      );
    })}
    {!readOnly && (
      <tr><td colSpan={form.columns} style={{ padding: 4, textAlign: 'right' }}>
        <button type="button" className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700 hover:bg-blue-100" onClick={() => saveExtraRows({ ...extraRows, [section]: [...extraRows[section], Array(19).fill('')] })}>+ Add Row — {section === 'left' ? 'Left Auditors' : 'Process Auditor List'}</button>
      </td></tr>
    )}
  </>;
  if (name === 'Auditer List') form = {
    ...form,
    columns: form.columns + 1,
    columnWidths: [...form.columnWidths, 95],
    rowHeights: form.rowHeights.map(h => Math.min(h, 36)),
    // Revision history and full-width banners span through the Actions column (T).
    merges: [
      ...form.merges.map(range =>
        range
          .replace(/:M(4[0-9]|50)$/, ':T$1')
          .replace(/:S(2|3|4|5|16|39|4[0-9]|50)$/, ':T$1')
      ),
      'T6:T7',
    ],
  };
  const renderApprovalCell = ({
    address,
    rawValue,
    rowSpan = 1,
    colSpan = 1,
    style,
    prefixLabel = '',
    stepActive = true,
    hodSelect = null,
  }) => {
    const raw = String(rawValue ?? '');
    if (raw.startsWith('Approved | ')) {
      const [, personName = '', actionDateTime = ''] = raw.split(' | ');
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, verticalAlign: 'middle' }}>
          <div className="flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 text-[11px] bg-emerald-50/80 w-full h-full">
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">Approved</span>
            <span className="text-slate-600 font-medium leading-tight">{actionDateTime}</span>
            <span className="text-slate-900 font-bold leading-tight">{personName}</span>
          </div>
        </td>
      );
    }
    if (raw.startsWith('Rejected | ')) {
      const [firstLine = '', ...restLines] = raw.split('\n');
      const [, personName = '', actionDateTime = ''] = firstLine.split(' | ');
      const reason = restLines.join(' ').replace(/^reason\s*(?:of rejection)?\s*:\s*/i, '');
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, verticalAlign: 'middle' }}>
          <div className="flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 text-[11px] bg-rose-50/80 w-full h-full">
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">Rejected</span>
            <span className="text-slate-600 font-medium leading-tight">{actionDateTime}</span>
            <span className="text-slate-900 font-bold leading-tight">{personName}</span>
            <span className="text-[10.5px] text-rose-800 whitespace-pre-wrap break-words leading-tight">
              <span className="font-semibold">Reason:</span> {reason}
            </span>
          </div>
        </td>
      );
    }
    const isHorizontalPlanApproval = name === 'Auditer Plan';
    if (canApprovePendingRevision && stepActive) {
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, textAlign: isHorizontalPlanApproval ? 'left' : 'center', verticalAlign: 'middle', overflow: 'hidden', padding: 0 }}>
          {isHorizontalPlanApproval ? (
            <div className="flex flex-row items-center justify-between gap-4 px-5 py-2.5 w-full h-full box-border">
              <div className="flex items-center gap-2 min-w-0">
                {prefixLabel && (
                  <span className="text-[24px] font-bold text-slate-800 whitespace-nowrap">{prefixLabel}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onApproveProcedure?.(address)}
                  className="px-7 py-3 rounded-xl text-[20px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shadow-xs transition active:scale-95"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: true, stepAddress: address, reason: '' })}
                  className="px-7 py-3 rounded-xl text-[20px] font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs transition active:scale-95"
                >
                  Reject
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 w-full h-full box-border text-center">
              {prefixLabel && (
                <span className="text-[11px] font-bold text-slate-800 max-w-full truncate text-center">{prefixLabel}</span>
              )}
              {hodSelect}
              <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => onApproveProcedure?.(address)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shadow-2xs transition active:scale-95"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: true, stepAddress: address, reason: '' })}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-2xs transition active:scale-95"
                >
                  Reject
                </button>
              </div>
            </div>
          )}
        </td>
      );
    }
    if (canApprovePendingRevision && !stepActive) {
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, textAlign: isHorizontalPlanApproval ? 'left' : 'center', verticalAlign: 'middle', overflow: 'hidden', padding: 0 }}>
          {isHorizontalPlanApproval ? (
            <div className="flex flex-row items-center justify-between gap-4 px-5 py-2.5 text-xs text-slate-500 bg-slate-50/80 w-full h-full box-border">
              <div className="flex items-center gap-2 min-w-0">
                {prefixLabel && (
                  <span className="text-[24px] font-bold text-slate-700 whitespace-nowrap">{prefixLabel}</span>
                )}
              </div>
              <div className="flex flex-col items-end justify-center gap-1.5 shrink-0">
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled
                    className="px-7 py-3 rounded-xl text-[20px] font-bold bg-emerald-600/35 text-white cursor-not-allowed"
                    title="Awaiting previous stage approval"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled
                    className="px-7 py-3 rounded-xl text-[20px] font-bold bg-rose-600/35 text-white cursor-not-allowed"
                    title="Awaiting previous stage approval"
                  >
                    Reject
                  </button>
                </div>
                <span className="px-3 py-1 rounded-md bg-slate-200/80 text-slate-600 text-[14px] font-semibold text-center">
                  Pending previous step
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] text-slate-500 bg-slate-50/80 w-full h-full box-border text-center">
              {prefixLabel && (
                <span className="font-semibold text-slate-600 max-w-full truncate text-center">{prefixLabel}</span>
              )}
              <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  disabled
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600/35 text-white cursor-not-allowed"
                  title="Awaiting previous stage approval"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-600/35 text-white cursor-not-allowed"
                  title="Awaiting previous stage approval"
                >
                  Reject
                </button>
              </div>
              <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 text-[10px] font-semibold text-center">
                Pending previous step
              </span>
            </div>
          )}
        </td>
      );
    }
    return null;
  };
  const auditorLayoutCell = (address, colSpan, options = {}) => {
    const source = form.cells.find(cell => cell[0] === address);
    const sourceStyle = form.styles[source?.[2]] || {};
    const defaultPrefix =
      address === 'C50' ? 'Checked By:' : address === 'E50' ? 'Reviewed By:' : address === 'G50' ? 'Approved By:' : '';
    const rawVal = values[address] ?? (address === 'E50' ? 'Reviewed By:' : address === 'C50' ? 'Checked By:' : source?.[1] ?? '');

    if (['C50', 'E50', 'G50'].includes(address) && isRevisionSnapshot) {
      const c50Approved = isStepApproved(values.C50);
      const e50Approved = isStepApproved(values.E50);
      const stepActive =
        address === 'C50'
          ? !isStepStamped(rawVal)
          : address === 'E50'
          ? c50Approved && !isStepStamped(rawVal)
          : c50Approved && e50Approved && !isStepStamped(rawVal);
      const rendered = renderApprovalCell({
        address,
        rawValue: rawVal,
        colSpan,
        style: { padding: 4, border: options.border ? '1px solid #000' : undefined },
        prefixLabel: defaultPrefix,
        stepActive,
      });
      if (rendered) return rendered;
    }

    const cleanVal = ['C50', 'E50', 'G50'].includes(address)
      ? isStepStamped(rawVal)
        ? rawVal
        : defaultPrefix
      : rawVal;

    return <td key={address} colSpan={colSpan}
      style={{ verticalAlign: 'middle', padding: 4, border: options.border ? '1px solid #000' : undefined }}>
      <AuditorListCell aria-label={`${name} ${address}`}
        value={cleanVal}
        readOnly={readOnly || ['A50', 'C50', 'E50', 'G50'].includes(address)}
        onChange={event => onCellChange(address, event.target.value)}
        style={{ fontFamily: sourceStyle.fontName || 'Calibri', fontSize: '14pt', fontWeight: options.bold ? 'bold' : 'normal', textAlign: options.align || 'left', whiteSpace: 'pre-wrap' }} />
    </td>;
  };
  const auditorLayoutRow = (row) => {
    if (row === 1) return <tr key="company-header">
      <td colSpan={2} style={{ padding: 12, verticalAlign: 'middle' }}>
        <img src={FORM_ASSETS['auditer-list-logo.jpeg']} alt="FME" style={{ width: 135, height: 48, objectFit: 'contain', maxWidth: '100%' }} />
      </td>
      {auditorLayoutCell('S1', 18, { bold: true, align: 'right' })}
    </tr>;
    if (row >= 36 && row <= 38) return <tr key={`auditor-note-${row}`}>
      <td />{auditorLayoutCell(`B${row}`, 19, { bold: true })}
    </tr>;
    if (row === 50) return <tr key="signatures" style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
      {auditorLayoutCell('A50', 2, { bold: true })}
      {auditorLayoutCell('C50', 2, { bold: true })}
      {auditorLayoutCell('E50', 2, { bold: true })}
      {auditorLayoutCell('G50', 14, { bold: true })}
    </tr>;
    if (row === 51) return <tr key="document-footer">
      {auditorLayoutCell('A51', 2)}
      {auditorLayoutCell('C51', 2)}
      {auditorLayoutCell('E51', 2)}
      {auditorLayoutCell('G51', 14)}
    </tr>;
    return null;
  };
  const viewportRef = useRef(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const sheet = useMemo(() => {
    const cells = Array.from({ length: form.rows }, () => Array(form.columns).fill(null));
    const merges = new Map();
    const covered = new Set();

    form.merges.forEach((range) => {
      const merge = mergeRange(range);
      merges.set(merge.first, merge);
      for (let row = merge.start.row; row < merge.start.row + merge.rows; row += 1) {
        for (let column = merge.start.column; column < merge.start.column + merge.columns; column += 1) {
          if (row !== merge.start.row || column !== merge.start.column) covered.add(`${row}:${column}`);
        }
      }
    });
    form.cells.forEach(([address, value, styleId, cellType]) => {
      const { row, column } = cellPosition(address);
      cells[row - 1][column - 1] = { address, value, cellType, style: form.styles[styleId] || {} };
    });

    return { cells, merges, covered };
  }, [form]);

  const hiddenColumns = new Set(form.hiddenColumns || []);
  const sheetWidth = form.columnWidths.reduce(
    (total, width, index) => total + (hiddenColumns.has(index + 1) ? 0 : width),
    0,
  );
  const sheetHeight = form.rowHeights.reduce((total, height) => total + height, 0);
  const drawing = name === 'Procedure' ? procedureFlowchart : null;
  // The worksheet cell grid defines the form's bounds. Do not let stray
  // off-sheet drawing anchors create an oversized canvas or blank tail.
  const viewWidth = sheetWidth;
  const viewHeight = sheetHeight;
  const fittedZoom = viewportWidth > 0 ? Math.min(1, viewportWidth / viewWidth) : 1;
  const formZoom = name === 'Auditer Plan'
    ? Math.max(fittedZoom * 1.5, 0.6)
    : (name === 'Auditer List' ? Math.max(fittedZoom, 0.75) : fittedZoom);
  const hiddenRows = new Set(form.hiddenRows || []);
  const imagePositions = form.images.map((image, index) => ({
    ...image,
    key: `${image.asset}-${index}`,
    left: form.columnWidths.slice(0, image.col - 1).reduce((total, width) => total + width, 0) + image.x,
    top: form.rowHeights.slice(0, image.row - 1).reduce((total, height) => total + height, 0) + image.y,
  }));

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const measureAvailableWidth = () => {
      setViewportWidth(viewport.clientWidth);
    };
    const resizeObserver = new ResizeObserver(measureAvailableWidth);
    resizeObserver.observe(viewport);
    window.addEventListener('resize', measureAvailableWidth);
    measureAvailableWidth();
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', measureAvailableWidth);
    };
  }, []);

  useEffect(() => {
    if (viewportRef.current) viewportRef.current.scrollLeft = 0;
  }, [viewportWidth, formZoom]);

  useEffect(() => {
    if (name !== 'Procedure') return;
    try { localStorage.setItem(overlayStorageKey, JSON.stringify(procOverlays)); } catch { }
  }, [name, overlayStorageKey, procOverlays]);

  const getSurfacePoint = (clientX, clientY) => {
    const surface = surfaceRef.current;
    if (!surface) return { x: 0, y: 0 };
    const rect = surface.getBoundingClientRect();
    const scale = rect.width > 0 ? rect.width / viewWidth : 1;
    return {
      x: Math.max(0, Math.min(viewWidth, (clientX - rect.left) / scale)),
      y: Math.max(0, Math.min(viewHeight, (clientY - rect.top) / scale)),
    };
  };

  const createDefaultSize = (type) => {
    if (type === 'square' || type === 'diamond' || type === 'circle') return { width: 96, height: 96 };
    if (type === 'arrow-right') return { width: 120, height: 28 };
    if (type === 'arrow-down') return { width: 28, height: 96 };
    if (type === 'line') return { width: 120, height: 20 };
    if (type === 'textbox') return { width: 180, height: 64 };
    return { width: 160, height: 60 };
  };

  useEffect(() => {
    if (name !== 'Procedure' || !procInsertShape?.type) return;
    const { width, height } = createDefaultSize(procInsertShape.type);
    const scrollTop = viewportRef.current?.scrollTop || 0;
    const scale = surfaceRef.current ? (surfaceRef.current.getBoundingClientRect().width / viewWidth) : 1;
    const yPos = Math.max(80, Math.round(scrollTop / (scale || 1)) + 140);
    const xPos = Math.round((viewWidth - width) / 2);
    const newId = `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setProcOverlays((prev) => [
      ...prev,
      {
        id: newId,
        type: procInsertShape.type,
        x: xPos,
        y: yPos,
        width,
        height,
        html: procInsertShape.type === 'textbox' ? 'Type text...' : '',
      },
    ]);
    setSelectedOverlayId(newId);
  }, [procInsertShape?.nonce]);

  useEffect(() => {
    const handleWindowMove = (e) => {
      if (dragStateRef.current) {
        const { id, mode, startX, startY, origX, origY, origW, origH } = dragStateRef.current;
        const pt = getSurfacePoint(e.clientX, e.clientY);
        const dx = pt.x - startX;
        const dy = pt.y - startY;
        setProcOverlays((prev) => prev.map((ov) => {
          if (ov.id !== id) return ov;
          if (mode === 'move') {
            return { ...ov, x: Math.max(0, Math.round(origX + dx)), y: Math.max(0, Math.round(origY + dy)) };
          }
          return {
            ...ov,
            width: Math.max(24, Math.round(origW + dx)),
            height: Math.max(20, Math.round(origH + dy)),
          };
        }));
      } else if (drawStartRef.current) {
        const pt = getSurfacePoint(e.clientX, e.clientY);
        const sx = drawStartRef.current.x;
        const sy = drawStartRef.current.y;
        setDrawDraft({
          x: Math.min(sx, pt.x),
          y: Math.min(sy, pt.y),
          width: Math.abs(pt.x - sx),
          height: Math.abs(pt.y - sy),
        });
      }
    };
    const handleWindowUp = () => {
      if (dragStateRef.current) {
        dragStateRef.current = null;
      }
      if (drawStartRef.current) {
        const draft = drawDraft;
        const startPt = drawStartRef.current;
        drawStartRef.current = null;
        setDrawDraft(null);
        const toolType = procDrawTool || 'textbox';
        const def = createDefaultSize(toolType);
        const hasDrag = draft && draft.width >= 18 && draft.height >= 14;
        const newId = `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setProcOverlays((prev) => [
          ...prev,
          {
            id: newId,
            type: toolType,
            x: Math.round(hasDrag ? draft.x : startPt.x),
            y: Math.round(hasDrag ? draft.y : startPt.y),
            width: Math.round(hasDrag ? draft.width : def.width),
            height: Math.round(hasDrag ? draft.height : def.height),
            html: toolType === 'textbox' ? 'Type text...' : '',
          },
        ]);
        setSelectedOverlayId(newId);
        onClearProcDrawTool?.();
      }
    };
    window.addEventListener('mousemove', handleWindowMove);
    window.addEventListener('mouseup', handleWindowUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMove);
      window.removeEventListener('mouseup', handleWindowUp);
    };
  }, [drawDraft, procDrawTool, viewWidth, viewHeight]);

  return (
    <div
      ref={viewportRef}
      className={`flex min-h-0 w-full min-w-0 flex-1 overflow-x-auto overflow-y-auto rounded-xl border border-slate-300 bg-white justify-start`}
      aria-label={`${name} Excel form`}
    >
      <div
        ref={surfaceRef}
        onMouseDown={(e) => {
          if (name === 'Procedure' && procDrawTool) {
            e.preventDefault();
            const pt = getSurfacePoint(e.clientX, e.clientY);
            drawStartRef.current = pt;
            setDrawDraft({ x: pt.x, y: pt.y, width: 0, height: 0 });
          } else if (e.target === surfaceRef.current) {
            setSelectedOverlayId(null);
          }
        }}
        className="relative shrink-0 form-zoom-surface"
        style={{
          width: viewWidth,
          height: name === 'Auditer List' ? 'auto' : viewHeight,
          zoom: `calc(${formZoom} * var(--form-zoom, 1))`,
          cursor: name === 'Procedure' && procDrawTool ? 'crosshair' : undefined,
        }}
      >
        <table
          className={`process-audit-excel-table ${name === 'Auditer List' ? 'auditor-list-table' : ''}`}
          role="table"
          aria-label={`${name} source worksheet`}
          style={{ width: sheetWidth, height: name === 'Auditer List' ? 'auto' : sheetHeight, tableLayout: 'fixed', borderCollapse: 'collapse' }}
        >
          <colgroup>
            {form.columnWidths.map((width, index) => (
              <col key={index} style={{ width: `${width}px`, minWidth: `${width}px`, display: hiddenColumns.has(index + 1) ? 'none' : undefined }} />
            ))}
          </colgroup>
          <tbody>
            {sheet.cells.map((rowCells, rowIndex) => name === 'Auditer List' && [1, 36, 37, 38, 50, 51].includes(rowIndex + 1) ? auditorLayoutRow(rowIndex + 1) : (
              <React.Fragment key={rowIndex}>
                {name === 'Auditer List' && rowIndex === 15 && extraSection('active')}
                {name === 'Auditer List' && rowIndex === 34 && extraSection('left')}
                <tr
                  key={rowIndex}
                  style={{
                    height:
                      name === 'Auditer Plan' && rowIndex === (form?.isWeeklyPlanSheet ? 57 : 56)
                        ? Math.max(form.rowHeights[rowIndex] || 0, 110)
                        : form.rowHeights[rowIndex],
                    display:
                      hiddenRows.has(rowIndex + 1) ||
                      (name === 'Auditer List' &&
                        ((extraRows.removedActiveRows || []).includes(rowIndex) ||
                          (extraRows.removedLeftRows || []).includes(rowIndex) ||
                          (((rowIndex >= 7 && rowIndex <= 14) || (rowIndex >= 16 && rowIndex <= 33)) &&
                            !Array.from({ length: 19 }, (_, colIdx) => {
                              const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                              return String(values[colAddr] ?? rowCells[colIdx]?.value ?? '').trim();
                            }).some(Boolean))))
                        ? 'none'
                        : undefined,
                  }}
                >
                  {rowCells.map((cell, columnIndex) => {
                    if (sheet.covered.has(`${rowIndex + 1}:${columnIndex + 1}`)) return null;
                    const currentCell = cell || {
                      address: `${String.fromCharCode(65 + columnIndex)}${rowIndex + 1}`,
                      value: '',
                      cellType: 'text',
                      style: {},
                    };
                    const { address, style } = currentCell;
                    const merge = sheet.merges.get(address);
                    if (name === 'Auditer List' && columnIndex === 19) {
                      if (address === 'T6') {
                        return (
                          <td
                            key={address}
                            rowSpan={2}
                            colSpan={1}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: '14pt',
                              fontWeight: 'bold',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                            }}
                          >
                            Actions
                          </td>
                        );
                      }
                      const isActiveAuditorRow = rowIndex >= 7 && rowIndex <= 14;
                      const isLeftAuditorRow = rowIndex >= 16 && rowIndex <= 33;
                      if (!isActiveAuditorRow && !isLeftAuditorRow) {
                        return (
                          <td
                            key={address}
                            rowSpan={merge?.rows || 1}
                            colSpan={merge?.columns || 1}
                            style={{ border: 'none', padding: 0 }}
                          />
                        );
                      }
                      const rowData = Array.from({ length: 19 }, (_, colIdx) => {
                        const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                        return String(values[colAddr] ?? rowCells[colIdx]?.value ?? '');
                      });
                      const hasRowData = rowData.some((v) => v.trim() !== '');
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{
                            border: '1px solid #000',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            padding: '2px 4px',
                          }}
                        >
                          {isActiveAuditorRow && !readOnly && hasRowData ? (
                            <button
                              type="button"
                              className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              onClick={() => {
                                const prevRemoved = Array.isArray(extraRows.removedActiveRows) ? extraRows.removedActiveRows : [];
                                saveExtraRows({
                                  ...extraRows,
                                  left: [...extraRows.left, rowData],
                                  removedActiveRows: prevRemoved.includes(rowIndex) ? prevRemoved : [...prevRemoved, rowIndex],
                                });
                                for (let colIdx = 0; colIdx < 19; colIdx += 1) {
                                  const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                                  onCellChange(colAddr, '');
                                }
                              }}
                            >
                              Remove
                            </button>
                          ) : isLeftAuditorRow && !readOnly && hasRowData ? (
                            <button
                              type="button"
                              className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                              onClick={() => {
                                const prevRemovedLeft = Array.isArray(extraRows.removedLeftRows) ? extraRows.removedLeftRows : [];
                                saveExtraRows({
                                  ...extraRows,
                                  active: [...extraRows.active, rowData],
                                  removedLeftRows: prevRemovedLeft.includes(rowIndex) ? prevRemovedLeft : [...prevRemovedLeft, rowIndex],
                                });
                                for (let colIdx = 0; colIdx < 19; colIdx += 1) {
                                  const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                                  onCellChange(colAddr, '');
                                }
                              }}
                            >
                              Revert
                            </button>
                          ) : null}
                        </td>
                      );
                    }
                    const isSuppressedProcedureLink = name === 'Procedure' && ['J29', 'J59'].includes(address);
                    const isProcedureApprovedByHeader = name === 'Procedure' && address === 'G7';
                    const value = isSuppressedProcedureLink ? '' : values[address] ?? currentCell.value;
                    const horizontal = style.horizontal && style.horizontal !== 'general'
                      ? style.horizontal
                      : currentCell.cellType === 'number' ? 'right' : 'left';
                    let overflowWidth = form.columnWidths[columnIndex];
                    const expandsLeft = horizontal === 'right';
                    const canOverflow = name !== 'Auditer List' && !merge?.columns && !style.wrap && horizontal === 'left' && !String(value).includes('\n');
                    const canOverflowLeft = name !== 'Auditer List' && !merge?.columns && !style.wrap && horizontal === 'right' && !String(value).includes('\n');
                    if (canOverflow || canOverflowLeft) {
                      const step = expandsLeft ? -1 : 1;
                      for (let nextColumn = columnIndex + step;
                        nextColumn >= 0 && nextColumn < rowCells.length;
                        nextColumn += step) {
                        const nextCell = rowCells[nextColumn];
                        const nextValue = nextCell && (values[nextCell.address] ?? nextCell.value);
                        if (String(nextValue ?? '').length > 0) break;
                        overflowWidth += form.columnWidths[nextColumn];
                      }
                      overflowWidth = Math.min(
                        overflowWidth,
                        Math.max(form.columnWidths[columnIndex], getNaturalTextWidth(value, style.fontSize, style.bold) + 8)
                      );
                    }
                    const isOverflowing = overflowWidth > form.columnWidths[columnIndex];
                    const effectiveFontColor = (style.fontColor === '#FFFFFF' && (!style.fill || style.fill === '#FFFFFF'))
                      ? '#000000'
                      : (style.fontColor || '#000000');
                    const cellStyle = {
                      position: 'relative',
                      backgroundColor: style.fill || 'transparent',
                      color: effectiveFontColor,
                      fontFamily: style.fontName || 'Calibri',
                      fontSize: `${name === 'Auditer List' ? Math.max(style.fontSize || 11, 14) : style.fontSize || 11}pt`,
                      fontWeight: style.bold ? 'bold' : 'normal',
                      fontStyle: style.italic ? 'italic' : 'normal',
                      textAlign: horizontal,
                      verticalAlign: style.vertical || (name === 'Auditer List' ? 'middle' : 'bottom'),
                      whiteSpace: name === 'Auditer List' || style.wrap ? 'pre-wrap' : 'pre',
                      padding: 0,
                      overflow: isOverflowing ? 'visible' : 'hidden',
                      ...Object.fromEntries(
                        ['Left', 'Right', 'Top', 'Bottom']
                          .filter((edge) => style[`border${edge}`])
                          .map((edge) => [`border${edge}`, cssBorder(style[`border${edge}`])])
                      ),
                    };
                    const textStyle = {
                      fontFamily: cellStyle.fontFamily,
                      fontSize: cellStyle.fontSize,
                      fontWeight: cellStyle.fontWeight,
                      fontStyle: cellStyle.fontStyle,
                      color: cellStyle.color,
                      textAlign: cellStyle.textAlign,
                      textDecoration: style.strike ? 'line-through' : style.underline ? 'underline' : undefined,
                      paddingLeft: style.indent ? `${style.indent * 3}px` : '3px',
                      paddingRight: '3px',
                      paddingTop: '1px',
                      paddingBottom: '1px',
                      whiteSpace: style.wrap ? 'pre-wrap' : 'pre',
                      overflowWrap: style.wrap ? 'anywhere' : 'normal',
                      ...(isOverflowing ? {
                        zIndex: 1,
                        width: `${overflowWidth}px`,
                        ...(expandsLeft ? { left: 'auto', right: 0 } : {}),
                      } : {}),
                    };

                    const isWeeklyLayout = Boolean(form?.isWeeklyPlanSheet);
                    const isMonthlyCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^[G-N]([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^[G-R]([4-9]|[1-4][0-9])$/.test(address));
                    const isInSheetLegendPlan =
                      name === 'Auditer Plan' && address === (isWeeklyLayout ? 'C51' : 'C50');
                    const isInSheetLegendActual =
                      name === 'Auditer Plan' && address === (isWeeklyLayout ? 'C52' : 'C51');
                    const isInSheetLegendDelay =
                      name === 'Auditer Plan' && address === (isWeeklyLayout ? 'C53' : 'C52');

                    if (isMonthlyCell) {
                      const planVsActualAddr = `F${rowIndex + 1}`;
                      const rowSectionLabel = String(
                        values[planVsActualAddr] ?? rowCells[5]?.value ?? ''
                      )
                        .trim()
                        .toLowerCase();
                      const isPlanRow = rowSectionLabel === 'plan' || (!rowSectionLabel && (isWeeklyLayout ? rowIndex % 2 === 0 : rowIndex % 2 === 1));
                      const isActualRow = rowSectionLabel === 'actual' || (!rowSectionLabel && (isWeeklyLayout ? rowIndex % 2 === 1 : rowIndex % 2 === 0));
                      const cellDateValue = values[`${address}__date`] || '';
                      const formatShortDate = (iso) => {
                        if (!iso) return '';
                        const d = new Date(`${iso}T00:00:00`);
                        if (Number.isNaN(d.getTime())) return iso;
                        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                      };
                      const colLetter = address.replace(/\d+$/, '');
                      const getWeekLabel = (col) => {
                        if (['G', 'H'].includes(col)) return 'Week-1';
                        if (['I', 'J'].includes(col)) return 'Week-2';
                        if (['K', 'L'].includes(col)) return 'Week-3';
                        if (['M', 'N'].includes(col)) return 'Week-4';
                        return 'Week';
                      };

                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, backgroundColor: '#ffffff' }}
                        >
                          <button
                            type="button"
                            aria-label={`${name} ${address}`}
                            onClick={() => {
                              if (isWeeklyLayout && isPlanRow && isWeeklyDatePickerEnabled) {
                                setWeekDatePicker({
                                  isOpen: true,
                                  address,
                                  weekLabel: getWeekLabel(colLetter),
                                  date: cellDateValue || '',
                                });
                                return;
                              }
                              if (!isWeeklyLayout && isPlanRow && onOpenMonthlyPlanFromStar) {
                                if (value === 'yellow') {
                                  setRemoveStarConfirm({ isOpen: true, address });
                                } else {
                                  onCellChange(address, 'yellow');
                                }
                                return;
                              }
                              let nextState = '';
                              if (isPlanRow) {
                                nextState = value === 'yellow' ? '' : 'yellow';
                              } else if (isActualRow) {
                                nextState =
                                  value === 'green'
                                    ? 'blue'
                                    : value === 'blue'
                                      ? ''
                                      : 'green';
                              } else {
                                nextState =
                                  value === 'yellow' ? 'green' :
                                    value === 'green' ? 'blue' :
                                      value === 'blue' ? '' : 'yellow';
                              }
                              onCellChange(address, nextState);
                            }}
                            className="process-audit-star-cell flex-col gap-0.5"
                            style={textStyle}
                          >
                            {['yellow', 'green', 'blue'].includes(value) && (
                              <span
                                onClick={(e) => {
                                  if (!isWeeklyLayout && isPlanRow && value === 'yellow' && onOpenMonthlyPlanFromStar) {
                                    e.stopPropagation();
                                    const monthIdx = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'].indexOf(colLetter);
                                    if (monthIdx >= 0) {
                                      onOpenMonthlyPlanFromStar(monthIdx, address);
                                    }
                                  }
                                }}
                                title={
                                  !isWeeklyLayout && isPlanRow && value === 'yellow' && onOpenMonthlyPlanFromStar
                                    ? 'Click star to open Monthly Sheet'
                                    : undefined
                                }
                                className="inline-flex items-center justify-center"
                              >
                                <StarIcon color={value} size={32} />
                              </span>
                            )}
                            {isWeeklyLayout && cellDateValue && (
                              <span className="text-[10px] font-bold text-slate-700 leading-none">
                                {formatShortDate(cellDateValue)}
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    }

                    if (isInSheetLegendPlan && !value) {
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={cellStyle}
                        >
                          <div
                            className="process-audit-star-cell pointer-events-none"
                            style={textStyle}
                          >
                            <StarIcon color="yellow" size={48} />
                          </div>
                        </td>
                      );
                    }

                    if (isInSheetLegendActual && !value) {
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={cellStyle}
                        >
                          <div
                            className="process-audit-star-cell pointer-events-none"
                            style={textStyle}
                          >
                            <StarIcon color="green" size={48} />
                          </div>
                        </td>
                      );
                    }

                    if (isInSheetLegendDelay && !value) {
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={cellStyle}
                        >
                          <div
                            className="process-audit-star-cell pointer-events-none"
                            style={textStyle}
                          >
                            <StarIcon color="blue" size={48} />
                          </div>
                        </td>
                      );
                    }

                    if (name === 'Procedure' && ['D9', 'E9', 'G9'].includes(address) && isRevisionSnapshot) {
                      const d9Approved = isStepApproved(values.D9);
                      const e9Approved = isStepApproved(values.E9);
                      const stepActive =
                        address === 'D9'
                          ? !isStepStamped(value)
                          : address === 'E9'
                          ? d9Approved && !isStepStamped(value)
                          : d9Approved && e9Approved && !isStepStamped(value);
                      const rendered = renderApprovalCell({
                        address,
                        rawValue: value,
                        rowSpan: merge?.rows || 1,
                        colSpan: merge?.columns || 1,
                        style: cellStyle,
                        stepActive,
                      });
                      if (rendered) return rendered;
                    }

                    const planCheckedAddr = isWeeklyLayout ? 'F58' : 'F57';
                    const planApprovedAddr = isWeeklyLayout ? 'L58' : 'P57';
                    const planPreparedAddr = isWeeklyLayout ? 'A58' : 'A57';

                    if (name === 'Auditer Plan' && [planCheckedAddr, planApprovedAddr].includes(address)) {
                      const rawPlanSig = String(value ?? '');
                      const hasStamp = isStepStamped(rawPlanSig);
                      const rolePrefix = address === planCheckedAddr ? 'Checked By:' : 'Approved By:';
                      const checkedApproved = isStepApproved(values[planCheckedAddr]);
                      const stepActive =
                        address === planCheckedAddr ? !hasStamp : checkedApproved && !hasStamp;

                      if (hasStamp || canApprovePendingRevision) {
                        const rendered = renderApprovalCell({
                          address,
                          rawValue: rawPlanSig,
                          rowSpan: merge?.rows || 1,
                          colSpan: merge?.columns || 1,
                          style: cellStyle,
                          prefixLabel: hasStamp ? '' : rolePrefix,
                          stepActive,
                        });
                        if (rendered) return rendered;
                      }
                    }

                    const cellDisplayValue =
                      name === 'Procedure' && address === 'A1' &&
                        (String(value ?? '').trim() === 'Standard Operating Procedure (PRC-WH-QA-009)' || String(value ?? '').trim() === 'CONFIDENTIAL')
                        ? ''
                        : name === 'Procedure' && ['D9', 'E9', 'G9'].includes(address)
                        ? isStepStamped(value)
                          ? value
                          : ''
                        : name === 'Auditer Plan' && [planCheckedAddr, planApprovedAddr].includes(address)
                        ? isStepStamped(value)
                          ? value
                          : address === planCheckedAddr
                          ? 'Checked By:'
                          : 'Approved By:'
                        : value;

                    const isSignatureLockedCell =
                      (name === 'Procedure' && ['D9', 'E9', 'G9'].includes(address)) ||
                      (name === 'Auditer Plan' && [planPreparedAddr, planCheckedAddr, planApprovedAddr].includes(address));

                    const isControlPlanDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^C([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^C([4-9]|[1-4][0-9])$/.test(address));

                    const isAuditorHourDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^D([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^D([4-9]|[1-4][0-9])$/.test(address));

                    const isAuditorsNameDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^E([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^E([4-9]|[1-4][0-9])$/.test(address));

                    if (isControlPlanDataCell) {
                      let attachedSheet = null;
                      const rawLink = values[`${address}__cpLink`];
                      if (rawLink) {
                        try {
                          attachedSheet = typeof rawLink === 'string' ? JSON.parse(rawLink) : rawLink;
                        } catch {
                          attachedSheet = null;
                        }
                      }
                      const displayLabel = attachedSheet
                        ? attachedSheet.title || attachedSheet.partName || value || 'Control Plan Sheet'
                        : String(value ?? '').trim();

                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, verticalAlign: 'middle', padding: '4px 6px', whiteSpace: 'normal', overflow: 'hidden' }}
                        >
                          <div className="flex items-center justify-between gap-2 w-full h-full min-h-[40px]">
                            {attachedSheet ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCpViewerDoc(attachedSheet)}
                                  className="text-left text-[15px] font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2 whitespace-normal break-words leading-snug cursor-pointer flex-1 min-w-0"
                                  title={`Open ${displayLabel}${attachedSheet.line ? ` (${attachedSheet.line})` : ''}`}
                                >
                                  {displayLabel}
                                  {attachedSheet.line ? ` (${attachedSheet.line})` : ''}
                                </button>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => setCpRemoveConfirm({ isOpen: true, address })}
                                    className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer transition"
                                    title="Remove attached Control Plan sheet"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <span
                                  className="text-[15px] font-medium text-slate-700 whitespace-normal break-words leading-snug flex-1 min-w-0 text-left"
                                  title={displayLabel}
                                >
                                  {displayLabel || 'Select Control Plan'}
                                </span>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => setCpPicker({ isOpen: true, address, selectedModelId: '' })}
                                    className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 px-3 py-2 text-sm font-bold text-slate-700 cursor-pointer shadow-2xs transition"
                                    title="Select Control Plan from PE-Documents"
                                  >
                                    <ChevronDown className="w-5 h-5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      );
                    }

                    if (isAuditorHourDataCell) {
                      const { auditorNum, timeStr } = parseAuditorHourValue(value);
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, verticalAlign: 'middle', padding: '4px 6px', whiteSpace: 'normal', overflow: 'hidden' }}
                        >
                          <div className="flex flex-row items-stretch gap-2 w-full">
                            <select
                              aria-label={`${name} ${address} Auditor`}
                              disabled={readOnly}
                              value={auditorNum ? String(auditorNum) : ''}
                              onChange={(e) => {
                                const nextNum = e.target.value;
                                onCellChange(address, formatAuditorHourValue(nextNum, timeStr));
                              }}
                              className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-[15px] font-bold text-slate-800 focus:border-blue-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 cursor-pointer shadow-2xs"
                            >
                              <option value="">Auditor (1-10)</option>
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                <option key={num} value={String(num)}>
                                  {num} Person
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                setDurationWatch({
                                  isOpen: true,
                                  address,
                                  initialValue: timeStr || '01:00',
                                })
                              }
                              className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 px-2.5 py-2.5 text-[15px] font-bold text-blue-700 disabled:opacity-60 cursor-pointer shadow-2xs transition"
                              title="Select Hour Required"
                            >
                              <Clock className="w-4 h-4 shrink-0" />
                              <span className="whitespace-nowrap">{timeStr ? `${timeStr} hrs` : 'Set Time'}</span>
                            </button>
                          </div>
                        </td>
                      );
                    }

                    if (isAuditorsNameDataCell) {
                      const selectedList = parseSelectedAuditors(value);
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, verticalAlign: 'middle', padding: '4px 6px', whiteSpace: 'normal', overflow: 'hidden' }}
                        >
                          <div className="flex items-center justify-between gap-2 w-full h-full min-h-[40px]">
                            <div className="flex-1 min-w-0 text-left">
                              {selectedList.length > 0 ? (
                                <span className="text-[15px] font-semibold text-slate-800 whitespace-normal break-words leading-snug">
                                  {selectedList.join(', ')}
                                </span>
                              ) : (
                                <span className="text-[15px] text-slate-400">Select Auditors</span>
                              )}
                            </div>
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAuditorPicker({
                                    isOpen: true,
                                    address,
                                    search: '',
                                    showCustomInput: false,
                                    customName: '',
                                  })
                                }
                                className="shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 px-3 py-2 text-sm font-bold text-slate-700 cursor-pointer shadow-2xs transition"
                                title="Select Auditors from Employee Database"
                              >
                                <ChevronDown className="w-5 h-5" />
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={address}
                        rowSpan={merge?.rows || 1}
                        colSpan={merge?.columns || 1}
                        style={cellStyle}
                      >
                        {name === 'Auditer List' ? (
                          <AuditorListCell
                            aria-label={`${name} ${address}`}
                            value={cellDisplayValue}
                            readOnly={readOnly}
                            onChange={(event) => onCellChange(address, event.target.value)}
                            style={textStyle}
                            spellCheck="false"
                          />
                        ) : name === 'Procedure' && !isSuppressedProcedureLink ? (
                          <ProcedureRichTextCell
                            aria-label={`${name} ${address}`}
                            value={cellDisplayValue}
                            readOnly={readOnly || isSignatureLockedCell}
                            onChange={(html) => onCellChange(address, html)}
                            style={textStyle}
                          />
                        ) : (
                          <textarea
                            aria-label={`${name} ${address}`}
                            value={cellDisplayValue}
                            readOnly={readOnly || isSuppressedProcedureLink || isSignatureLockedCell}
                            onChange={(event) => onCellChange(address, event.target.value)}
                            className="process-audit-excel-cell"
                            style={
                              name === 'Auditer Plan' && [planCheckedAddr, planApprovedAddr].includes(address)
                                ? { ...textStyle, fontSize: 24, fontWeight: 700 }
                                : textStyle
                            }
                            spellCheck="false"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
                {((name === 'Procedure' && rowIndex === 102) || (name === 'Auditer List' && rowIndex === 48)) && (() => {
                  const [c1, c2, c3, c4] = name === 'Auditer List' ? [2, 2, 2, 14] : [3, 1, 2, 5];
                  const cellFontSize = name === 'Auditer List' ? '12pt' : '10pt';
                  return (
                    <>
                      {(approvedDynamicRevisions || []).map((revRow, revIdx) => (
                        <tr key={`${name}-dyn-rev-${revRow.revNo || revIdx}`} style={{ height: 28 }}>
                          <td
                            colSpan={c1}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                            }}
                          >
                            {revRow.revNo}
                          </td>
                          <td
                            colSpan={c2}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                            }}
                          >
                            {revRow.revDate}
                          </td>
                          <td
                            colSpan={c3}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'left',
                              verticalAlign: 'middle',
                              padding: '2px 6px',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {revRow.affectedSection}
                          </td>
                          <td
                            colSpan={c4}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'left',
                              verticalAlign: 'middle',
                              padding: '2px 6px',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {revRow.changeDetails}
                          </td>
                        </tr>
                      ))}
                      {pendingRevisionRow && !readOnly && (
                        <tr key={`${name}-pending-rev-row`} style={{ height: 34, backgroundColor: '#FFFBEB' }}>
                          <td
                            colSpan={c1}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              fontWeight: 'bold',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                              backgroundColor: '#FEF3C7',
                            }}
                            title="Auto-filled Revision No."
                          >
                            {pendingRevisionRow.revNo}
                          </td>
                          <td
                            colSpan={c2}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              fontWeight: 'bold',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                              backgroundColor: '#FEF3C7',
                            }}
                            title="Auto-filled Revision Date"
                          >
                            {pendingRevisionRow.revDate}
                          </td>
                          <td
                            colSpan={c3}
                            style={{
                              border: '1px solid #000',
                              padding: '2px 4px',
                              verticalAlign: 'middle',
                            }}
                          >
                            <input
                              type="text"
                              value={pendingRevisionRow.affectedSection || ''}
                              onChange={(e) => onPendingRevisionChange?.('affectedSection', e.target.value)}
                              placeholder="Affected Sr. No. / page *"
                              className={`w-full px-1.5 py-1 text-[11px] rounded border outline-none ${String(pendingRevisionRow.affectedSection || '').trim()
                                ? 'border-slate-300 bg-white text-slate-900'
                                : 'border-rose-400 bg-rose-50/70 text-slate-900'
                                }`}
                            />
                          </td>
                          <td
                            colSpan={c4}
                            style={{
                              border: '1px solid #000',
                              padding: '2px 4px',
                              verticalAlign: 'middle',
                            }}
                          >
                            <input
                              type="text"
                              value={pendingRevisionRow.changeDetails || ''}
                              onChange={(e) => onPendingRevisionChange?.('changeDetails', e.target.value)}
                              placeholder="Change Details (mandatory) *"
                              className={`w-full px-1.5 py-1 text-[11px] rounded border outline-none ${String(pendingRevisionRow.changeDetails || '').trim()
                                ? 'border-slate-300 bg-white text-slate-900'
                                : 'border-rose-400 bg-rose-50/70 text-slate-900'
                                }`}
                            />
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })()}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        {drawing && <FlowchartDrawing width={sheetWidth} height={sheetHeight} />}
        {rejectModal.isOpen && (
          <div
            className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setRejectModal({ isOpen: false, stepAddress: null, reason: '' });
              }
            }}
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/40">
                <h3 className="text-sm font-bold text-slate-900">Confirm Rejection</h3>
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: false, stepAddress: null, reason: '' })}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = rejectModal.reason.trim();
                  if (!trimmed) return;
                  onRejectProcedure?.(trimmed, rejectModal.stepAddress);
                  setRejectModal({ isOpen: false, stepAddress: null, reason: '' });
                }}
                className="p-5 space-y-4"
              >
                <p className="text-xs text-slate-600">
                  Are you sure you want to reject this sheet? Rejection will immediately stop the approval workflow and forward the sheet to the Rejected page.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Rejection Reason <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={rejectModal.reason}
                    onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder="Enter reason for rejection..."
                    autoFocus
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRejectModal({ isOpen: false, stepAddress: null, reason: '' })}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                  >
                    Confirm Reject
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {removeStarConfirm.isOpen && (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setRemoveStarConfirm({ isOpen: false, address: '' });
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-amber-50/70">
                <h3 className="text-sm font-bold text-slate-900">Remove Star</h3>
                <p className="text-xs text-slate-600 mt-1">Are you sure you want to remove the star from this Plan cell?</p>
              </div>
              <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-white">
                <button
                  type="button"
                  onClick={() => setRemoveStarConfirm({ isOpen: false, address: '' })}
                  className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCellChange(removeStarConfirm.address, '');
                    setRemoveStarConfirm({ isOpen: false, address: '' });
                  }}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        )}
        {weekDatePicker.isOpen && (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' });
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Select Audit Plan Date</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{weekDatePicker.weekLabel} ({weekDatePicker.address})</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' })}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onCellChange(weekDatePicker.address, 'yellow');
                  onCellChange(`${weekDatePicker.address}__date`, weekDatePicker.date);
                  setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' });
                }}
                className="p-5 space-y-4"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Date
                  </label>
                  <input
                    type="date"
                    required
                    value={weekDatePicker.date}
                    onChange={(e) => setWeekDatePicker((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onCellChange(weekDatePicker.address, '');
                      onCellChange(`${weekDatePicker.address}__date`, '');
                      setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' });
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer"
                  >
                    Remove Star
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' })}
                      className="px-4 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
        {cpPicker.isOpen && (
          <div
            className="fixed inset-0 z-[310] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCpPicker({ isOpen: false, address: '', selectedModelId: '' });
            }}
          >
            <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Attach Control Plan (PE-Documents)</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Select a Model from Control Plan YHB Floor to view all Line sheets
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCpPicker({ isOpen: false, address: '', selectedModelId: '' })}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Model</label>
                  <select
                    value={cpPicker.selectedModelId}
                    onChange={(e) => setCpPicker((prev) => ({ ...prev, selectedModelId: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- Choose a Model --</option>
                    {peControlPlanModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.lines.length} {m.lines.length === 1 ? 'Line' : 'Lines'})
                      </option>
                    ))}
                  </select>
                  {peControlPlanModels.length === 0 && (
                    <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      No Models found under Control Plan YHB Floor in PE-Documents. Please add a Model and Line in PE-Documents first.
                    </p>
                  )}
                </div>

                {cpPicker.selectedModelId && (() => {
                  const chosenModel = peControlPlanModels.find((m) => m.id === cpPicker.selectedModelId);
                  const modelSheets = chosenModel?.sheets || [];
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span>Sheets across all Lines ({modelSheets.length})</span>
                      </div>
                      {modelSheets.length === 0 ? (
                        <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-center">
                          No lines or sheets found for this Model.
                        </p>
                      ) : (
                        <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                          {modelSheets.map((sheet) => (
                            <div
                              key={sheet.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 hover:bg-blue-50/40 transition"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-slate-800 truncate">{sheet.title}</div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  Line: <span className="font-semibold text-slate-700">{sheet.line || '—'}</span>
                                  {sheet.controlPlanNo ? ` • ${sheet.controlPlanNo}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const label = sheet.line ? `${sheet.title} (${sheet.line})` : sheet.title;
                                  onCellChange(`${cpPicker.address}__cpLink`, JSON.stringify(sheet));
                                  onCellChange(cpPicker.address, label);
                                  setCpPicker({ isOpen: false, address: '', selectedModelId: '' });
                                }}
                                className="shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs cursor-pointer transition active:scale-95"
                              >
                                Attach
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
        {cpRemoveConfirm.isOpen && (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCpRemoveConfirm({ isOpen: false, address: '' });
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Remove Attached Control Plan?</h3>
                <button
                  type="button"
                  onClick={() => setCpRemoveConfirm({ isOpen: false, address: '' })}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to remove the attached Control Plan sheet link from this row?
                </p>
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCpRemoveConfirm({ isOpen: false, address: '' })}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCellChange(`${cpRemoveConfirm.address}__cpLink`, '');
                    onCellChange(cpRemoveConfirm.address, '');
                    setCpRemoveConfirm({ isOpen: false, address: '' });
                  }}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Remove Sheet
                </button>
              </div>
            </div>
          </div>
        )}
        {cpViewerDoc && (
          <div className="fixed inset-0 z-[330] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-3 sm:p-5">
            <div className="relative flex h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-300 [&>main]:static [&>main]:h-full [&>main]:w-full">
              <ControlPlanSheet
                key={cpViewerDoc.id}
                doc={cpViewerDoc}
                readOnly={true}
                onBack={() => setCpViewerDoc(null)}
              />
            </div>
          </div>
        )}
        {durationWatch.isOpen && (
          <div className="fixed inset-0 z-[320]">
            <StdDurationWatchModal
              isOpen={durationWatch.isOpen}
              initialValue={durationWatch.initialValue}
              title="Std. Duration Watch"
              onClose={() => setDurationWatch({ isOpen: false, address: '', initialValue: '' })}
              onSave={(formattedTime) => {
                const { auditorNum } = parseAuditorHourValue(values[durationWatch.address]);
                onCellChange(durationWatch.address, formatAuditorHourValue(auditorNum, formattedTime));
              }}
            />
          </div>
        )}
        {auditorPicker.isOpen && (() => {
          const selectedNames = parseSelectedAuditors(values[auditorPicker.address]);
          const q = auditorPicker.search.trim().toLowerCase();
          const filteredEmps = employees.filter((emp) => {
            if (!q) return true;
            return [emp.name, emp.code, emp.department]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(q));
          });
          const toggleAuditorName = (empName) => {
            const exists = selectedNames.some((n) => n.toLowerCase() === empName.toLowerCase());
            const next = exists
              ? selectedNames.filter((n) => n.toLowerCase() !== empName.toLowerCase())
              : [...selectedNames, empName];
            onCellChange(auditorPicker.address, next.join(', '));
          };
          return (
            <div
              className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setAuditorPicker({ isOpen: false, address: '', search: '', showCustomInput: false, customName: '' });
                }
              }}
            >
              <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-white">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <h3 className="text-xs font-extrabold tracking-wide text-slate-800 uppercase">
                      Select Auditors Name
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuditorPicker({ isOpen: false, address: '', search: '', showCustomInput: false, customName: '' })}
                    className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3 space-y-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={auditorPicker.search}
                      onChange={(e) => setAuditorPicker((p) => ({ ...p, search: e.target.value }))}
                      placeholder="Search staff name or ID..."
                      autoFocus
                      className="w-full rounded-xl border-2 border-blue-500 bg-white pl-9 pr-8 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                    />
                    {auditorPicker.search && (
                      <button
                        type="button"
                        onClick={() => setAuditorPicker((p) => ({ ...p, search: '' }))}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="max-h-[260px] overflow-y-auto space-y-1 pr-1">
                    {filteredEmps.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        No matching employees found.
                      </div>
                    ) : (
                      filteredEmps.map((emp, idx) => {
                        const isChecked = selectedNames.some(
                          (n) => n.toLowerCase() === emp.name.toLowerCase()
                        );
                        return (
                          <label
                            key={`${emp.id || emp.code || emp.name}-${idx}`}
                            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition border ${
                              isChecked
                                ? 'bg-blue-50/80 border-blue-200'
                                : 'bg-white border-transparent hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleAuditorName(emp.name)}
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-bold text-slate-800 uppercase truncate flex-1 min-w-0">
                              {emp.name}
                            </span>
                            {emp.code && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-semibold text-slate-600 shrink-0">
                                {emp.code}
                              </span>
                            )}
                            {emp.department && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600 shrink-0 max-w-[90px] truncate">
                                {emp.department}
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>

                  {auditorPicker.showCustomInput ? (
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                      <input
                        type="text"
                        value={auditorPicker.customName}
                        onChange={(e) => setAuditorPicker((p) => ({ ...p, customName: e.target.value }))}
                        placeholder="Enter custom auditor name..."
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = auditorPicker.customName.trim();
                          if (trimmed) {
                            if (!selectedNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
                              onCellChange(auditorPicker.address, [...selectedNames, trimmed].join(', '));
                            }
                          }
                          setAuditorPicker((p) => ({ ...p, showCustomInput: false, customName: '' }));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAuditorPicker((p) => ({ ...p, showCustomInput: true }))}
                      className="w-full pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add / Enter Custom Staff Details</span>
                    </button>
                  )}
                </div>

                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {selectedNames.length} selected
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedNames.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onCellChange(auditorPicker.address, '')}
                        className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAuditorPicker({ isOpen: false, address: '', search: '', showCustomInput: false, customName: '' })}
                      className="px-3.5 py-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
        {name === 'Auditer Plan' && (
          <AuditerPlanArrows
            width={sheetWidth}
            height={sheetHeight}
            form={form}
            values={values}
          />
        )}
        {imagePositions.map((image) => {
          if (name === 'Auditer List' && image.asset === 'auditer-list-logo.jpeg') return null;
          let imgWidth = image.width;
          let imgHeight = image.height;
          let imgLeft = image.left;
          let imgTop = image.top;

          if (name === 'Procedure' && image.asset === 'procedure-logo.jpeg') {
            imgWidth = 130;
            imgHeight = 54;
          } else if (name === 'Auditer List' && image.asset === 'auditer-list-logo.jpeg') {
            // Decrease size to fit cell A2:B4 neatly without overflowing
            imgWidth = 135;
            imgHeight = 48;
            imgLeft = 50;
            imgTop = 34;
          }

          return (
            <img
              key={image.key}
              src={FORM_ASSETS[image.asset]}
              alt=""
              draggable="false"
              className="pointer-events-none absolute max-w-none object-contain"
              style={{
                left: imgLeft,
                top: imgTop,
                width: imgWidth,
                height: imgHeight,
              }}
            />
          );
        })}
        {name === 'Procedure' && drawDraft && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-blue-600 bg-blue-100/20"
            style={{
              left: drawDraft.x,
              top: drawDraft.y,
              width: drawDraft.width,
              height: drawDraft.height,
              zIndex: 60,
            }}
          />
        )}
        {name === 'Procedure' && procOverlays.map((ov) => {
          const isSelected = selectedOverlayId === ov.id;
          const isTextCapable = ['textbox', 'square', 'rectangle', 'rounded', 'circle', 'diamond'].includes(ov.type);
          const renderShapeSvg = () => {
            if (ov.type === 'diamond') {
              return (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                  <polygon points="50,2 98,50 50,98 2,50" fill="#ffffff" stroke="#1e293b" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                </svg>
              );
            }
            if (ov.type === 'arrow-right') {
              return (
                <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
                  <line x1="2" y1="12" x2="90" y2="12" stroke="#1e293b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                  <polygon points="88,5 99,12 88,19" fill="#1e293b" />
                </svg>
              );
            }
            if (ov.type === 'arrow-down') {
              return (
                <svg viewBox="0 0 24 100" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
                  <line x1="12" y1="2" x2="12" y2="90" stroke="#1e293b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                  <polygon points="5,88 12,99 19,88" fill="#1e293b" />
                </svg>
              );
            }
            if (ov.type === 'line') {
              return (
                <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
                  <line x1="0" y1="5" x2="100" y2="5" stroke="#1e293b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                </svg>
              );
            }
            return null;
          };

          return (
            <div
              key={ov.id}
              onMouseDown={(e) => {
                e.stopPropagation();
                setSelectedOverlayId(ov.id);
              }}
              style={{
                position: 'absolute',
                left: ov.x,
                top: ov.y,
                width: ov.width,
                height: ov.height,
                zIndex: isSelected ? 55 : 40,
                backgroundColor:
                  ov.type === 'textbox' || ov.type === 'square' || ov.type === 'rectangle' || ov.type === 'rounded' || ov.type === 'circle'
                    ? 'rgba(255,255,255,0.92)'
                    : 'transparent',
                border:
                  ov.type === 'square' || ov.type === 'rectangle'
                    ? '1.5px solid #1e293b'
                    : ov.type === 'rounded'
                      ? '1.5px solid #1e293b'
                      : ov.type === 'circle'
                        ? '1.5px solid #1e293b'
                        : ov.type === 'textbox'
                          ? '1.5px dashed #2563eb'
                          : undefined,
                borderRadius:
                  ov.type === 'rounded' ? '10px' : ov.type === 'circle' ? '9999px' : ov.type === 'textbox' ? '4px' : undefined,
                boxShadow: isSelected ? '0 0 0 2px #3b82f6' : undefined,
              }}
            >
              {/* Drag / Pick Handle */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setSelectedOverlayId(ov.id);
                  const pt = getSurfacePoint(e.clientX, e.clientY);
                  dragStateRef.current = {
                    id: ov.id,
                    mode: 'move',
                    startX: pt.x,
                    startY: pt.y,
                    origX: ov.x,
                    origY: ov.y,
                    origW: ov.width,
                    origH: ov.height,
                  };
                }}
                title="Drag to move"
                className="absolute -top-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold cursor-move select-none shadow-xs"
                style={{ opacity: isSelected ? 1 : 0.7 }}
              >
                ⋮⋮
              </div>

              {isSelected && (
                <>
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setProcOverlays((prev) => prev.filter((item) => item.id !== ov.id));
                      setSelectedOverlayId(null);
                    }}
                    title="Delete"
                    className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center shadow cursor-pointer hover:bg-rose-700"
                  >
                    ×
                  </button>
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      const pt = getSurfacePoint(e.clientX, e.clientY);
                      dragStateRef.current = {
                        id: ov.id,
                        mode: 'resize',
                        startX: pt.x,
                        startY: pt.y,
                        origX: ov.x,
                        origY: ov.y,
                        origW: ov.width,
                        origH: ov.height,
                      };
                    }}
                    title="Drag to resize"
                    className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-blue-600 border border-white cursor-nwse-resize shadow"
                  />
                </>
              )}

              {renderShapeSvg()}

              {isTextCapable && (
                <div
                  contentEditable={!readOnly}
                  suppressContentEditableWarning
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setSelectedOverlayId(ov.id);
                  }}
                  onInput={(e) => {
                    const nextHtml = e.currentTarget.innerHTML;
                    setProcOverlays((prev) =>
                      prev.map((item) => (item.id === ov.id ? { ...item, html: nextHtml } : item))
                    );
                  }}
                  dangerouslySetInnerHTML={{ __html: ov.html || '' }}
                  className="relative z-10 w-full h-full p-1.5 text-[12px] text-slate-900 outline-none overflow-hidden break-words"
                  style={{
                    fontFamily: 'Calibri, sans-serif',
                    textAlign: ov.type === 'textbox' ? 'left' : 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: ov.type === 'textbox' ? 'flex-start' : 'center',
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FOLDERS = [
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

const DEFAULT_DOCUMENTS = [];

function readDocValues(doc) {
  if (!doc) return {};
  try {
    const docKey = `process_audit_doc_v3_${doc.id}`;
    const saved = localStorage.getItem(docKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.error(e);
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

function CreatePlanModal({ isOpen, onClose, folderId, defaultUnit, onConfirm }) {
  const selectedFolder = FOLDERS.find((f) => f.id === folderId) || FOLDERS[2];
  const selectedFormKey = selectedFolder.formKey;
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState('');
  const [title, setTitle] = useState('');
  const unit = defaultUnit || 'Bawal';
  const [code, setCode] = useState('');
  const [revDate, setRevDate] = useState('');
  useEffect(() => {
    if (isOpen) { setYear(''); setTitle(''); setCode(''); setRevDate(''); }
  }, [isOpen, selectedFormKey]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const folder = FOLDERS.find((f) => f.formKey === selectedFormKey) || FOLDERS[2];
    onConfirm({
      folderId: folder.id,
      formKey: selectedFormKey,
      title: title.trim() || `${selectedFormKey} - ${year}`,
      year: Number(year),
      unit,
      code: code.trim(),
      revDate: revDate.trim(),
      description: `Created for Year ${year} • ${unit}`,
    });
  };

  const quickYears = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Create New Audit Plan / Document</h3>
              <p className="text-xs text-slate-500">Configure annual plans by year or create new document records</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Plan Year
              </label>
              <div className="flex items-center gap-1">
                {quickYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYear(y)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${year === y
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="number"
                min="2020"
                max="2035"
                value={year}
                onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Document Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Reference Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />

          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Revision / Effective Date
            </label>
            <input
              type="text"
              value={revDate}
              onChange={(e) => setRevDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Create & Open Form</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const UNITS = ['Bawal', 'Gujrat'];

export default function ProcessAudit({ showToast, onFormOpenChange }) {
  const [documents, setDocuments] = useState(() => {
    try {
      const saved = localStorage.getItem('process_audit_documents');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((d) => !d.isDefault && !String(d.id || '').startsWith('doc_'));
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [selectedUnit, setSelectedUnit] = useState(() => {
    try {
      // sessionStorage persists within the tab session (survives page navigation)
      // but clears on a real browser reload – exactly the desired behavior.
      return sessionStorage.getItem('process_audit_selected_unit') || 'Bawal';
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState('procedure');
  const [procedureMainSection, setProcedureMainSection] = useState('audit'); // 'audit' | 'revision'
  const [procedureSubView, setProcedureSubView] = useState('live'); // 'live' | 'old'
  const [revisionStatusTab, setRevisionStatusTab] = useState('approved'); // 'approved' | 'pending' | 'rejected'
  const [procedureLiveMenuOpen, setProcedureLiveMenuOpen] = useState(false);
  const [procedureRevisions, setProcedureRevisions] = useState(() => {
    try { return JSON.parse(localStorage.getItem(PROC_REVISIONS_KEY)) || []; }
    catch { return []; }
  });
  const [oldProcedures, setOldProcedures] = useState(() => {
    try { return JSON.parse(localStorage.getItem(PROC_OLD_KEY)) || []; }
    catch { return []; }
  });
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [procRejectTargetRev, setProcRejectTargetRev] = useState(null);
  const [isProcEditOpen, setIsProcEditOpen] = useState(false);
  const [hodOptions, setHodOptions] = useState([]);
  const [procDynamicRevisionsByUnit, setProcDynamicRevisionsByUnit] = useState(() => {
    try { return JSON.parse(localStorage.getItem('process_audit_proc_dyn_revs_v1')) || {}; }
    catch { return {}; }
  });
  const [procPendingRevision, setProcPendingRevision] = useState(null);
  const [sendMailModalState, setSendMailModalState] = useState({ isOpen: false, sheetMeta: null, title: '' });
  const [yearlyMonthlyPopup, setYearlyMonthlyPopup] = useState({
    isOpen: false,
    monthIdx: 0,
    year: new Date().getFullYear(),
    unit: 'Bawal',
    docId: '',
    periodLabel: '',
    title: '',
    values: {},
  });

  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const openMonthlyPopupFromYearlyStar = (monthIdx) => {
    const unit = activeDoc?.unit || selectedUnit || 'Bawal';
    const yearMatch = String(docValues?.['G2'] || activeDoc?.title || '').match(/\b(20\d{2})\b/);
    const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
    const docId = `doc_auditer_plan_monthly_${unit}_${year}_${monthIdx}`;
    const periodLabel = `${MONTH_SHORT[monthIdx] || 'Mon'}-${String(year).slice(-2)}`;
    const title = `PROCESS AUDIT PLAN - ${MONTH_NAMES[monthIdx] || ''} ${year}`;
    let savedValues = {};
    try {
      savedValues = JSON.parse(localStorage.getItem(`process_audit_doc_v3_${docId}`) || '{}');
    } catch {
      savedValues = {};
    }
    setYearlyMonthlyPopup({
      isOpen: true,
      monthIdx,
      year,
      unit,
      docId,
      periodLabel,
      title,
      values: savedValues,
    });
  };

  const handleMonthlyPopupCellChange = (address, value) => {
    setYearlyMonthlyPopup((prev) => {
      const nextValues = { ...prev.values, [address]: value };
      try {
        localStorage.setItem(`process_audit_doc_v3_${prev.docId}`, JSON.stringify(nextValues));
      } catch {}
      return { ...prev, values: nextValues };
    });
  };
  const procBaselineValuesRef = useRef(null);
  const [auditorMainSection, setAuditorMainSection] = useState('audit'); // 'audit' | 'revision'
  const [auditorSubView, setAuditorSubView] = useState('live'); // 'live' | 'old'
  const [auditorRevisionStatusTab, setAuditorRevisionStatusTab] = useState('approved'); // 'approved' | 'pending' | 'rejected'
  const [auditorLiveMenuOpen, setAuditorLiveMenuOpen] = useState(false);
  const [auditorRevisions, setAuditorRevisions] = useState(() => {
    try { return JSON.parse(localStorage.getItem(AUDITOR_REVISIONS_KEY)) || []; }
    catch { return []; }
  });
  const [oldAuditorLists, setOldAuditorLists] = useState(() => {
    try { return JSON.parse(localStorage.getItem(AUDITOR_OLD_KEY)) || []; }
    catch { return []; }
  });
  const [isAuditorEditOpen, setIsAuditorEditOpen] = useState(false);
  const [auditorDynamicRevisionsByUnit, setAuditorDynamicRevisionsByUnit] = useState(() => {
    try { return JSON.parse(localStorage.getItem(AUDITOR_DYN_REVS_KEY)) || {}; }
    catch { return {}; }
  });
  const [auditorPendingRevision, setAuditorPendingRevision] = useState(null);
  const auditorBaselineValuesRef = useRef(null);
  const auditorBaselineExtraRowsRef = useRef(null);
  const currentAuditUser = getCurrentAuditUser();
  const [userLoginDepartment, setUserLoginDepartment] = useState(currentAuditUser.department || '');
  const [allEmployees, setAllEmployees] = useState([]);

  useEffect(() => {
    let mounted = true;
    employeeApi.getAll().then((employees) => {
      if (!mounted || !Array.isArray(employees)) return;
      const normalizedEmps = employees
        .map((emp, idx) => {
          const empName = String(emp?.name || emp?.fullName || emp?.username || '').trim();
          if (!empName) return null;
          const empCode = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
          const rawDept = emp?.department || emp?.dept || emp?.departmentName || emp?.section || '';
          const empDept =
            typeof rawDept === 'object' && rawDept !== null
              ? String(rawDept.name || rawDept.title || '').trim()
              : String(rawDept || '').trim();
          return {
            id: emp?.id || emp?._id || `${empName}-${idx}`,
            name: empName,
            code: empCode,
            department: empDept,
          };
        })
        .filter(Boolean);
      setAllEmployees(normalizedEmps);
      if (!currentAuditUser.department) {
        const matched = employees.find((emp) => {
          const eId = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
          const eName = String(emp?.name || emp?.fullName || emp?.username || '').trim().toLowerCase();
          return (
            (currentAuditUser.employeeId && eId && eId === currentAuditUser.employeeId) ||
            (currentAuditUser.name && eName && eName === currentAuditUser.name.toLowerCase())
          );
        });
        if (matched) {
          const rawDept = matched?.department || matched?.dept || matched?.departmentName || matched?.section || '';
          const resolvedDept =
            typeof rawDept === 'object' && rawDept !== null
              ? String(rawDept.name || rawDept.title || '').trim()
              : String(rawDept || '').trim();
          if (resolvedDept) setUserLoginDepartment(resolvedDept);
        }
      }
      const mapped = [];
      const seen = new Set();
      employees.forEach((emp, idx) => {
        const name = String(emp?.name || emp?.fullName || emp?.username || '').trim();
        if (!name) return;
        const empId = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
        const roleStr = String(emp?.role || emp?.designation || emp?.position || '').trim();
        const isHod = /\bhod\b|head\s*of\s*dept|head\s*of\s*department/i.test(roleStr);
        const label = empId ? `${name} (${empId})` : name;
        if (seen.has(label)) return;
        seen.add(label);
        mapped.push({
          key: emp?.id || emp?._id || `${label}-${idx}`,
          label,
          displayLabel: isHod ? `${label} — HOD` : label,
          isHod,
        });
      });
      mapped.sort((a, b) => Number(b.isHod) - Number(a.isHod) || a.label.localeCompare(b.label));
      setHodOptions(mapped);
    }).catch(() => { });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('process_audit_proc_dyn_revs_v1', JSON.stringify(procDynamicRevisionsByUnit)); } catch { }
  }, [procDynamicRevisionsByUnit]);

  useEffect(() => {
    try { localStorage.setItem(PROC_REVISIONS_KEY, JSON.stringify(procedureRevisions)); } catch { }
  }, [procedureRevisions]);

  useEffect(() => {
    try { localStorage.setItem(PROC_OLD_KEY, JSON.stringify(oldProcedures)); } catch { }
  }, [oldProcedures]);

  useEffect(() => {
    try { localStorage.setItem(AUDITOR_DYN_REVS_KEY, JSON.stringify(auditorDynamicRevisionsByUnit)); } catch { }
  }, [auditorDynamicRevisionsByUnit]);

  useEffect(() => {
    try { localStorage.setItem(AUDITOR_REVISIONS_KEY, JSON.stringify(auditorRevisions)); } catch { }
  }, [auditorRevisions]);

  useEffect(() => {
    try { localStorage.setItem(AUDITOR_OLD_KEY, JSON.stringify(oldAuditorLists)); } catch { }
  }, [oldAuditorLists]);
  const [auditorPlanView, setAuditorPlanView] = useState('monthly');
  const [auditorPlanSection, setAuditorPlanSection] = useState('live');
  const [auditorPlanRevisionStatusTab, setAuditorPlanRevisionStatusTab] = useState('approved');
  const [checkSheetMainPage, setCheckSheetMainPage] = useState('summary'); // 'summary' | 'all-sheets'
  const [allSheetsSubPage, setAllSheetsSubPage] = useState('process-wise'); // 'process-wise' | 'revision'
  const [checkSheetRevisionStatusTab, setCheckSheetRevisionStatusTab] = useState('approved'); // 'approved' | 'pending' | 'rejected'
  const [checkSheetRevisions] = useState(() => {
    try { return JSON.parse(localStorage.getItem('process_audit_checksheet_revisions_v1') || '[]'); }
    catch { return []; }
  });
  const [customAuditSummarySheets, setCustomAuditSummarySheets] = useState(() => {
    try { return JSON.parse(localStorage.getItem('process_audit_summary_custom_sheets_v1') || '[]'); }
    catch { return []; }
  });
  const [isCreateSummaryModalOpen, setIsCreateSummaryModalOpen] = useState(false);
  const [isProcessWiseDropdownOpen, setIsProcessWiseDropdownOpen] = useState(false);
  const [processWiseDropdownSearch, setProcessWiseDropdownSearch] = useState('');
  const [newSummaryForm, setNewSummaryForm] = useState({
    selectedTemplateId: '',
    title: '',
    code: '',
    department: currentAuditUser.department || '',
    revNo: 'Rev.No 01',
  });

  const handleCreateAuditSummarySheet = (e) => {
    e.preventDefault();
    const selectedTemplate = auditSummaryChecksheets.find(
      (s) => s.id === newSummaryForm.selectedTemplateId
    );
    if (!selectedTemplate) {
      showToast?.('Please select a Process Wise Sheet first');
      return;
    }
    const title = String(newSummaryForm.title || selectedTemplate.title || '').trim();
    if (!title) return;
    const clonedCheckpoints = Array.isArray(selectedTemplate.checkpoints) && selectedTemplate.checkpoints.length > 0
      ? JSON.parse(JSON.stringify(selectedTemplate.checkpoints))
      : [];
    const newSheet = {
      id: `audit_summary_custom_${Date.now()}`,
      title,
      processName: title,
      code: String(newSummaryForm.code || selectedTemplate.code || '').trim() || `CHK-${Date.now().toString().slice(-4)}`,
      department: String(newSummaryForm.department || userLoginDepartment || selectedTemplate.department || '').trim(),
      revNo: String(newSummaryForm.revNo || selectedTemplate.revNo || '').trim() || 'Rev.No 01',
      checkpoints: clonedCheckpoints,
      sourceTemplateId: selectedTemplate.id,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
    setCustomAuditSummarySheets((prev) => {
      const next = [newSheet, ...prev];
      try { localStorage.setItem('process_audit_summary_custom_sheets_v1', JSON.stringify(next)); } catch {}
      return next;
    });
    setNewSummaryForm({
      selectedTemplateId: '',
      title: '',
      code: '',
      department: userLoginDepartment || '',
      revNo: 'Rev.No 01',
    });
    setIsCreateSummaryModalOpen(false);
    setActiveDoc({
      ...newSheet,
      folderId: 'check-sheet',
      formKey: 'Process Audit Check Sheet',
      unit: selectedUnit || 'Bawal',
    });
    showToast?.(`✓ Created check sheet "${title}"`);
  };
  const [isAuditorPlanFormOpen, setIsAuditorPlanFormOpen] = useState(false);
  const [isNCListFormOpen, setIsNCListFormOpen] = useState(false);
  const [activeDoc, setActiveDoc] = useState(null);
  const [procShapesMenuOpen, setProcShapesMenuOpen] = useState(false);
  const [procDrawTool, setProcDrawTool] = useState(null);
  const [procInsertShape, setProcInsertShape] = useState(null);
  const [procTextColor, setProcTextColor] = useState('#DC2626');
  const [procTextSize, setProcTextSize] = useState('12');
  const [docValues, setDocValues] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createFolderId, setCreateFolderId] = useState('auditer-plan');
  const [pfmeaDocs, setPfmeaDocs] = useState(() => {
    const peDocs = loadPeDocumentSheets('pfmea');
    try {
      const saved = localStorage.getItem('pfmea_custom_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return mergeDocsWithPe(parsed, peDocs);
      }
    } catch (e) { }
    return mergeDocsWithPe(DEFAULT_PFMEA_DOCUMENTS, peDocs);
  });
  const [activePfmeaDoc, setActivePfmeaDoc] = useState(null);
  const [isCreatePfmeaModalOpen, setIsCreatePfmeaModalOpen] = useState(false);
  const [controlPlanDocs, setControlPlanDocs] = useState(() => {
    const peDocs = loadPeDocumentSheets('control-plan');
    try {
      const saved = localStorage.getItem('control_plan_custom_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeDocsWithPe(parsed.map(({ rows, ...meta }) => meta), peDocs);
        }
      }
    } catch (e) { }
    return mergeDocsWithPe(DEFAULT_CONTROL_PLAN_DOCUMENTS, peDocs);
  });
  const [activeControlPlanDoc, setActiveControlPlanDoc] = useState(null);
  const [isCreateControlPlanModalOpen, setIsCreateControlPlanModalOpen] = useState(false);
  const [processFlowChartDocs, setProcessFlowChartDocs] = useState(() => {
    const peDocs = loadPeDocumentSheets('pfc');
    try {
      const saved = localStorage.getItem('process_flow_chart_custom_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeDocsWithPe(parsed.map(({ rows, ...meta }) => meta), peDocs);
        }
      }
    } catch (e) { }
    return mergeDocsWithPe(DEFAULT_PFC_DOCUMENTS, peDocs);
  });
  const [activeProcessFlowChartDoc, setActiveProcessFlowChartDoc] = useState(null);
  const [isCreateProcessFlowChartModalOpen, setIsCreateProcessFlowChartModalOpen] = useState(false);

  useEffect(() => {
    const syncFromPeDocuments = () => {
      const pePfmea = loadPeDocumentSheets('pfmea');
      const peCp = loadPeDocumentSheets('control-plan');
      const pePfc = loadPeDocumentSheets('pfc');
      if (pePfmea.length > 0) {
        setPfmeaDocs((prev) => mergeDocsWithPe(prev, pePfmea));
      }
      if (peCp.length > 0) {
        setControlPlanDocs((prev) => mergeDocsWithPe(prev, peCp));
      }
      if (pePfc.length > 0) {
        setProcessFlowChartDocs((prev) => mergeDocsWithPe(prev, pePfc));
      }
    };
    syncFromPeDocuments();
    window.addEventListener('focus', syncFromPeDocuments);
    window.addEventListener('storage', syncFromPeDocuments);
    return () => {
      window.removeEventListener('focus', syncFromPeDocuments);
      window.removeEventListener('storage', syncFromPeDocuments);
    };
  }, [activeTab]);

  useEffect(() => {
    try {
      const cleanDocs = processFlowChartDocs.map(({ rows, ...meta }) => meta);
      localStorage.setItem('process_flow_chart_custom_sheets', JSON.stringify(cleanDocs));
    } catch (e) { }
  }, [processFlowChartDocs]);

  useEffect(() => {
    try {
      const cleanDocs = controlPlanDocs.map(({ rows, ...meta }) => meta);
      localStorage.setItem('control_plan_custom_sheets', JSON.stringify(cleanDocs));
    } catch (e) { }
  }, [controlPlanDocs]);

  useEffect(() => {
    try {
      localStorage.setItem('pfmea_custom_sheets', JSON.stringify(pfmeaDocs));
    } catch (e) { }
  }, [pfmeaDocs]);

  const handleSelectUnit = (unit) => {
    setSelectedUnit(unit);
    try {
      if (unit) sessionStorage.setItem('process_audit_selected_unit', unit);
      else sessionStorage.removeItem('process_audit_selected_unit');
    } catch { /* ignore */ }
    if (unit) {
      showToast?.(`Selected Unit: ${unit}`);
    }
  };

  // Persist documents list
  useEffect(() => {
    try {
      localStorage.setItem('process_audit_documents', JSON.stringify(documents));
    } catch (e) { }
  }, [documents]);

  // Sync full-screen status to parent (hides sidebar & navbar!)
  useEffect(() => {
    onFormOpenChange?.(Boolean(activeDoc) || isNCListFormOpen || isAuditorPlanFormOpen || Boolean(activePfmeaDoc) || Boolean(activeControlPlanDoc) || Boolean(activeProcessFlowChartDoc));
    return () => {
      onFormOpenChange?.(false);
    };
  }, [activeDoc, isNCListFormOpen, isAuditorPlanFormOpen, activePfmeaDoc, activeControlPlanDoc, activeProcessFlowChartDoc, onFormOpenChange]);

  // Load values when activeDoc or inline Procedure Live sheet changes
  useEffect(() => {
    setIsProcEditOpen(false);
    setProcPendingRevision(null);
    setIsAuditorEditOpen(false);
    setAuditorPendingRevision(null);
    if (activeDoc) {
      const loaded = readDocValues(activeDoc);
      if (activeDoc.formKey === 'Procedure' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
        const rawName = String(currentAuditUser.name || '').trim();
        const empId = String(currentAuditUser.employeeId || '').trim();
        const loginLabel = empId && !rawName.toLowerCase().includes(empId.toLowerCase())
          ? `${rawName} (${empId})`
          : rawName;
        const withPreparedBy = loginLabel ? { ...loaded, A9: loginLabel } : loaded;
        procBaselineValuesRef.current = { ...withPreparedBy };
        auditorBaselineValuesRef.current = null;
        auditorBaselineExtraRowsRef.current = null;
        setDocValues(withPreparedBy);
      } else if (activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
        const rawName = String(currentAuditUser.name || '').trim();
        const empId = String(currentAuditUser.employeeId || '').trim();
        const loginLabel = empId && !rawName.toLowerCase().includes(empId.toLowerCase())
          ? `${rawName} (${empId})`
          : rawName;
        const preparedText = loginLabel ? `Prepared By: ${loginLabel}` : loaded.A50;
        const withPreparedBy = preparedText && !String(loaded.A50 || '').includes(loginLabel)
          ? { ...loaded, A50: preparedText }
          : loaded;
        auditorBaselineValuesRef.current = { ...withPreparedBy };
        try {
          auditorBaselineExtraRowsRef.current = JSON.parse(localStorage.getItem(`process_audit_extra_auditors_${activeDoc.id}`)) || { active: [], left: [] };
        } catch {
          auditorBaselineExtraRowsRef.current = { active: [], left: [] };
        }
        procBaselineValuesRef.current = null;
        setDocValues(withPreparedBy);
      } else if (activeDoc.formKey === 'Auditer Plan' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
        const rawName = String(currentAuditUser.name || '').trim();
        const empId = String(currentAuditUser.employeeId || '').trim();
        const loginLabel = empId && !rawName.toLowerCase().includes(empId.toLowerCase())
          ? `${rawName} (${empId})`
          : rawName;
        const prepAddr = activeDoc.planLayout === 'weekly' ? 'A58' : 'A57';
        const withPreparedBy = loginLabel ? { ...loaded, [prepAddr]: `Prepared By: ${loginLabel}` } : loaded;
        procBaselineValuesRef.current = null;
        auditorBaselineValuesRef.current = null;
        auditorBaselineExtraRowsRef.current = null;
        setDocValues(withPreparedBy);
      } else {
        procBaselineValuesRef.current = null;
        auditorBaselineValuesRef.current = null;
        auditorBaselineExtraRowsRef.current = null;
        setDocValues(loaded);
      }
    } else if (activeTab === 'procedure' && selectedUnit && selectedUnit !== 'Unit') {
      const loaded = readDocValues(getSingleProcedureDoc());
      procBaselineValuesRef.current = { ...loaded };
      auditorBaselineValuesRef.current = null;
      auditorBaselineExtraRowsRef.current = null;
      setDocValues(loaded);
    } else {
      procBaselineValuesRef.current = null;
      auditorBaselineValuesRef.current = null;
      auditorBaselineExtraRowsRef.current = null;
      setDocValues({});
    }
  }, [activeDoc?.id, activeTab, selectedUnit]);

  const getNextRevMeta = (existingDyn, baseRev = 10) => {
    const maxDyn = (existingDyn || []).reduce((mx, r) => Math.max(mx, parseInt(r.revNo, 10) || 0), baseRev);
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return {
      revNo: String(maxDyn + 1),
      revDate: `${dd}.${mm}.${yyyy}`,
      affectedSection: '',
      changeDetails: '',
    };
  };

  const getNextProcedureRevMeta = (unit) =>
    getNextRevMeta(procDynamicRevisionsByUnit[unit || 'Bawal'], 10);

  const getNextAuditorRevMeta = (unit) =>
    getNextRevMeta(auditorDynamicRevisionsByUnit[unit || 'Bawal'], 7);

  const handleCellChange = (address, value) => {
    const targetDoc = activeDoc || (activeTab === 'procedure' ? getSingleProcedureDoc() : null);
    if (!targetDoc) return;
    if (
      targetDoc.formKey === 'Procedure' &&
      !targetDoc.isRevisionSnapshot &&
      !targetDoc.isOldProcedure &&
      procBaselineValuesRef.current &&
      String(procBaselineValuesRef.current[address] ?? '') !== String(value ?? '')
    ) {
      setProcPendingRevision((prev) => prev || getNextProcedureRevMeta(targetDoc.unit || selectedUnit || 'Bawal'));
    }
    if (
      targetDoc.formKey === 'Auditer List' &&
      !targetDoc.isRevisionSnapshot &&
      !targetDoc.isOldProcedure &&
      auditorBaselineValuesRef.current &&
      String(auditorBaselineValuesRef.current[address] ?? '') !== String(value ?? '')
    ) {
      setAuditorPendingRevision((prev) => prev || getNextAuditorRevMeta(targetDoc.unit || selectedUnit || 'Bawal'));
    }
    setDocValues((current) => {
      const next = { ...current, [address]: value };
      // Procedure sheet has no auto-save: edits stay in memory until Submit & Mail -> Approved
      if (targetDoc.formKey !== 'Procedure') {
        try {
          localStorage.setItem(`process_audit_doc_v3_${targetDoc.id}`, JSON.stringify(next));
          if (targetDoc.isDefault) {
            localStorage.setItem(`process_audit_${targetDoc.formKey}`, JSON.stringify(next));
          }
        } catch (e) { }
      }
      return next;
    });
  };

  const handleOpenCreateModal = (folderId = null) => {
    const targetFolderId = folderId || activeTab || 'auditer-plan';
    setCreateFolderId(targetFolderId);
    setIsCreateModalOpen(true);
  };


  const getSingleProcedureDoc = () => ({
    id: `proc_live_${selectedUnit || 'Bawal'}`,
    folderId: 'procedure',
    formKey: 'Procedure',
    title: 'Standard Operating Procedure (PRC-WH-QA-009)',
    code: 'PRC-WH-QA-009',
    revDate: docValues['J3'] || 'Current',
    unit: selectedUnit || 'Bawal',
    isDefault: true,
    description: 'Standard Operating Procedure (PRC-WH-QA-009), audit workflow flowchart, instructions, guidelines',
  });

  const handleOpenSingleProcedure = () => {
    const procDoc = getSingleProcedureDoc();
    setActiveDoc(procDoc);
  };

  const canSubmitProcedure = Boolean(
    procPendingRevision &&
    String(procPendingRevision.revNo || '').trim() &&
    String(procPendingRevision.revDate || '').trim() &&
    String(procPendingRevision.affectedSection || '').trim() &&
    String(procPendingRevision.changeDetails || '').trim()
  );

  const handleDirectSubmitAndMail = () => {
    const doc = activeDoc || getSingleProcedureDoc();
    const unit = doc.unit || selectedUnit || 'Bawal';

    if (!canSubmitProcedure) {
      showToast?.('⚠️ Please edit the sheet and fill mandatory Revision Records fields (Affected Sr. No. / page and Change Details) before submitting.');
      return;
    }

    const assignedApprover = String(docValues['G9'] || '').trim() || 'Assigned HOD Approver';
    const currentDynRevs = procDynamicRevisionsByUnit[unit] || [];
    const revEntry = {
      id: `rev_${Date.now()}`,
      unit,
      docId: doc.id,
      title: doc.title,
      code: doc.code || 'PRC-WH-QA-009',
      submittedBy: String(docValues['A9'] || '').trim() || currentAuditUser.name,
      submittedAt: new Date().toLocaleString('en-GB'),
      assignedApprover,
      checkedBy: String(docValues['D9'] || '').trim(),
      verifiedBy: String(docValues['E9'] || '').trim(),
      status: 'Pending',
      approvedByName: '',
      rejectionReason: '',
      pendingRevisionRecord: procPendingRevision ? { ...procPendingRevision } : null,
      dynamicRevisionsSnapshot: currentDynRevs,
      valuesSnapshot: { ...docValues },
    };
    setProcedureRevisions((prev) => [revEntry, ...prev]);
    setProcPendingRevision(null);
    setIsProcEditOpen(false);
    // Restore Live sheet view to baseline until approver approves
    if (procBaselineValuesRef.current) {
      setDocValues({ ...procBaselineValuesRef.current });
    }
    showToast?.(`✓ Procedure submitted & forwarded to ${assignedApprover} (Pending)`);
    setSendMailModalState({
      isOpen: true,
      title: doc.title || 'Procedure Audit Sheet',
      sheetMeta: {
        id: revEntry.id,
        title: doc.title,
        code: revEntry.code,
        unit,
        formKey: 'Procedure',
        submittedBy: revEntry.submittedBy,
        status: 'Pending',
      },
    });
  };

  const getLoggedInActorLabel = () => {
    const rawName = String(currentAuditUser.name || 'Approver').trim();
    const empId = String(currentAuditUser.employeeId || '').trim();
    return empId && !rawName.toLowerCase().includes(empId.toLowerCase())
      ? `${rawName} (${empId})`
      : rawName;
  };

  const isStampedVal = (val) => {
    const s = String(val ?? '');
    return s.startsWith('Approved | ') || s.startsWith('Rejected | ');
  };

  const handleApproveProcedure = (targetRev = null, stepAddress = 'G9') => {
    if (!currentAuditUser.isAdmin) return;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const approverName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['D9', 'E9', 'G9'].includes(stepAddress) ? stepAddress : 'G9';
    const currentVals = targetRev?.valuesSnapshot || docValues;
    if (isStampedVal(currentVals?.[addr])) return;
    if (addr === 'E9' && !String(currentVals?.D9 || '').startsWith('Approved | ')) return;
    if (addr === 'G9' && (!String(currentVals?.D9 || '').startsWith('Approved | ') || !String(currentVals?.E9 || '').startsWith('Approved | '))) return;
    const stampValue = `Approved | ${approverName} | ${actionDateTime}`;

    // Step 1 (D9 Checked By) or Step 2 (E9 Verified By): stamp cell, keep Pending
    if (addr !== 'G9') {
      const nextSnapValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };
      setDocValues(nextSnapValues);
      if (targetRev?.id) {
        try { localStorage.setItem(`process_audit_doc_v3_${targetRev.id}`, JSON.stringify(nextSnapValues)); } catch {}
      }
      setProcedureRevisions((prev) =>
        prev.map((r) =>
          r.id === targetRev?.id
            ? {
                ...r,
                valuesSnapshot: nextSnapValues,
                ...(addr === 'D9' ? { checkedByApprovedBy: approverName, checkedByApprovedAt: actionDateTime } : {}),
                ...(addr === 'E9' ? { verifiedByApprovedBy: approverName, verifiedByApprovedAt: actionDateTime } : {}),
              }
            : r
        )
      );
      setActiveDoc((prev) =>
        prev
          ? {
              ...prev,
              revisionRecord: prev.revisionRecord
                ? { ...prev.revisionRecord, valuesSnapshot: nextSnapValues }
                : prev.revisionRecord,
            }
          : prev
      );
      showToast?.(
        addr === 'D9'
          ? `✓ Checked By Approved by ${approverName} — awaiting Verified By`
          : `✓ Verified By Approved by ${approverName} — awaiting Approved By`
      );
      return;
    }

    // Step 3 (G9 Approved By): all 3 steps verified -> finalize Approved
    const liveDoc = getSingleProcedureDoc();
    const currentLiveValues = readDocValues(liveDoc);

    // 1. Archive previous Live procedure into Old Procedures
    const archivedEntry = {
      id: `old_${Date.now()}`,
      unit,
      title: liveDoc.title || 'Standard Operating Procedure (PRC-WH-QA-009)',
      code: liveDoc.code || 'PRC-WH-QA-009',
      approvedBy: approverName,
      archivedAt: actionDateTime,
      dynamicRevisionsSnapshot: procDynamicRevisionsByUnit[unit] || [],
      valuesSnapshot: { ...currentLiveValues },
    };
    setOldProcedures((prev) => [archivedEntry, ...prev]);

    // 2. Update Live (Default) sheet with the newly approved changes & Revision Record (WITHOUT approval stamps)
    const approvedBaseValues = { ...(targetRev?.valuesSnapshot || docValues) };
    if (String(approvedBaseValues.D9 || '').startsWith('Approved | ') || String(approvedBaseValues.D9 || '').startsWith('Rejected | ')) {
      approvedBaseValues.D9 = targetRev?.checkedBy || '';
    }
    if (String(approvedBaseValues.E9 || '').startsWith('Approved | ') || String(approvedBaseValues.E9 || '').startsWith('Rejected | ')) {
      approvedBaseValues.E9 = targetRev?.verifiedBy || '';
    }
    if (String(approvedBaseValues.G9 || '').startsWith('Approved | ') || String(approvedBaseValues.G9 || '').startsWith('Rejected | ')) {
      approvedBaseValues.G9 = targetRev?.assignedApprover || '';
    }
    const nextDynRevs = [
      ...(targetRev?.dynamicRevisionsSnapshot || procDynamicRevisionsByUnit[unit] || []),
      ...(targetRev?.pendingRevisionRecord ? [targetRev.pendingRevisionRecord] : []),
    ];
    if (targetRev?.pendingRevisionRecord?.revNo) {
      approvedBaseValues.J2 = `REVISION NO.: ${targetRev.pendingRevisionRecord.revNo}`;
    }
    if (targetRev?.pendingRevisionRecord?.revDate) {
      approvedBaseValues.J3 = `REVISION DATE: ${targetRev.pendingRevisionRecord.revDate}`;
    }
    setProcDynamicRevisionsByUnit((prev) => ({ ...prev, [unit]: nextDynRevs }));
    try {
      localStorage.setItem(`process_audit_doc_v3_${liveDoc.id}`, JSON.stringify(approvedBaseValues));
      localStorage.setItem(`process_audit_${liveDoc.formKey}`, JSON.stringify(approvedBaseValues));
    } catch { }
    procBaselineValuesRef.current = { ...approvedBaseValues };
    setDocValues(approvedBaseValues);

    // 3. Preserve D9/E9 stamps & stamp green Approved on G9 in the Revision Status -> Approved snapshot
    const approvedSnapshotValues = {
      ...(targetRev?.valuesSnapshot || docValues),
      G9: stampValue,
    };

    setProcedureRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Approved',
              approvedByName: approverName,
              reviewedAt: actionDateTime,
              dynamicRevisionsSnapshot: nextDynRevs,
              valuesSnapshot: approvedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `rev_${Date.now()}`,
        unit,
        docId: liveDoc.id,
        title: liveDoc.title,
        code: 'PRC-WH-QA-009',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Approved',
        approvedByName: approverName,
        reviewedAt: actionDateTime,
        rejectionReason: '',
        dynamicRevisionsSnapshot: nextDynRevs,
        valuesSnapshot: approvedSnapshotValues,
      }, ...prev];
    });

    setActiveDoc(null);
    setActiveTab('procedure');
    setProcedureMainSection('revision');
    setRevisionStatusTab('approved');
    showToast?.(`✓ Approved by ${approverName}. Live sheet updated & old sheet moved to Old Procedures.`);
  };

  const handleRejectProcedureWithReason = (rawReason, targetRevOverride = null, stepAddress = 'G9') => {
    if (!currentAuditUser.isAdmin) return;
    const reason = String(rawReason || '').trim();
    if (!reason) return;
    const targetRev = targetRevOverride || procRejectTargetRev;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const rejectorName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['D9', 'E9', 'G9'].includes(stepAddress) ? stepAddress : 'G9';
    if (isStampedVal((targetRev?.valuesSnapshot || docValues)?.[addr])) return;
    const stampValue = `Rejected | ${rejectorName} | ${actionDateTime}\nReason : ${reason}`;
    const rejectedSnapshotValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };

    setProcedureRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Rejected',
              rejectionReason: reason,
              approvedByName: rejectorName,
              reviewedAt: actionDateTime,
              valuesSnapshot: rejectedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `rev_${Date.now()}`,
        unit,
        docId: getSingleProcedureDoc().id,
        title: 'Standard Operating Procedure (PRC-WH-QA-009)',
        code: 'PRC-WH-QA-009',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Rejected',
        approvedByName: rejectorName,
        reviewedAt: actionDateTime,
        rejectionReason: reason,
        valuesSnapshot: rejectedSnapshotValues,
      }, ...prev];
    });

    setProcRejectTargetRev(null);
    setIsRejectModalOpen(false);
    setRejectReasonText('');
    setActiveDoc(null);
    setActiveTab('procedure');
    setProcedureMainSection('revision');
    setRevisionStatusTab('rejected');
    showToast?.(`Rejected by ${rejectorName}`);
  };

  const handleConfirmRejectProcedure = (e) => {
    e.preventDefault();
    handleRejectProcedureWithReason(rejectReasonText);
  };

  const getSingleAuditorListDoc = () => {
    const unit = selectedUnit || 'Bawal';
    const dynRevs = auditorDynamicRevisionsByUnit[unit] || [];
    const latestRev = dynRevs[dynRevs.length - 1];
    return {
      id: `auditer_live_${unit}`,
      folderId: 'auditer-list',
      formKey: 'Auditer List',
      title: 'List of Qualified Process Auditors (Annexure - 1)',
      code: 'Annexure - 1',
      revDate: latestRev?.revDate || '09.01.26',
      unit,
      isDefault: true,
      description: 'Qualified process auditors directory, competence levels, training records, internal certified auditors & sign-offs.',
    };
  };

  const handleOpenSingleAuditorList = () => {
    setActiveDoc(getSingleAuditorListDoc());
  };

  const canSubmitAuditorList = Boolean(
    auditorPendingRevision &&
    String(auditorPendingRevision.revNo || '').trim() &&
    String(auditorPendingRevision.revDate || '').trim() &&
    String(auditorPendingRevision.affectedSection || '').trim() &&
    String(auditorPendingRevision.changeDetails || '').trim()
  );

  const readExtraAuditorRows = (docId) => {
    try { return JSON.parse(localStorage.getItem(`process_audit_extra_auditors_${docId}`)) || { active: [], left: [] }; }
    catch { return { active: [], left: [] }; }
  };

  const handleAuditorDirectSubmitAndMail = () => {
    const doc = activeDoc || getSingleAuditorListDoc();
    const unit = doc.unit || selectedUnit || 'Bawal';

    if (!canSubmitAuditorList) {
      showToast?.('⚠️ Please edit the sheet and fill mandatory Revision Records fields (Affected Sr. No. / page and Change Details) before submitting.');
      return;
    }

    const rawApprover = String(docValues['G50'] || '').replace(/^Approved By:\s*/i, '').trim();
    const assignedApprover = rawApprover || 'Assigned HOD Approver';
    const currentDynRevs = auditorDynamicRevisionsByUnit[unit] || [];
    const currentExtraRows = readExtraAuditorRows(doc.id);
    const revId = `aud_rev_${Date.now()}`;
    const revEntry = {
      id: revId,
      unit,
      docId: doc.id,
      title: doc.title,
      code: doc.code || 'Annexure - 1',
      submittedBy: String(docValues['A50'] || '').replace(/^Prepared By:\s*/i, '').trim() || currentAuditUser.name,
      submittedAt: new Date().toLocaleString('en-GB'),
      assignedApprover,
      checkedBy: String(docValues['C50'] || '').replace(/^Checked By:\s*/i, '').trim(),
      reviewedBy: String(docValues['E50'] || '').replace(/^Reviewed By:\s*/i, '').trim(),
      status: 'Pending',
      approvedByName: '',
      rejectionReason: '',
      pendingRevisionRecord: auditorPendingRevision ? { ...auditorPendingRevision } : null,
      dynamicRevisionsSnapshot: currentDynRevs,
      valuesSnapshot: { ...docValues },
      extraRowsSnapshot: currentExtraRows,
    };
    try {
      localStorage.setItem(`process_audit_extra_auditors_${revId}`, JSON.stringify(currentExtraRows));
    } catch { }
    setAuditorRevisions((prev) => [revEntry, ...prev]);
    setAuditorPendingRevision(null);
    setIsAuditorEditOpen(false);
    if (auditorBaselineValuesRef.current) {
      setDocValues({ ...auditorBaselineValuesRef.current });
    }
    if (auditorBaselineExtraRowsRef.current) {
      try {
        localStorage.setItem(`process_audit_extra_auditors_${doc.id}`, JSON.stringify(auditorBaselineExtraRowsRef.current));
      } catch { }
    }
    showToast?.(`✓ Auditor List submitted & forwarded to ${assignedApprover} (Pending)`);
    setSendMailModalState({
      isOpen: true,
      title: doc.title || 'Auditor List Sheet',
      sheetMeta: {
        id: revEntry.id,
        title: doc.title,
        code: revEntry.code,
        unit,
        formKey: 'Auditer List',
        submittedBy: revEntry.submittedBy,
        status: 'Pending',
      },
    });
  };

  const handleApproveAuditorList = (targetRev = null, stepAddress = 'G50') => {
    if (!currentAuditUser.isAdmin) return;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const approverName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['C50', 'E50', 'G50'].includes(stepAddress) ? stepAddress : 'G50';
    const currentVals = targetRev?.valuesSnapshot || docValues;
    if (isStampedVal(currentVals?.[addr])) return;
    if (addr === 'E50' && !String(currentVals?.C50 || '').startsWith('Approved | ')) return;
    if (addr === 'G50' && (!String(currentVals?.C50 || '').startsWith('Approved | ') || !String(currentVals?.E50 || '').startsWith('Approved | '))) return;
    const stampValue = `Approved | ${approverName} | ${actionDateTime}`;

    // Step 1 (C50 Checked By) or Step 2 (E50 Reviewed By): stamp cell, keep Pending
    if (addr !== 'G50') {
      const nextSnapValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };
      setDocValues(nextSnapValues);
      if (targetRev?.id) {
        try { localStorage.setItem(`process_audit_doc_v3_${targetRev.id}`, JSON.stringify(nextSnapValues)); } catch {}
      }
      setAuditorRevisions((prev) =>
        prev.map((r) =>
          r.id === targetRev?.id
            ? { ...r, valuesSnapshot: nextSnapValues }
            : r
        )
      );
      setActiveDoc((prev) =>
        prev
          ? {
              ...prev,
              revisionRecord: prev.revisionRecord
                ? { ...prev.revisionRecord, valuesSnapshot: nextSnapValues }
                : prev.revisionRecord,
            }
          : prev
      );
      showToast?.(
        addr === 'C50'
          ? `✓ Checked By Approved by ${approverName} — awaiting Reviewed By`
          : `✓ Reviewed By Approved by ${approverName} — awaiting Approved By`
      );
      return;
    }

    // Step 3 (G50 Approved By): all 3 steps verified -> finalize Approved
    const liveDoc = getSingleAuditorListDoc();
    const currentLiveValues = readDocValues(liveDoc);
    const currentLiveExtraRows = readExtraAuditorRows(liveDoc.id);
    const oldId = `aud_old_${Date.now()}`;

    // 1. Archive previous Live Auditor List into Old Auditor Lists
    const archivedEntry = {
      id: oldId,
      unit,
      title: liveDoc.title,
      code: liveDoc.code || 'Annexure - 1',
      approvedBy: approverName,
      archivedAt: actionDateTime,
      dynamicRevisionsSnapshot: auditorDynamicRevisionsByUnit[unit] || [],
      valuesSnapshot: { ...currentLiveValues },
      extraRowsSnapshot: currentLiveExtraRows,
    };
    try {
      localStorage.setItem(`process_audit_extra_auditors_${oldId}`, JSON.stringify(currentLiveExtraRows));
    } catch { }
    setOldAuditorLists((prev) => [archivedEntry, ...prev]);

    // 2. Update Live (Default) sheet with newly approved changes & Revision Record (WITHOUT approval stamps)
    const approvedBaseValues = { ...(targetRev?.valuesSnapshot || docValues) };
    if (String(approvedBaseValues.C50 || '').startsWith('Approved | ') || String(approvedBaseValues.C50 || '').startsWith('Rejected | ')) {
      approvedBaseValues.C50 = targetRev?.checkedBy ? `Checked By: ${targetRev.checkedBy}` : 'Checked By:';
    }
    if (String(approvedBaseValues.E50 || '').startsWith('Approved | ') || String(approvedBaseValues.E50 || '').startsWith('Rejected | ')) {
      approvedBaseValues.E50 = targetRev?.reviewedBy ? `Reviewed By: ${targetRev.reviewedBy}` : 'Reviewed By:';
    }
    if (String(approvedBaseValues.G50 || '').startsWith('Approved | ') || String(approvedBaseValues.G50 || '').startsWith('Rejected | ')) {
      approvedBaseValues.G50 = targetRev?.assignedApprover ? `Approved By: ${targetRev.assignedApprover}` : 'Approved By:';
    }
    const nextDynRevs = [
      ...(targetRev?.dynamicRevisionsSnapshot || auditorDynamicRevisionsByUnit[unit] || []),
      ...(targetRev?.pendingRevisionRecord ? [targetRev.pendingRevisionRecord] : []),
    ];
    if (targetRev?.pendingRevisionRecord?.revNo) {
      approvedBaseValues.C51 = `Rev:${String(targetRev.pendingRevisionRecord.revNo).padStart(2, '0')}`;
    }
    setAuditorDynamicRevisionsByUnit((prev) => ({ ...prev, [unit]: nextDynRevs }));
    const approvedExtraRows = targetRev?.extraRowsSnapshot || currentLiveExtraRows;
    try {
      localStorage.setItem(`process_audit_doc_v3_${liveDoc.id}`, JSON.stringify(approvedBaseValues));
      localStorage.setItem(`process_audit_${liveDoc.formKey}`, JSON.stringify(approvedBaseValues));
      localStorage.setItem(`process_audit_extra_auditors_${liveDoc.id}`, JSON.stringify(approvedExtraRows));
    } catch { }
    auditorBaselineValuesRef.current = { ...approvedBaseValues };
    auditorBaselineExtraRowsRef.current = approvedExtraRows;
    setDocValues(approvedBaseValues);

    // 3. Preserve C50/E50 stamps & stamp green Approved on G50 in the Revision Status -> Approved snapshot
    const approvedSnapshotValues = {
      ...(targetRev?.valuesSnapshot || docValues),
      G50: stampValue,
    };

    setAuditorRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Approved',
              approvedByName: approverName,
              reviewedAt: actionDateTime,
              dynamicRevisionsSnapshot: nextDynRevs,
              valuesSnapshot: approvedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `aud_rev_${Date.now()}`,
        unit,
        docId: liveDoc.id,
        title: liveDoc.title,
        code: 'Annexure - 1',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Approved',
        approvedByName: approverName,
        reviewedAt: actionDateTime,
        rejectionReason: '',
        dynamicRevisionsSnapshot: nextDynRevs,
        valuesSnapshot: approvedSnapshotValues,
        extraRowsSnapshot: approvedExtraRows,
      }, ...prev];
    });

    setActiveDoc(null);
    setActiveTab('auditer-list');
    setAuditorMainSection('revision');
    setAuditorRevisionStatusTab('approved');
    showToast?.(`✓ Approved by ${approverName}. Live Auditor List updated & previous version moved to Old Auditor Lists.`);
  };

  const handleRejectAuditorListWithReason = (rawReason, targetRevOverride = null, stepAddress = 'G50') => {
    if (!currentAuditUser.isAdmin) return;
    const reason = String(rawReason || '').trim();
    if (!reason) return;
    const targetRev = targetRevOverride;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const rejectorName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['C50', 'E50', 'G50'].includes(stepAddress) ? stepAddress : 'G50';
    if (isStampedVal((targetRev?.valuesSnapshot || docValues)?.[addr])) return;
    const stampValue = `Rejected | ${rejectorName} | ${actionDateTime}\nReason : ${reason}`;
    const rejectedSnapshotValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };

    setAuditorRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Rejected',
              rejectionReason: reason,
              approvedByName: rejectorName,
              reviewedAt: actionDateTime,
              valuesSnapshot: rejectedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `aud_rev_${Date.now()}`,
        unit,
        docId: getSingleAuditorListDoc().id,
        title: getSingleAuditorListDoc().title,
        code: 'Annexure - 1',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Rejected',
        approvedByName: rejectorName,
        reviewedAt: actionDateTime,
        rejectionReason: reason,
        valuesSnapshot: rejectedSnapshotValues,
      }, ...prev];
    });

    setActiveDoc(null);
    setActiveTab('auditer-list');
    setAuditorMainSection('revision');
    setAuditorRevisionStatusTab('rejected');
    showToast?.(`Rejected by ${rejectorName}`);
  };

  const getAuditorPlanDocStatus = (doc) => {
    if (!doc) return 'Pending';
    if (doc.isRevisionSnapshot) return doc.revisionStatus || 'Pending';
    const unitKey = doc.unit || selectedUnit || 'All';
    try {
      const map = JSON.parse(localStorage.getItem(`auditor_plan_yearly_status_${unitKey}`)) || {};
      if (map[doc.id]?.status) return map[doc.id].status;
    } catch {}
    return doc.sheetStatus || 'Pending';
  };

  const updateAuditorPlanSheetDecision = (doc, nextStatus, reason = '', stepAddress = null) => {
    if (!doc || !currentAuditUser.isAdmin) return;
    const isWeekly = doc.planLayout === 'weekly';
    const checkedAddr = isWeekly ? 'F58' : 'F57';
    const approvedAddr = isWeekly ? 'L58' : 'P57';
    const unitKey = doc.unit || selectedUnit || 'All';
    const reviewer = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = [checkedAddr, approvedAddr].includes(stepAddress) ? stepAddress : approvedAddr;
    if (isStampedVal(docValues?.[addr])) return;
    if (nextStatus === 'Approved' && addr === approvedAddr && !String(docValues?.[checkedAddr] || '').startsWith('Approved | ')) return;
    const stampValue =
      nextStatus === 'Approved'
        ? `Approved | ${reviewer} | ${actionDateTime}`
        : `Rejected | ${reviewer} | ${actionDateTime}\nReason : ${String(reason || '').trim()}`;

    const nextValues = { ...docValues, [addr]: stampValue };
    setDocValues(nextValues);
    const targetDocId = doc.docSnapshotId || doc.id;
    try {
      localStorage.setItem(`process_audit_doc_v3_${doc.id}`, JSON.stringify(nextValues));
      if (targetDocId !== doc.id) {
        localStorage.setItem(`process_audit_doc_v3_${targetDocId}`, JSON.stringify(nextValues));
      }
      if (doc.isDefault) {
        localStorage.setItem(`process_audit_${doc.formKey}`, JSON.stringify(nextValues));
      }
    } catch {}

    // Step 1 (Checked By) Approved: stay Pending until Step 2 (Approved By) is also Approved
    if (nextStatus === 'Approved' && addr === checkedAddr) {
      showToast?.(`✓ Checked By Approved by ${reviewer} — awaiting Approved By`);
      return;
    }

    // Finalize Approved (after F57 + P57) or Rejected (from either F57 or P57)
    try {
      const key = `auditor_plan_yearly_status_${unitKey}`;
      const map = JSON.parse(localStorage.getItem(key)) || {};
      map[targetDocId] = { status: nextStatus, reviewedBy: reviewer, reviewedAt: actionDateTime, rejectionReason: reason };
      localStorage.setItem(key, JSON.stringify(map));
    } catch {}

    const revs = loadAuditorPlanRevisions();
    const updatedRevs = revs.map((r) => {
      const isMatch =
        r.id === doc.id ||
        (r.scope === 'yearly' && (r.docSnapshot?.id === targetDocId || r.sourceKey === `yearly:${unitKey}:${targetDocId}`));
      return isMatch
        ? { ...r, status: nextStatus, reviewedBy: reviewer, reviewedAt: actionDateTime, rejectionReason: reason }
        : r;
    });
    saveAuditorPlanRevisions(updatedRevs);

    setActiveDoc(null);
    setActiveTab('auditer-plan');
    setAuditorPlanSection('revision');
    setAuditorPlanRevisionStatusTab(nextStatus === 'Approved' ? 'approved' : 'rejected');

    showToast?.(
      nextStatus === 'Approved'
        ? `✓ Auditor Plan Approved by ${reviewer}`
        : `Auditor Plan Rejected by ${reviewer}`
    );
  };

  const handleCreateDocument = (newDocData) => {
    const id = `doc_${newDocData.formKey.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
    const newDoc = {
      ...newDocData,
      blankCheckSheet: newDocData.formKey === 'Process Audit Check Sheet',
      id,
      unit: newDocData.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Prepare initial cells
    const initialCells = {};
    if (newDoc.formKey === 'Auditer Plan') {
      initialCells['E1'] = newDoc.title || `PROCESS AUDIT PLAN - ${newDoc.year}`;
      initialCells['G2'] = String(newDoc.year || 2026);
      initialCells['A1'] = `Updation Date: ${newDoc.revDate || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    } else if (newDoc.formKey === 'Auditer List') {
      initialCells['A5'] = newDoc.title || `List for Process Auditors - ${newDoc.year || 2026}`;
      initialCells['R4'] = `Rev Date: ${newDoc.revDate || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
    }

    try {
      localStorage.setItem(`process_audit_doc_v3_${id}`, JSON.stringify(initialCells));
    } catch (e) { }

    if (newDoc.formKey === 'Auditer Plan') {
      const targetUnit = newDoc.unit;
      let yearlyStatuses = {};
      try {
        yearlyStatuses = JSON.parse(localStorage.getItem(`auditor_plan_yearly_status_${targetUnit || 'All'}`)) || {};
      } catch { }
      const olderYearlyDocs = documents.filter(
        (d) => d.formKey === 'Auditer Plan' && (d.unit === targetUnit || d.unit === 'All Units')
      );
      olderYearlyDocs.forEach((oldDoc) => {
        const stObj = yearlyStatuses[oldDoc.id] || {};
        const revId = `rev_yearly_${oldDoc.id}_${Date.now()}`;
        const oldValues = readDocValues(oldDoc);
        try {
          localStorage.setItem(`process_audit_doc_v3_${revId}`, JSON.stringify(oldValues));
        } catch { }
        pushAuditorPlanRevision({
          id: revId,
          unit: targetUnit,
          scope: 'yearly',
          title: oldDoc.title || `PROCESS AUDIT PLAN - ${oldDoc.year || 2026}`,
          code: oldDoc.code || `PLAN-${oldDoc.year || 2026}`,
          year: oldDoc.year || 2026,
          status: stObj.status || oldDoc.sheetStatus || 'Pending',
          reviewedBy: stObj.reviewedBy || '',
          archivedAt: new Date().toLocaleString('en-GB'),
          docSnapshot: oldDoc,
        });
      });
      setDocuments((prev) => [
        { ...newDoc, sheetStatus: 'Pending' },
        ...prev.filter((d) => !(d.formKey === 'Auditer Plan' && d.unit === targetUnit)),
      ]);
    } else {
      setDocuments((prev) => [newDoc, ...prev]);
    }
    setIsCreateModalOpen(false);
    setActiveDoc(newDoc); // Immediately open the created plan in full-screen!
    showToast?.(`Created ${newDoc.title}`);
  };

  const handleDuplicateDocument = (docToCopy) => {
    const nextYear = docToCopy.year ? Number(docToCopy.year) + 1 : 2027;
    const title = docToCopy.formKey === 'Auditer Plan'
      ? `PROCESS AUDIT PLAN - ${nextYear}`
      : `${docToCopy.title} (Copy)`;
    const id = `doc_${docToCopy.formKey.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
    const newDoc = {
      ...docToCopy,
      blankCheckSheet: docToCopy.formKey === 'Process Audit Check Sheet',
      id,
      title,
      year: nextYear,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      code: `PLAN-${nextYear}`,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sourceValues = readDocValues(docToCopy);
    const newValues = { ...sourceValues };
    if (newDoc.formKey === 'Auditer Plan') {
      newValues['E1'] = title;
      newValues['G2'] = String(nextYear);
    }

    try {
      localStorage.setItem(`process_audit_doc_${id}`, JSON.stringify(newValues));
    } catch (e) { }

    setDocuments((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated as ${newDoc.title}`);
  };

  const handleDuplicatePfmea = (docToCopy) => {
    const newDoc = {
      ...docToCopy,
      id: `pfmea_${Date.now()}`,
      title: `${docToCopy.title} (Copy)`,
      code: `${docToCopy.code || 'PFMEA'}-COPY`,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPfmeaDocs((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated ${docToCopy.title}`);
  };

  const handleDeletePfmea = (docId) => {
    const docToDelete = pfmeaDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (window.confirm(`Are you sure you want to delete "${docToDelete.title}"?`)) {
      setPfmeaDocs((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`pfmea_sheet_${docId}`);
      } catch (e) { }
      if (activePfmeaDoc?.id === docId) {
        setActivePfmeaDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const handleDuplicateControlPlan = (docToCopy) => {
    const newDocId = `cp_sheet_${Date.now()}`;
    const newDoc = {
      ...docToCopy,
      id: newDocId,
      title: `${docToCopy.title} (Copy)`,
      code: `${docToCopy.code || docToCopy.controlPlanNo || 'CP'}-COPY`,
      controlPlanNo: `${docToCopy.controlPlanNo || 'CP'}-COPY`,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    loadControlPlanSheet(docToCopy.id).then((sourceData) => {
      if (sourceData) {
        saveControlPlanSheet(newDocId, {
          ...sourceData,
          id: newDocId,
        }).catch(console.warn);
      }
    });
    setControlPlanDocs((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated ${docToCopy.title}`);
  };

  const handleDeleteControlPlan = (docId) => {
    const docToDelete = controlPlanDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (window.confirm(`Are you sure you want to delete "${docToDelete.title}"?`)) {
      setControlPlanDocs((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`control_plan_sheet_${docId}`);
      } catch (e) { }
      if (activeControlPlanDoc?.id === docId) {
        setActiveControlPlanDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const handleDuplicateProcessFlowChart = (docToCopy) => {
    const newDocId = `pfc_sheet_${Date.now()}`;
    const newDoc = {
      ...docToCopy,
      id: newDocId,
      title: `${docToCopy.title} (Copy)`,
      code: `${docToCopy.code || docToCopy.pfcNo || 'PFC'}-COPY`,
      pfcNo: `${docToCopy.pfcNo || 'PFC'}-COPY`,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    loadProcessFlowChartSheet(docToCopy.id).then((sourceData) => {
      if (sourceData) {
        saveProcessFlowChartSheet(newDocId, {
          ...sourceData,
          id: newDocId,
        }).catch(console.warn);
      }
    });
    setProcessFlowChartDocs((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated ${docToCopy.title}`);
  };

  const handleDeleteProcessFlowChart = (docId) => {
    const docToDelete = processFlowChartDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (window.confirm(`Are you sure you want to delete "${docToDelete.title}"?`)) {
      setProcessFlowChartDocs((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`pfc_sheet_${docId}`);
      } catch (e) { }
      if (activeProcessFlowChartDoc?.id === docId) {
        setActiveProcessFlowChartDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const handleDeleteDocument = (docId) => {
    const docToDelete = documents.find((d) => d.id === docId);
    if (!docToDelete || docToDelete.isDefault) return;
    if (confirmFormDeletion(docToDelete.title)) {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`process_audit_doc_${docId}`);
      } catch (e) { }
      if (activeDoc?.id === docId) {
        setActiveDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const PROCESS_AUDIT_TABS = [
    { id: 'procedure', label: 'Procedure Audit' },
    { id: 'auditer-list', label: 'Auditor List' },
    { id: 'auditer-plan', label: 'Auditor Plan' },
    { id: 'check-sheet', label: 'Process Audit Check Sheet' },
    { id: 'nc-list', label: 'NC - List' },
    { id: 'pfmea', label: 'PFMEA' },
    { id: 'control-plan', label: 'Control Plan YHB Floor' },
    { id: 'process-flow-chart', label: 'Process Flow Chart' },
  ];

  // Filtered documents for current tab
  const currentTabDocuments = useMemo(() => {
    if (activeTab === 'process-flow-chart') {
      let list = processFlowChartDocs;
      if (selectedUnit) {
        list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.code?.toLowerCase().includes(q) ||
            d.pfcNo?.toLowerCase().includes(q) ||
            d.partNumber?.toLowerCase().includes(q) ||
            d.partName?.toLowerCase().includes(q) ||
            d.description?.toLowerCase().includes(q)
        );
      }
      return list;
    }
    if (activeTab === 'control-plan') {
      let list = controlPlanDocs;
      if (selectedUnit) {
        list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.code?.toLowerCase().includes(q) ||
            d.controlPlanNo?.toLowerCase().includes(q) ||
            d.partNumber?.toLowerCase().includes(q) ||
            d.partName?.toLowerCase().includes(q) ||
            d.description?.toLowerCase().includes(q)
        );
      }
      return list;
    }
    if (activeTab === 'pfmea') {
      let list = pfmeaDocs;
      if (selectedUnit) {
        list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.code?.toLowerCase().includes(q) ||
            d.description?.toLowerCase().includes(q) ||
            d.metadata?.modelYearPlatform?.toLowerCase().includes(q)
        );
      }
      return list;
    }
    let list = documents.filter((d) => d.folderId === activeTab);
    if (selectedUnit) {
      list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) =>
          d.title?.toLowerCase().includes(q) ||
          d.code?.toLowerCase().includes(q) ||
          String(d.year || '').includes(q) ||
          d.description?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [documents, pfmeaDocs, controlPlanDocs, activeTab, selectedUnit, searchQuery]);

  // Export current tab data
  const handleExportCurrentTab = () => {
    if (!selectedUnit) {
      showToast?.('Please select a unit first');
      return;
    }
    const tabItem = PROCESS_AUDIT_TABS.find((t) => t.id === activeTab);
    const tabName = tabItem?.label || 'Audit';

    if (activeTab === 'nc-list') {
      showToast?.(`✓ Exported NC List data for ${selectedUnit}`);
      return;
    }

    if (currentTabDocuments.length === 0) {
      showToast?.('No records to export');
      return;
    }

    const headers = ['S.No', 'Document Title', 'Reference Code', 'Revision Date', 'Year', 'Unit', 'Type'];
    const rows = currentTabDocuments.map((doc, idx) => [
      idx + 1,
      `"${(doc.title || '').replace(/"/g, '""')}"`,
      `"${(doc.code || '').replace(/"/g, '""')}"`,
      `"${doc.revDate || ''}"`,
      `"${doc.year || ''}"`,
      `"${doc.unit || selectedUnit}"`,
      `"${doc.isDefault ? 'Standard' : 'Custom'}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ProcessAudit_${tabName.replace(/\s+/g, '_')}_${selectedUnit}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast?.(`✓ Exported ${tabName} to CSV`);
  };

  // PFMEA full-screen sheet view
  if (activePfmeaDoc) {
    return (
      <PfmeaSheet
        key={activePfmeaDoc.id}
        doc={activePfmeaDoc}
        onBack={() => setActivePfmeaDoc(null)}
        showToast={showToast}
      />
    );
  }

  // Control Plan YHB Floor full-screen sheet view
  // Process Flow Chart full-screen sheet view
  if (activeProcessFlowChartDoc) {
    return (
      <ProcessFlowChartSheet
        key={activeProcessFlowChartDoc.id}
        doc={activeProcessFlowChartDoc}
        readOnly={true}
        onBack={() => setActiveProcessFlowChartDoc(null)}
        showToast={showToast}
      />
    );
  }

  // Control Plan YHB Floor full-screen sheet view
  if (activeControlPlanDoc) {
    return (
      <ControlPlanSheet
        key={activeControlPlanDoc.id}
        doc={activeControlPlanDoc}
        onBack={() => setActiveControlPlanDoc(null)}
        showToast={showToast}
      />
    );
  }

  // Full-screen form view: only back button helps to navigate, navbar & sidebar hidden
  if (activeDoc) {
    if (activeDoc.folderId === 'check-sheet' || activeDoc.formKey === 'Process Audit Check Sheet') {
      return (
        <ProcessAuditCheckSheet
          key={activeDoc.id}
          doc={activeDoc}
          onBack={() => setActiveDoc(null)}
          selectedUnit={selectedUnit}
          showToast={showToast}
        />
      );
    }

    const activeFolder = FOLDERS.find((f) => f.id === activeDoc.folderId) || FOLDERS[2];
    const formConfig =
      activeDoc.formKey === 'Auditer Plan' && activeDoc.planLayout === 'weekly'
        ? buildWeeklyAuditPlanForm(sourceForms[activeDoc.formKey], activeDoc.periodLabel || 'May-26')
        : sourceForms[activeDoc.formKey];

    return (
      <main className="fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
        <header className="flex min-h-13 flex-wrap gap-2 py-2 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 md:px-5 shadow-xs z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveDoc(null)}
              className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 hover:text-slate-900 transition active:scale-95 cursor-pointer shadow-xs"
              title="Back"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          </div>

          {activeDoc.formKey !== 'Procedure' && activeDoc.formKey !== 'Auditer List' && (
            <div className="flex items-center gap-2">
              <div className="hidden lg:flex items-center gap-1 text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md border border-emerald-200">
                <CheckCircle2 className="h-3 w-3" />
                <span>Auto-saved</span>
              </div>
            </div>
          )}
          {activeDoc.formKey === 'Procedure' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsProcEditOpen((prev) => {
                    const next = !prev;
                    if (!next) {
                      setProcShapesMenuOpen(false);
                      setProcDrawTool(null);
                    }
                    return next;
                  });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-xs ${isProcEditOpen
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                title="Toggle editing tools"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>

              {isProcEditOpen && (
                <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50/90 shadow-xs">
                  {/* Shapes Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setProcShapesMenuOpen((v) => !v)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      title="Add Shapes"
                    >
                      <Square className="h-3.5 w-3.5 text-blue-600" />
                      <span>Shapes</span>
                      <ChevronDown className="h-3 w-3 text-slate-400" />
                    </button>
                    {procShapesMenuOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-44 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-50">
                        {[
                          { type: 'square', label: 'Square', Icon: Square },
                          { type: 'rectangle', label: 'Rectangle', Icon: RectangleHorizontal },
                          { type: 'rounded', label: 'Rounded Box', Icon: RectangleHorizontal },
                          { type: 'diamond', label: 'Diamond', Icon: Diamond },
                          { type: 'circle', label: 'Circle', Icon: Circle },
                          { type: 'arrow-right', label: 'Arrow (Right)', Icon: MoveRight },
                          { type: 'arrow-down', label: 'Arrow (Down)', Icon: MoveDown },
                          { type: 'line', label: 'Line', Icon: Minus },
                        ].map(({ type, label, Icon }) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => {
                              setProcInsertShape({ type, nonce: Date.now() });
                              setProcShapesMenuOpen(false);
                              setProcDrawTool(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Text Box (Select & Drag-to-Draw) */}
                  <button
                    type="button"
                    onClick={() => {
                      setProcDrawTool((prev) => (prev === 'textbox' ? null : 'textbox'));
                      setProcShapesMenuOpen(false);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${procDrawTool === 'textbox'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    title="Click then drag on the sheet to draw a movable Text Box"
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>{procDrawTool === 'textbox' ? 'Drag on Sheet...' : 'Text Box'}</span>
                  </button>

                  <div className="h-5 w-px bg-slate-200 mx-0.5" />

                  {/* Text Colour Changer (applies to selected text) */}
                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5">
                    <Palette className="h-3.5 w-3.5 text-slate-500 mr-0.5" />
                    {['#000000', '#DC2626', '#2563EB', '#16A34A', '#D97706', '#7C3AED'].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setProcTextColor(col);
                          applySelectionFormat('foreColor', col);
                        }}
                        title={`Colour selected text (${col})`}
                        className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 ${procTextColor === col ? 'border-slate-900 ring-1 ring-slate-400' : 'border-slate-300'
                          }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                    <label
                      onMouseDown={(e) => e.preventDefault()}
                      title="Custom Text Colour"
                      className="relative flex items-center justify-center w-5 h-5 rounded cursor-pointer hover:bg-slate-100 text-[11px] font-bold text-slate-700"
                    >
                      <span style={{ borderBottom: `2.5px solid ${procTextColor}`, lineHeight: 1 }}>A</span>
                      <input
                        type="color"
                        value={procTextColor}
                        onChange={(e) => {
                          setProcTextColor(e.target.value);
                          applySelectionFormat('foreColor', e.target.value);
                        }}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Text Size Adjuster */}
                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5">
                    <span className="text-[11px] font-semibold text-slate-500">Size</span>
                    <select
                      value={procTextSize}
                      onMouseDown={() => {
                        const sel = window.getSelection();
                        if (sel && sel.rangeCount > 0) {
                          window.__procSavedRange = sel.getRangeAt(0).cloneRange();
                        }
                      }}
                      onChange={(e) => {
                        const nextSize = e.target.value;
                        setProcTextSize(nextSize);
                        if (window.__procSavedRange) {
                          const sel = window.getSelection();
                          sel?.removeAllRanges();
                          sel?.addRange(window.__procSavedRange);
                        }
                        applySelectionFormat('fontSizePx', nextSize);
                      }}
                      className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer"
                      title="Adjust selected text size"
                    >
                      {['10', '11', '12', '14', '16', '18', '20', '24', '28'].map((sz) => (
                        <option key={sz} value={sz}>{sz}px</option>
                      ))}
                    </select>
                  </div>

                  {/* Text Bold */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applySelectionFormat('bold', null)}
                    className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Bold selected text"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleDirectSubmitAndMail}
                disabled={!canSubmitProcedure}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition ${canSubmitProcedure
                  ? 'bg-[#2563EB] hover:bg-blue-700 text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                title={
                  canSubmitProcedure
                    ? 'Submit Procedure for Approval'
                    : 'Click Edit, make changes, and fill mandatory Revision Records fields to unlock Submit & Mail'
                }
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit &amp; Mail</span>
              </button>
            </div>
          )}
          {activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAuditorEditOpen((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-xs ${isAuditorEditOpen
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                title="Toggle editing mode"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={handleAuditorDirectSubmitAndMail}
                disabled={!canSubmitAuditorList}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition ${canSubmitAuditorList
                  ? 'bg-[#2563EB] hover:bg-blue-700 text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                title={
                  canSubmitAuditorList
                    ? 'Submit Auditor List for Approval'
                    : 'Click Edit, make changes, and fill mandatory Revision Records fields to unlock Submit & Mail'
                }
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit &amp; Mail</span>
              </button>
            </div>
          )}
          {activeDoc.formKey === 'Auditer Plan' && (
            <SubNavTabs currentView="yearly" onViewChange={view => {
              setAuditorPlanView(view);
              setActiveTab('auditer-plan');
              setActiveDoc(null);
            }} />
          )}
          <FormZoomControls propertyOnly /></header>

        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-2 md:p-3">
          <EditableSheet
            key={activeDoc.id}
            name={activeDoc.formKey}
            form={formConfig}
            documentId={activeDoc.id}
            values={docValues}
            onCellChange={handleCellChange}
            readOnly={
              activeDoc.formKey === 'Procedure'
                ? Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure || !isProcEditOpen)
                : activeDoc.formKey === 'Auditer List'
                  ? Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure || !isAuditorEditOpen)
                  : Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure)
            }
            employees={allEmployees}
            isRevisionSnapshot={Boolean(activeDoc.isRevisionSnapshot)}
            canApprovePendingRevision={
              activeDoc.formKey === 'Auditer Plan'
                ? (() => {
                    const cAddr = activeDoc.planLayout === 'weekly' ? 'F58' : 'F57';
                    const aAddr = activeDoc.planLayout === 'weekly' ? 'L58' : 'P57';
                    return Boolean(
                      currentAuditUser.isAdmin &&
                        !String(docValues?.[cAddr] || '').startsWith('Rejected | ') &&
                        !String(docValues?.[aAddr] || '').startsWith('Rejected | ') &&
                        (!String(docValues?.[aAddr] || '').startsWith('Approved | ') ||
                          !String(docValues?.[cAddr] || '').startsWith('Approved | '))
                    );
                  })()
                : Boolean(currentAuditUser.isAdmin && activeDoc.isRevisionSnapshot && activeDoc.revisionStatus === 'Pending')
            }
            onApproveProcedure={(stepAddress) =>
              activeDoc.formKey === 'Auditer Plan'
                ? updateAuditorPlanSheetDecision(activeDoc, 'Approved', '', stepAddress)
                : activeDoc.formKey === 'Auditer List'
                ? handleApproveAuditorList(activeDoc.revisionRecord, stepAddress)
                : handleApproveProcedure(activeDoc.revisionRecord, stepAddress)
            }
            onRejectProcedure={(reason, stepAddress) =>
              activeDoc.formKey === 'Auditer Plan'
                ? updateAuditorPlanSheetDecision(activeDoc, 'Rejected', reason, stepAddress)
                : activeDoc.formKey === 'Auditer List'
                ? handleRejectAuditorListWithReason(reason, activeDoc.revisionRecord, stepAddress)
                : handleRejectProcedureWithReason(reason, activeDoc.revisionRecord, stepAddress)
            }
            hodOptions={hodOptions}
            approvedDynamicRevisions={
              activeDoc.dynamicRevisionsSnapshot ||
              (activeDoc.formKey === 'Auditer List'
                ? auditorDynamicRevisionsByUnit[activeDoc.unit || selectedUnit || 'Bawal']
                : procDynamicRevisionsByUnit[activeDoc.unit || selectedUnit || 'Bawal']) ||
              []
            }
            pendingRevisionRow={
              activeDoc.formKey === 'Procedure' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && isProcEditOpen
                ? procPendingRevision
                : activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && isAuditorEditOpen
                  ? auditorPendingRevision
                  : null
            }
            onPendingRevisionChange={(field, val) =>
              activeDoc.formKey === 'Auditer List'
                ? setAuditorPendingRevision((prev) => (prev ? { ...prev, [field]: val } : prev))
                : setProcPendingRevision((prev) => (prev ? { ...prev, [field]: val } : prev))
            }
            onExtraRowsChange={() => {
              if (activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
                setAuditorPendingRevision((prev) => prev || getNextAuditorRevMeta(activeDoc.unit || selectedUnit || 'Bawal'));
              }
            }}
            procDrawTool={procDrawTool}
            onClearProcDrawTool={() => setProcDrawTool(null)}
            procInsertShape={procInsertShape}
            onOpenMonthlyPlanFromStar={
              activeDoc.formKey === 'Auditer Plan' && activeDoc.planLayout !== 'weekly' && !activeDoc.isRevisionSnapshot
                ? (monthIdx) => openMonthlyPopupFromYearlyStar(monthIdx)
                : null
            }
            isWeeklyDatePickerEnabled={activeDoc.formKey === 'Auditer Plan' && activeDoc.planLayout === 'weekly'}
          />
        </div>

        {yearlyMonthlyPopup.isOpen && (
          <div className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5">
            <div className="flex h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl border border-slate-300">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">{yearlyMonthlyPopup.title}</h2>
                    <p className="text-[11px] text-slate-500">
                      Click a week cell in the Plan row to select the date &amp; save it.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <FormZoomControls propertyOnly />
                  <button
                    type="button"
                    onClick={() => setYearlyMonthlyPopup((prev) => ({ ...prev, isOpen: false }))}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    <span>Close</span>
                  </button>
                </div>
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-2 sm:p-3">
                <EditableSheet
                  key={yearlyMonthlyPopup.docId}
                  name="Auditer Plan"
                  form={buildWeeklyAuditPlanForm(sourceForms['Auditer Plan'], yearlyMonthlyPopup.periodLabel || 'May-26')}
                  documentId={yearlyMonthlyPopup.docId}
                  values={yearlyMonthlyPopup.values}
                  onCellChange={handleMonthlyPopupCellChange}
                  readOnly={false}
                  isWeeklyDatePickerEnabled
                  employees={allEmployees}
                />
              </div>
            </div>
          </div>
        )}

        <CreatePlanModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          folderId={createFolderId}
          defaultUnit={selectedUnit || 'Bawal'}
          onConfirm={handleCreateDocument}
        />
        <ProcessAuditSendMailModal
          isOpen={sendMailModalState.isOpen}
          onClose={() => setSendMailModalState({ isOpen: false, sheetMeta: null, title: '' })}
          sheetMeta={sendMailModalState.sheetMeta}
          title={sendMailModalState.title}
          onNotify={showToast}
        />
      </main>
    );
  }

  // Dashboard Main View (exactly matching user screenshot)
  const isUnitDefault = !selectedUnit || selectedUnit === 'Unit';

  return (
    <main className="w-full max-w-[1280px] mx-auto p-3 sm:p-4 md:p-6 space-y-5 flex-1 min-w-0 overflow-y-auto">
      {/* 1. Unit Selector Pill Dropdown + Tabs (Unit placed inline before Procedure Audit) */}
      <div className="bg-white rounded-2xl p-2 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 max-w-full">
        <div className="relative inline-block pr-1.5 mr-0.5 border-r border-slate-200">
          <select
            value={selectedUnit || 'Unit'}
            onChange={(e) => {
              const val = e.target.value;
              handleSelectUnit(val === 'Unit' ? null : val);
            }}
            className="appearance-none bg-[#F8FAFC] border border-[#D1D5DB] text-slate-700 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 cursor-pointer hover:border-slate-400 transition-colors"
            id="process-audit-unit-select"
          >
            <option value="Unit">Unit</option>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        {PROCESS_AUDIT_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setSearchQuery('');
              }}
              className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-6 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer ${isActive
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Search Bar + Action Buttons (hidden on Procedure Audit, Auditor List, Auditor Plan, and Process Audit Check Sheet) */}
      {activeTab !== 'procedure' && activeTab !== 'auditer-list' && activeTab !== 'auditer-plan' && activeTab !== 'check-sheet' && (
        <div className="w-full min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-3.5 rounded-2xl border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)]">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'procedure'
                  ? 'Search by document title, code, or revision...'
                  : activeTab === 'auditer-list'
                    ? 'Search auditor list by year, code, or title...'
                    : activeTab === 'check-sheet'
                      ? 'Search check sheets by title, process, or code...'
                      : activeTab === 'pfmea'
                        ? 'Search PFMEA sheets by title, model, or code...'
                        : activeTab === 'control-plan'
                          ? 'Search Control Plan sheets by title, part, or code...'
                          : activeTab === 'process-flow-chart'
                            ? 'Search Process Flow Chart sheets by title, part, or code...'
                            : activeTab === 'auditer-plan'
                              ? 'Search plans by year, title, or code...'
                              : 'Search NC list records or month...'
              }
              className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl pl-11 pr-14 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <button
              onClick={handleExportCurrentTab}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold border border-blue-200 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              <span>Export Excel</span>
            </button>

            {activeTab !== 'nc-list' && activeTab !== 'procedure' && activeTab !== 'pfmea' && activeTab !== 'control-plan' && activeTab !== 'process-flow-chart' && (
              <button
                onClick={() => {
                  if (isUnitDefault) {
                    showToast?.('Please select a unit first');
                    return;
                  }
                  if (activeTab === 'pfmea') {
                    setIsCreatePfmeaModalOpen(true);
                    return;
                  }
                  if (activeTab === 'control-plan') {
                    setIsCreateControlPlanModalOpen(true);
                    return;
                  }
                  if (activeTab === 'process-flow-chart') {
                    setIsCreateProcessFlowChartModalOpen(true);
                    return;
                  }
                  handleOpenCreateModal(activeTab);
                }}
                className="flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-xs font-semibold shadow-md bg-[#2563EB] hover:bg-blue-700 shadow-blue-500/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {activeTab === 'procedure'
                    ? 'Add Procedure'
                    : activeTab === 'auditer-list'
                      ? 'Add Auditor List'
                      : activeTab === 'check-sheet'
                        ? 'Add Check Sheet'
                        : activeTab === 'pfmea' || activeTab === 'control-plan' || activeTab === 'process-flow-chart'
                          ? 'Create'
                          : 'Add Plan'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Content Area: Either "Please Select a Unit" OR Data Table / NC-List */}
      {isUnitDefault ? (
        <div className="bg-white rounded-2xl border border-[#ECEFF3] p-6 sm:p-14 text-center shadow-sm">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">
            Please Select a Unit
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            Select Gujrat or Bawal from the Unit dropdown above to display the records for that unit.
          </p>
        </div>
      ) : activeTab === 'nc-list' ? (
        <NCList
          unit={selectedUnit}
          isEmbedded={true}
          onFormOpenChange={(isOpen) => {
            setIsNCListFormOpen(isOpen);
            onFormOpenChange?.(isOpen);
          }}
        />
      ) : activeTab === 'procedure' ? (
        <div className="space-y-4">
          {/* Procedure Audit Page Structure: Procedure Live (Live (Default) / Old Procedures) & Revision Status (Approved / Pending / Rejected) */}
          <div className="bg-white rounded-2xl p-3 border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Procedure Live Dropdown Button */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (procedureMainSection !== 'audit') {
                      setProcedureMainSection('audit');
                      setProcedureLiveMenuOpen(false);
                    } else {
                      setProcedureLiveMenuOpen((prev) => !prev);
                    }
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${procedureMainSection === 'audit'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>Procedure Live</span>
                    {procedureMainSection === 'audit' && procedureSubView === 'live' && (
                      <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span>
                    )}
                    {procedureMainSection === 'audit' && procedureSubView === 'old' && (
                      <span>— Old Procedures</span>
                    )}
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                {procedureLiveMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-48 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        setProcedureMainSection('audit');
                        setProcedureSubView('live');
                        setProcedureLiveMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${procedureMainSection === 'audit' && procedureSubView === 'live'
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span className="inline-flex items-center gap-1.5"><span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span><span>Live (Default)</span></span>
                      {procedureMainSection === 'audit' && procedureSubView === 'live' && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProcedureMainSection('audit');
                        setProcedureSubView('old');
                        setProcedureLiveMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${procedureMainSection === 'audit' && procedureSubView === 'old'
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span>Old Procedures</span>
                      {procedureMainSection === 'audit' && procedureSubView === 'old' && <Check className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              {/* Revision Status Button */}
              <button
                type="button"
                onClick={() => {
                  setProcedureMainSection('revision');
                  setProcedureLiveMenuOpen(false);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${procedureMainSection === 'revision'
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                <span>Revision Status</span>
              </button>
            </div>
          </div>

          {/* Revision Status 3 Sub-Pages: Approved | Pending | Rejected */}
          {procedureMainSection === 'revision' && (
            <div className="bg-white rounded-2xl p-2 border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.02)]">
              {[
                { id: 'approved', label: 'Approved', status: 'Approved' },
                { id: 'pending', label: 'Pending', status: 'Pending' },
                { id: 'rejected', label: 'Rejected', status: 'Rejected' },
              ].map((st) => {
                const count = procedureRevisions.filter(
                  (r) => (r.unit || 'Bawal') === selectedUnit && r.status === st.status
                ).length;
                const active = revisionStatusTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setRevisionStatusTab(st.id)}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    <span>{st.label}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* View 1: Live (Default) - Folder/Table Structure */}
          {procedureMainSection === 'audit' && procedureSubView === 'live' && (() => {
            const liveProcDoc = getSingleProcedureDoc();
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Procedure Document</th>
                        <th className="py-3.5 px-4">Reference</th>
                        <th className="py-3.5 px-4">Revision Date</th>
                        <th className="py-3.5 px-4">Unit</th>
                        <th className="py-3.5 px-4 text-center">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      <tr
                        onClick={handleOpenSingleProcedure}
                        className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-400">
                          1
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                              <FileSpreadsheet className="h-4.5 w-4.5" />
                            </span>
                            <div className="min-w-0">
                              <span className="block font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                {liveProcDoc.title}
                              </span>
                              <span className="block text-xs text-slate-400 truncate max-w-md">
                                {liveProcDoc.description}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                          {liveProcDoc.code || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500">
                          {liveProcDoc.revDate || 'Current'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {liveProcDoc.unit || selectedUnit}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Standard
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* View 2: Old Procedures */}
          {procedureMainSection === 'audit' && procedureSubView === 'old' && (() => {
            const unitOldProcs = oldProcedures.filter((item) => (item.unit || 'Bawal') === selectedUnit);
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Document Title</th>
                        <th className="py-3.5 px-4">Code</th>
                        <th className="py-3.5 px-4">Approved By</th>
                        <th className="py-3.5 px-4">Archived Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      {unitOldProcs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400 text-sm">
                            No old procedures archived yet for {selectedUnit}.
                          </td>
                        </tr>
                      ) : (
                        unitOldProcs.map((item, idx) => {
                          const openOldProcedure = () => {
                            const snapDoc = {
                              ...getSingleProcedureDoc(),
                              id: item.id,
                              title: item.title,
                              isOldProcedure: true,
                              dynamicRevisionsSnapshot: item.dynamicRevisionsSnapshot || [],
                            };
                            try { localStorage.setItem(`process_audit_doc_v3_${snapDoc.id}`, JSON.stringify(item.valuesSnapshot || {})); } catch { }
                            setActiveDoc(snapDoc);
                          };
                          return (
                            <tr
                              key={item.id}
                              onClick={openOldProcedure}
                              className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4 font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                                {item.title}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{item.code}</td>
                              <td className="py-3 px-4 text-slate-700 font-medium">{item.approvedBy || '-'}</td>
                              <td className="py-3 px-4 text-slate-500 text-xs">{item.archivedAt}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* View 3: Revision Status (Approved / Pending / Rejected) */}
          {procedureMainSection === 'revision' && (() => {
            const targetStatus =
              revisionStatusTab === 'approved'
                ? 'Approved'
                : revisionStatusTab === 'pending'
                  ? 'Pending'
                  : 'Rejected';
            const filteredRevs = procedureRevisions.filter(
              (r) => (r.unit || 'Bawal') === selectedUnit && r.status === targetStatus
            );
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Document</th>
                        <th className="py-3.5 px-4">Submitted By</th>
                        <th className="py-3.5 px-4">Submitted At</th>
                        <th className="py-3.5 px-4">Assigned Approver</th>
                        <th className="py-3.5 px-4">
                          {targetStatus === 'Rejected' ? 'Rejection Reason' : 'Approved / Reviewed By'}
                        </th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      {filteredRevs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                            No {targetStatus.toLowerCase()} procedure revisions found for {selectedUnit}.
                          </td>
                        </tr>
                      ) : (
                        filteredRevs.map((rev, idx) => {
                          const openRevisionSnapshot = () => {
                            const combinedDynRevs = [
                              ...(rev.dynamicRevisionsSnapshot || []),
                              ...(rev.status === 'Pending' && rev.pendingRevisionRecord ? [rev.pendingRevisionRecord] : []),
                            ];
                            const snapDoc = {
                              ...getSingleProcedureDoc(),
                              id: rev.id,
                              title: rev.title,
                              isRevisionSnapshot: true,
                              revisionStatus: rev.status,
                              revisionRecord: rev,
                              dynamicRevisionsSnapshot: combinedDynRevs,
                            };
                            try { localStorage.setItem(`process_audit_doc_v3_${snapDoc.id}`, JSON.stringify(rev.valuesSnapshot || {})); } catch { }
                            setActiveDoc(snapDoc);
                          };
                          return (
                            <tr
                              key={rev.id}
                              onClick={openRevisionSnapshot}
                              className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">{rev.title}</div>
                                <div className="text-xs text-slate-500">{rev.code}</div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">{rev.submittedBy || '-'}</td>
                              <td className="py-3 px-4 text-slate-500 text-xs">{rev.submittedAt || '-'}</td>
                              <td className="py-3 px-4 text-slate-700">{rev.assignedApprover || '-'}</td>
                              <td className="py-3 px-4 text-slate-700">
                                {targetStatus === 'Rejected'
                                  ? rev.rejectionReason || '-'
                                  : rev.approvedByName || '-'}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${rev.status === 'Approved'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : rev.status === 'Pending'
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                >
                                  {rev.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      ) : activeTab === 'auditer-list' ? (
        <div className="space-y-4">
          {/* Auditor List Page Structure: Auditor List Live (Live (Default) / Old Auditor Lists) & Revision Status (Approved / Pending / Rejected) */}
          <div className="bg-white rounded-2xl p-3 border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (auditorMainSection !== 'audit') {
                      setAuditorMainSection('audit');
                      setAuditorLiveMenuOpen(false);
                    } else {
                      setAuditorLiveMenuOpen((prev) => !prev);
                    }
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${auditorMainSection === 'audit'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>Auditor List Live</span>
                    {auditorMainSection === 'audit' && auditorSubView === 'live' && (
                      <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span>
                    )}
                    {auditorMainSection === 'audit' && auditorSubView === 'old' && (
                      <span>— Old Auditor Lists</span>
                    )}
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                {auditorLiveMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        setAuditorMainSection('audit');
                        setAuditorSubView('live');
                        setAuditorLiveMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorMainSection === 'audit' && auditorSubView === 'live'
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span className="inline-flex items-center gap-1.5"><span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span><span>Live (Default)</span></span>
                      {auditorMainSection === 'audit' && auditorSubView === 'live' && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuditorMainSection('audit');
                        setAuditorSubView('old');
                        setAuditorLiveMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorMainSection === 'audit' && auditorSubView === 'old'
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span>Old Auditor Lists</span>
                      {auditorMainSection === 'audit' && auditorSubView === 'old' && <Check className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAuditorMainSection('revision');
                  setAuditorLiveMenuOpen(false);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${auditorMainSection === 'revision'
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                <span>Revision Status</span>
              </button>
            </div>
          </div>

          {auditorMainSection === 'revision' && (
            <div className="bg-white rounded-2xl p-2 border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.02)]">
              {[
                { id: 'approved', label: 'Approved', status: 'Approved' },
                { id: 'pending', label: 'Pending', status: 'Pending' },
                { id: 'rejected', label: 'Rejected', status: 'Rejected' },
              ].map((st) => {
                const count = auditorRevisions.filter(
                  (r) => (r.unit || 'Bawal') === selectedUnit && r.status === st.status
                ).length;
                const active = auditorRevisionStatusTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setAuditorRevisionStatusTab(st.id)}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    <span>{st.label}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* View 1: Live (Default) */}
          {auditorMainSection === 'audit' && auditorSubView === 'live' && (() => {
            const liveAuditorDoc = getSingleAuditorListDoc();
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Auditor Directory</th>
                        <th className="py-3.5 px-4">Reference</th>
                        <th className="py-3.5 px-4">Revision Date</th>
                        <th className="py-3.5 px-4">Unit</th>
                        <th className="py-3.5 px-4 text-center">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      <tr
                        onClick={handleOpenSingleAuditorList}
                        className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-400">1</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                              <FileSpreadsheet className="h-4.5 w-4.5" />
                            </span>
                            <div className="min-w-0">
                              <span className="block font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                {liveAuditorDoc.title}
                              </span>
                              <span className="block text-xs text-slate-400 truncate max-w-md">
                                {liveAuditorDoc.description}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">{liveAuditorDoc.code || '—'}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-500">{liveAuditorDoc.revDate || 'Current'}</td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {liveAuditorDoc.unit || selectedUnit}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Standard
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* View 2: Old Auditor Lists */}
          {auditorMainSection === 'audit' && auditorSubView === 'old' && (() => {
            const unitOldLists = oldAuditorLists.filter((item) => (item.unit || 'Bawal') === selectedUnit);
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Document Title</th>
                        <th className="py-3.5 px-4">Code</th>
                        <th className="py-3.5 px-4">Approved By</th>
                        <th className="py-3.5 px-4">Archived Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      {unitOldLists.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400 text-sm">
                            No old auditor lists archived yet for {selectedUnit}.
                          </td>
                        </tr>
                      ) : (
                        unitOldLists.map((item, idx) => {
                          const openOldAuditorList = () => {
                            const snapDoc = {
                              ...getSingleAuditorListDoc(),
                              id: item.id,
                              title: item.title,
                              isOldProcedure: true,
                              dynamicRevisionsSnapshot: item.dynamicRevisionsSnapshot || [],
                            };
                            try {
                              localStorage.setItem(`process_audit_doc_v3_${snapDoc.id}`, JSON.stringify(item.valuesSnapshot || {}));
                              if (item.extraRowsSnapshot) {
                                localStorage.setItem(`process_audit_extra_auditors_${snapDoc.id}`, JSON.stringify(item.extraRowsSnapshot));
                              }
                            } catch { }
                            setActiveDoc(snapDoc);
                          };
                          return (
                            <tr
                              key={item.id}
                              onClick={openOldAuditorList}
                              className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4 font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                                {item.title}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{item.code}</td>
                              <td className="py-3 px-4 text-slate-700 font-medium">{item.approvedBy || '-'}</td>
                              <td className="py-3 px-4 text-slate-500 text-xs">{item.archivedAt}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* View 3: Revision Status (Approved / Pending / Rejected) */}
          {auditorMainSection === 'revision' && (() => {
            const targetStatus =
              auditorRevisionStatusTab === 'approved'
                ? 'Approved'
                : auditorRevisionStatusTab === 'pending'
                  ? 'Pending'
                  : 'Rejected';
            const filteredRevs = auditorRevisions.filter(
              (r) => (r.unit || 'Bawal') === selectedUnit && r.status === targetStatus
            );
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Document</th>
                        <th className="py-3.5 px-4">Submitted By</th>
                        <th className="py-3.5 px-4">Submitted At</th>
                        <th className="py-3.5 px-4">Assigned Approver</th>
                        <th className="py-3.5 px-4">
                          {targetStatus === 'Rejected' ? 'Rejection Reason' : 'Approved / Reviewed By'}
                        </th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      {filteredRevs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                            No {targetStatus.toLowerCase()} auditor list revisions found for {selectedUnit}.
                          </td>
                        </tr>
                      ) : (
                        filteredRevs.map((rev, idx) => {
                          const openRevisionSnapshot = () => {
                            const combinedDynRevs = [
                              ...(rev.dynamicRevisionsSnapshot || []),
                              ...(rev.status === 'Pending' && rev.pendingRevisionRecord ? [rev.pendingRevisionRecord] : []),
                            ];
                            const snapDoc = {
                              ...getSingleAuditorListDoc(),
                              id: rev.id,
                              title: rev.title,
                              isRevisionSnapshot: true,
                              revisionStatus: rev.status,
                              revisionRecord: rev,
                              dynamicRevisionsSnapshot: combinedDynRevs,
                            };
                            try {
                              localStorage.setItem(`process_audit_doc_v3_${snapDoc.id}`, JSON.stringify(rev.valuesSnapshot || {}));
                              if (rev.extraRowsSnapshot) {
                                localStorage.setItem(`process_audit_extra_auditors_${snapDoc.id}`, JSON.stringify(rev.extraRowsSnapshot));
                              }
                            } catch { }
                            setActiveDoc(snapDoc);
                          };
                          return (
                            <tr
                              key={rev.id}
                              onClick={openRevisionSnapshot}
                              className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">{rev.title}</div>
                                <div className="text-xs text-slate-500">{rev.code}</div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">{rev.submittedBy || '-'}</td>
                              <td className="py-3 px-4 text-slate-500 text-xs">{rev.submittedAt || '-'}</td>
                              <td className="py-3 px-4 text-slate-700">{rev.assignedApprover || '-'}</td>
                              <td className="py-3 px-4 text-slate-700">
                                {targetStatus === 'Rejected'
                                  ? rev.rejectionReason || '-'
                                  : rev.approvedByName || '-'}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${rev.status === 'Approved'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : rev.status === 'Pending'
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                >
                                  {rev.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      ) : activeTab === 'check-sheet' ? (
        <div className="space-y-4">
          {/* Top Page Switcher: Audit Summary | All Sheets */}
          <div className="bg-white rounded-2xl p-3 border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCheckSheetMainPage('summary')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                  checkSheetMainPage === 'summary'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>Audit Summary</span>
              </button>
              <button
                type="button"
                onClick={() => setCheckSheetMainPage('all-sheets')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                  checkSheetMainPage === 'all-sheets'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>All Sheets</span>
              </button>
            </div>

            <div className="flex flex-wrap flex-1 min-w-[260px] items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search check sheets by title, process, or code..."
                  className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl pl-10 pr-14 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportCurrentTab}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold border border-blue-200 transition-colors cursor-pointer shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                <span>Export Excel</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isUnitDefault) {
                    showToast?.('Please select a unit first');
                    return;
                  }
                  handleOpenCreateModal('check-sheet');
                }}
                className="flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-xs font-semibold shadow-md bg-[#2563EB] hover:bg-blue-700 shadow-blue-500/20 transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Check Sheet</span>
              </button>
            </div>

            {checkSheetMainPage === 'summary' && (
              <button
                type="button"
                onClick={() => {
                  setIsProcessWiseDropdownOpen(false);
                  setProcessWiseDropdownSearch('');
                  setNewSummaryForm({
                    selectedTemplateId: '',
                    title: '',
                    code: '',
                    department: userLoginDepartment || '',
                    revNo: 'Rev.No 01',
                  });
                  setIsCreateSummaryModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Sheet</span>
              </button>
            )}
          </div>

          {checkSheetMainPage === 'summary' ? (
            <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[850px]">
                  <thead>
                    <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                      <th className="py-3.5 px-4 text-center w-14">S.No</th>
                      <th className="py-3.5 px-4">Check Sheet / Process Name</th>
                      <th className="py-3.5 px-4">Reference</th>
                      <th className="py-3.5 px-4">Rev. No</th>
                      <th className="py-3.5 px-4">Department</th>
                      <th className="py-3.5 px-4 text-center">Checkpoints</th>
                      <th className="py-3.5 px-4">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5] text-sm">
                    {(() => {
                      const filteredSummarySheets = customAuditSummarySheets.filter((sheet) => {
                        const q = searchQuery.trim().toLowerCase();
                        if (!q) return true;
                        return [sheet.title, sheet.code, sheet.department, sheet.processName]
                          .filter(Boolean)
                          .some((v) => String(v).toLowerCase().includes(q));
                      });
                      if (filteredSummarySheets.length === 0) {
                        return (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                              No Audit Summary sheets created yet. Click &quot;+ Create Sheet&quot; above to select a Process Wise Sheet and create one.
                            </td>
                          </tr>
                        );
                      }
                      return filteredSummarySheets.map((sheet, idx) => (
                        <tr
                          key={sheet.id}
                          onClick={() =>
                            setActiveDoc({
                              ...sheet,
                              folderId: 'check-sheet',
                              formKey: 'Process Audit Check Sheet',
                              unit: selectedUnit || 'Bawal',
                            })
                          }
                          className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                <FileSpreadsheet className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                  {sheet.title}
                                </div>
                                {sheet.isCustom && (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                                    Custom Sheet
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{sheet.code}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{sheet.revNo || '-'}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">{sheet.department || '-'}</td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                              {Array.isArray(sheet.checkpoints) ? sheet.checkpoints.length : 0}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">{selectedUnit || 'Bawal'}</td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* All Sheets Sub-Pages: Process Wise Sheet | Revision */}
              <div className="bg-white rounded-2xl p-2 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 max-w-full">
                <button
                  type="button"
                  onClick={() => setAllSheetsSubPage('process-wise')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    allSheetsSubPage === 'process-wise'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span>Process Wise Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAllSheetsSubPage('revision')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    allSheetsSubPage === 'revision'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span>Revision</span>
                </button>
              </div>

              {allSheetsSubPage === 'process-wise' ? (
                <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[850px]">
                      <thead>
                        <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                          <th className="py-3.5 px-4 text-center w-14">S.No</th>
                          <th className="py-3.5 px-4">Check Sheet / Process Name</th>
                          <th className="py-3.5 px-4">Reference</th>
                          <th className="py-3.5 px-4">Rev. No</th>
                          <th className="py-3.5 px-4">Department</th>
                          <th className="py-3.5 px-4 text-center">Checkpoints</th>
                          <th className="py-3.5 px-4">Unit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F5] text-sm">
                        {(() => {
                          const filteredProcessWise = auditSummaryChecksheets.filter((sheet) => {
                            const q = searchQuery.trim().toLowerCase();
                            if (!q) return true;
                            return [sheet.title, sheet.code, sheet.department, sheet.processName]
                              .filter(Boolean)
                              .some((v) => String(v).toLowerCase().includes(q));
                          });
                          if (filteredProcessWise.length === 0) {
                            return (
                              <tr>
                                <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                                  No Process Wise check sheets found for {selectedUnit}.
                                </td>
                              </tr>
                            );
                          }
                          return filteredProcessWise.map((sheet, idx) => (
                            <tr
                              key={sheet.id}
                              onClick={() =>
                                setActiveDoc({
                                  ...sheet,
                                  folderId: 'check-sheet',
                                  formKey: 'Process Audit Check Sheet',
                                  unit: selectedUnit || 'Bawal',
                                })
                              }
                              className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                            >
                              <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                    <FileSpreadsheet className="w-4 h-4" />
                                  </div>
                                  <div className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                    {sheet.title}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{sheet.code || '-'}</td>
                              <td className="py-3.5 px-4 text-xs text-slate-600">{sheet.revNo || '-'}</td>
                              <td className="py-3.5 px-4 text-xs text-slate-700">{sheet.department || '-'}</td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                                  {Array.isArray(sheet.checkpoints) ? sheet.checkpoints.length : 0}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">{selectedUnit || 'Bawal'}</td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Revision 3 Status Sub-Tabs: Approved | Pending | Rejected */}
                  <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2.5 border border-[#ECEFF3]">
                    {[
                      { id: 'approved', label: 'Approved', status: 'Approved', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
                      { id: 'pending', label: 'Pending', status: 'Pending', activeClass: 'bg-amber-500 text-white border-amber-500' },
                      { id: 'rejected', label: 'Rejected', status: 'Rejected', activeClass: 'bg-rose-600 text-white border-rose-600' },
                    ].map((st) => {
                      const count = checkSheetRevisions.filter(
                        (r) => (!selectedUnit || r.unit === selectedUnit) && r.status === st.status
                      ).length;
                      const active = checkSheetRevisionStatusTab === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setCheckSheetRevisionStatusTab(st.id)}
                          className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                            active ? st.activeClass : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{st.label}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const targetStatus =
                      checkSheetRevisionStatusTab === 'approved'
                        ? 'Approved'
                        : checkSheetRevisionStatusTab === 'pending'
                          ? 'Pending'
                          : 'Rejected';
                    const filteredRevs = checkSheetRevisions.filter(
                      (r) => (!selectedUnit || r.unit === selectedUnit) && r.status === targetStatus
                    );
                    return (
                      <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                        <div className="w-full overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[850px]">
                            <thead>
                              <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                                <th className="py-3.5 px-4 text-center w-14">S.No</th>
                                <th className="py-3.5 px-4">Check Sheet Title</th>
                                <th className="py-3.5 px-4">Reference</th>
                                <th className="py-3.5 px-4">Submitted By</th>
                                <th className="py-3.5 px-4">Submitted At</th>
                                <th className="py-3.5 px-4">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F3F5] text-sm">
                              {filteredRevs.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                                    No {targetStatus.toLowerCase()} check sheet revisions found for {selectedUnit}.
                                  </td>
                                </tr>
                              ) : (
                                filteredRevs.map((rev, idx) => (
                                  <tr key={rev.id} className="hover:bg-[#F8FAFC] transition-colors">
                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                                    <td className="py-3.5 px-4 font-bold text-slate-800">{rev.title || '-'}</td>
                                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{rev.code || '-'}</td>
                                    <td className="py-3.5 px-4 text-slate-700">{rev.submittedBy || '-'}</td>
                                    <td className="py-3.5 px-4 text-xs text-slate-500">{rev.submittedAt || '-'}</td>
                                    <td className="py-3.5 px-4">
                                      <span
                                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                          rev.status === 'Approved'
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : rev.status === 'Pending'
                                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                                        }`}
                                      >
                                        {rev.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Create Audit Summary Sheet Modal */}
          {isCreateSummaryModalOpen && (
            <div
              className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setIsProcessWiseDropdownOpen(false);
                  setIsCreateSummaryModalOpen(false);
                }
              }}
            >
              <div
                className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-visible"
                onClick={() => {
                  if (isProcessWiseDropdownOpen) setIsProcessWiseDropdownOpen(false);
                }}
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
                  <h3 className="text-sm font-bold text-slate-900">Create Audit Summary Sheet</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProcessWiseDropdownOpen(false);
                      setIsCreateSummaryModalOpen(false);
                    }}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form onSubmit={handleCreateAuditSummarySheet} className="p-5 space-y-3.5">
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Process Wise Sheet <span className="text-rose-500">*</span>
                    </label>
                    {(() => {
                      const selectedTpl = auditSummaryChecksheets.find(
                        (s) => s.id === newSummaryForm.selectedTemplateId
                      );
                      const q = processWiseDropdownSearch.trim().toLowerCase();
                      const filteredTemplates = auditSummaryChecksheets.filter((s) => {
                        if (!q) return true;
                        return [s.title, s.code, s.department]
                          .filter(Boolean)
                          .some((v) => String(v).toLowerCase().includes(q));
                      });
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => setIsProcessWiseDropdownOpen((o) => !o)}
                            className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                              isProcessWiseDropdownOpen
                                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white'
                                : 'border-slate-300 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                selectedTpl ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'
                              }`}>
                                <FileSpreadsheet className="w-4 h-4" />
                              </span>
                              {selectedTpl ? (
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-slate-800 truncate">
                                    {selectedTpl.title}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 truncate">
                                    {selectedTpl.code}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-sm text-slate-400 truncate">
                                  -- Select Process Wise Sheet --
                                </span>
                              )}
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                                isProcessWiseDropdownOpen ? 'rotate-180 text-blue-600' : ''
                              }`}
                            />
                          </button>

                          {isProcessWiseDropdownOpen && (
                            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                              <div className="p-2 border-b border-slate-100 bg-slate-50/80">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={processWiseDropdownSearch}
                                    onChange={(e) => setProcessWiseDropdownSearch(e.target.value)}
                                    placeholder="Search sheet by name or code..."
                                    autoFocus
                                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                                  />
                                </div>
                              </div>
                              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                {filteredTemplates.length === 0 ? (
                                  <div className="px-3 py-4 text-center text-xs text-slate-400">
                                    No matching Process Wise Sheet found.
                                  </div>
                                ) : (
                                  filteredTemplates.map((sheet) => {
                                    const isSelected = sheet.id === newSummaryForm.selectedTemplateId;
                                    const cpCount = Array.isArray(sheet.checkpoints) ? sheet.checkpoints.length : 0;
                                    return (
                                      <button
                                        key={sheet.id}
                                        type="button"
                                        onClick={() => {
                                          setNewSummaryForm((prev) => ({
                                            ...prev,
                                            selectedTemplateId: sheet.id,
                                            title: sheet.title,
                                            code: sheet.code,
                                            revNo: sheet.revNo || 'Rev.No 01',
                                          }));
                                          setIsProcessWiseDropdownOpen(false);
                                          setProcessWiseDropdownSearch('');
                                        }}
                                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left transition cursor-pointer ${
                                          isSelected
                                            ? 'bg-blue-50/90 hover:bg-blue-50'
                                            : 'hover:bg-slate-50'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                          }`}>
                                            <FileSpreadsheet className="w-3.5 h-3.5" />
                                          </span>
                                          <div className="min-w-0 flex-1">
                                            <div className={`text-xs font-semibold truncate ${
                                              isSelected ? 'text-blue-700' : 'text-slate-800'
                                            }`}>
                                              {sheet.title}
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5">
                                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                {sheet.code}
                                              </span>
                                              <span className="text-[10px] text-slate-400">
                                                {cpCount} checkpoints
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                        {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Process / Sheet Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newSummaryForm.title}
                      onChange={(e) => setNewSummaryForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="Select a Process Wise Sheet above"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Revision No.</label>
                      <input
                        type="text"
                        value={newSummaryForm.revNo}
                        onChange={(e) => setNewSummaryForm((p) => ({ ...p, revNo: e.target.value }))}
                        placeholder="Rev.No 01"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                      <input
                        type="text"
                        value={newSummaryForm.department}
                        onChange={(e) => setNewSummaryForm((p) => ({ ...p, department: e.target.value }))}
                        placeholder="Fetched from login info"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsCreateSummaryModalOpen(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
                    >
                      Save Sheet
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'auditer-plan' ? (
        <AuditorPlan
          initialSubView={auditorPlanView}
          onSubViewChange={setAuditorPlanView}
          initialMainSection={auditorPlanSection}
          initialRevisionStatusTab={auditorPlanRevisionStatusTab}
          unit={selectedUnit}
          documents={documents}
          currentUser={currentAuditUser}
          onOpenDoc={(doc) => setActiveDoc(doc)}
          onCreateDoc={() => handleOpenCreateModal('auditer-plan')}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onExportExcel={handleExportCurrentTab}
          onAddPlan={() => {
            if (isUnitDefault) {
              showToast?.('Please select a unit first');
              return;
            }
            handleOpenCreateModal('auditer-plan');
          }}
          onFormOpenChange={(isOpen) => {
            setIsAuditorPlanFormOpen(isOpen);
            onFormOpenChange?.(isOpen);
          }}
        />
      ) : (
        <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[850px]">
              <thead>
                <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                  <th className="py-3.5 px-4 text-center w-14">S.No</th>
                  <th className="py-3.5 px-4">
                    {activeTab === 'procedure'
                      ? 'Document / Flowchart'
                      : activeTab === 'auditer-list'
                        ? 'Auditor Directory'
                        : activeTab === 'check-sheet'
                          ? 'Document / Check Sheet'
                          : activeTab === 'pfmea'
                            ? 'PFMEA Document'
                            : activeTab === 'control-plan'
                              ? 'Control Plan Document'
                              : activeTab === 'process-flow-chart'
                                ? 'Process Flow Chart Document'
                                : 'Annual Plan Matrix'}
                  </th>
                  <th className="py-3.5 px-4">Reference</th>
                  <th className="py-3.5 px-4">Revision Date</th>
                  <th className="py-3.5 px-4">Unit</th>
                  <th className="py-3.5 px-4 text-center">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5] text-sm">
                {currentTabDocuments.map((doc, idx) => (
                  <tr
                    key={doc.id}
                    onClick={() => (activeTab === 'pfmea' ? setActivePfmeaDoc(doc) : activeTab === 'control-plan' ? setActiveControlPlanDoc(doc) : activeTab === 'process-flow-chart' ? setActiveProcessFlowChartDoc(doc) : setActiveDoc(doc))}
                    className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                          <FileSpreadsheet className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <span className="block font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                            {doc.title}
                          </span>
                          <span className="block text-xs text-slate-400 truncate max-w-md">
                            {doc.description}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                      {doc.code || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {doc.revDate || 'Current'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {doc.unit || selectedUnit}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${doc.isDefault
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                      >
                        {doc.isDefault ? 'Standard' : 'Custom'}
                      </span>
                    </td>
                  </tr>
                ))}
                {currentTabDocuments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                      No documents found for {selectedUnit}. Click "+ Add" above to create one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create PFMEA Modal */}
      <CreatePfmeaModal
        isOpen={isCreatePfmeaModalOpen}
        onClose={() => setIsCreatePfmeaModalOpen(false)}
        currentUnit={selectedUnit}
        onCreate={(newDoc) => {
          setPfmeaDocs((prev) => [newDoc, ...prev]);
          setIsCreatePfmeaModalOpen(false);
          setActivePfmeaDoc(newDoc);
          showToast?.(`Created ${newDoc.title}`);
        }}
      />

      {/* Create Control Plan Modal */}
      <CreateControlPlanModal
        isOpen={isCreateControlPlanModalOpen}
        onClose={() => setIsCreateControlPlanModalOpen(false)}
        currentUnit={selectedUnit}
        onCreate={(newDoc) => {
          setControlPlanDocs((prev) => [newDoc, ...prev]);
          setIsCreateControlPlanModalOpen(false);
          setActiveControlPlanDoc(newDoc);
          showToast?.(`Created ${newDoc.title}`);
        }}
      />

      {/* Create Process Flow Chart Modal */}
      <CreateProcessFlowChartModal
        isOpen={isCreateProcessFlowChartModalOpen}
        onClose={() => setIsCreateProcessFlowChartModalOpen(false)}
        currentUnit={selectedUnit}
        onCreate={(newDoc) => {
          setProcessFlowChartDocs((prev) => [newDoc, ...prev]);
          setIsCreateProcessFlowChartModalOpen(false);
          setActiveProcessFlowChartDoc(newDoc);
          showToast?.(`Created ${newDoc.title}`);
        }}
      />

      {/* Create Plan / Document Modal */}
      <CreatePlanModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        folderId={createFolderId}
        defaultUnit={selectedUnit || 'Bawal'}
        onConfirm={handleCreateDocument}
      />

      {/* Procedure Rejection Reason Modal */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Reject Procedure</h3>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectProcedure} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rejection Reason (will be placed in Approved By / Reason cell)
                </label>
                <textarea
                  rows={3}
                  value={rejectReasonText}
                  onChange={(e) => setRejectReasonText(e.target.value)}
                  placeholder="Enter reason for rejection..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  required
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
