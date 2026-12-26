import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, RefreshCw, Activity, Cpu, Award, ArrowLeft, Maximize2, X, Clock } from 'lucide-react';
import { MACHINE_MODEL_MAP } from '../../utils/machineModels';
import {
  buildMachineStatusMap,
  extractMachineNumber,
  fetchCcProcessSummary,
  fetchCncDailyProduction,
  fetchCncHourlyProduction,
  fetchMachineSettings,
  fetchMachinesSnapshot,
  getCurrentProductionDate,
  getCurrentShiftId,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';
import { NativeBarChart, NativeGroupedBarChart } from './InteractiveBarChart';

const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253', 'JAM']);

const CONNECTED_CNC_MACHINES = Object.entries(MACHINE_MODEL_MAP)
  .filter(([, model]) => CONNECTED_MODELS.has(model))
  .map(([numStr, model]) => {
    const num = Number(numStr);
    return {
      num,
      label: `C&C ${String(num).padStart(2, '0')}`,
      model,
      subLabel: `(${model.replace(/_/g, ' ')})`,
    };
  })
  .sort((a, b) => a.num - b.num);

const ALL_CNC_MACHINES = Object.entries(MACHINE_MODEL_MAP)
  .map(([numStr, model]) => {
    const num = Number(numStr);
    return {
      num,
      label: `C&C ${String(num).padStart(2, '0')}`,
      model,
      subLabel: `(${model.replace(/_/g, ' ')})`,
    };
  })
  .sort((a, b) => a.num - b.num);

const SHIFT_OPTIONS = [
  { id: 'ALL', label: 'All Shifts' },
  { id: 'A', label: 'Shift A' },
  { id: 'B', label: 'Shift B' },
  { id: 'C', label: 'Shift C' },
];

const HOURLY_SHIFT_GROUPS = [
  { key: 'shiftA', targetKey: 'targetA', shiftId: 'A', shortLabel: 'A', label: 'Shift A', color: '#2563eb' },
  { key: 'shiftB', targetKey: 'targetB', shiftId: 'B', shortLabel: 'B', label: 'Shift B', color: '#059669' },
  { key: 'shiftC', targetKey: 'targetC', shiftId: 'C', shortLabel: 'C', label: 'Shift C', color: '#d97706' },
];

const FALLBACK_DEFAULT_TARGETS = {
  A: Math.round(1350 * 7.67),
  B: Math.round(1350 * 7.67),
  C: Math.round(1350 * 6.5),
  total: Math.round(1350 * (7.67 + 7.67 + 6.5)),
};

const DEFAULT_SHIFT_BREAKUP = {
  A: ['06:00 - 07:00', '07:00 - 08:00', '08:00 - 09:00', '09:00 - 10:00', '10:00 - 11:00', '11:00 - 12:00', '12:00 - 13:00', '13:00 - 14:30'],
  B: ['14:30 - 15:30', '15:30 - 16:30', '16:30 - 17:30', '17:30 - 18:30', '18:30 - 19:30', '19:30 - 20:30', '20:30 - 21:30', '21:30 - 23:00'],
  C: ['23:00 - 00:00', '00:00 - 01:00', '01:00 - 02:00', '02:00 - 03:00', '03:00 - 04:00', '04:00 - 05:00', '05:00 - 06:00', ''],
};

const HOUR_KEYS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'];
const HOUR_ORDS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export default function CncDailyProductionGraph({
  externalFullScreen,
  onExternalFullScreenChange,
} = {}) {
  const currentProdDate = getCurrentProductionDate();

  // Top Global Filters
  const [selectedDate, setSelectedDate] = useState(currentProdDate);
  const [selectedShift, setSelectedShift] = useState('ALL');
  const [onlyG448, setOnlyG448] = useState(false);

  // Hourly Section's Own Shift Filter (defaults to current time's shift on load/refresh)
  const [hourlySectionShift, setHourlySectionShift] = useState(() => getCurrentShiftId());

  // Data States
  const [dbMachines, setDbMachines] = useState([]);
  const [defaultTargets, setDefaultTargets] = useState(FALLBACK_DEFAULT_TARGETS);
  const [hourlyApiRows, setHourlyApiRows] = useState([]);
  const [globalShiftConfig, setGlobalShiftConfig] = useState(null);
  const [liveRecords, setLiveRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fullscreen state
  const [internalFullScreen, setInternalFullScreen] = useState(false);
  const isFullScreen = externalFullScreen ?? internalFullScreen;
  const setIsFullScreen = useCallback(
    (next) => {
      setInternalFullScreen(next);
      if (onExternalFullScreenChange) onExternalFullScreenChange(next);
    },
    [onExternalFullScreenChange]
  );

  // Production Graph Modals (Machine -> Shift -> Hourly)
  const [selectedMachineNum, setSelectedMachineNum] = useState(null);
  const [selectedHourlyShift, setSelectedHourlyShift] = useState(null);
  const [hourlySummary, setHourlySummary] = useState(null);
  const [hourlyBreakupSlots, setHourlyBreakupSlots] = useState(null);
  const [hourlyLoading, setHourlyLoading] = useState(false);

  // Hourly Section Modal (Hour Bar -> Machine-wise Production for that Hour)
  const [selectedHourDrilldown, setSelectedHourDrilldown] = useState(null); // { hourKey, shortHour, slotTime, shiftId }

  // CFA Graph Modals (Machine -> Shift -> Hourly)
  const [selectedCfmMachineNum, setSelectedCfmMachineNum] = useState(null);
  const [selectedCfmHourlyShift, setSelectedCfmHourlyShift] = useState(null);
  const [cfmHourlySummary, setCfmHourlySummary] = useState(null);
  const [cfmHourlyBreakupSlots, setCfmHourlyBreakupSlots] = useState(null);
  const [cfmHourlyLoading, setCfmHourlyLoading] = useState(false);

  const isToday = selectedDate === currentProdDate;

  const loadAllDashboardData = useCallback(async (dateStr) => {
    setLoading(true);
    setError('');
    try {
      const [dailyRes, hourlyRes] = await Promise.all([
        fetchCncDailyProduction(dateStr),
        fetchCncHourlyProduction(dateStr).catch(() => null),
      ]);
      setDbMachines(Array.isArray(dailyRes?.machines) ? dailyRes.machines : []);
      if (dailyRes?.defaultTargets) {
        setDefaultTargets(dailyRes.defaultTargets);
      }
      let resolvedHourlyRows = Array.isArray(hourlyRes?.rows) ? hourlyRes.rows : null;
      let resolvedShiftCfg = hourlyRes?.globalShiftConfig || null;

      // Fallback if backend hasn't been restarted yet for /cnc-hourly-production
      if (!resolvedHourlyRows) {
        const machineList = (Array.isArray(dailyRes?.machines) ? dailyRes.machines : [])
          .filter((m) => Number(m?.totalProduction || 0) > 0)
          .map((m) => m.machineId);
        const [setRes, ...sumResults] = await Promise.all([
          fetchMachineSettings(dateStr).catch(() => null),
          ...machineList.flatMap((mId) =>
            ['A', 'B', 'C'].map((sid) =>
              fetchCcProcessSummary(mId, dateStr, sid).catch(() => null)
            )
          ),
        ]);
        resolvedShiftCfg = setRes?.globalShiftConfig || null;
        resolvedHourlyRows = sumResults
          .filter((r) => r && r.machineId && r.shiftId && r.hours)
          .map((r) => ({
            machineId: r.machineId,
            shiftId: r.shiftId,
            h1: Number(r.hours.h1 || 0),
            h2: Number(r.hours.h2 || 0),
            h3: Number(r.hours.h3 || 0),
            h4: Number(r.hours.h4 || 0),
            h5: Number(r.hours.h5 || 0),
            h6: Number(r.hours.h6 || 0),
            h7: Number(r.hours.h7 || 0),
            h8: Number(r.hours.h8 || 0),
          }));
      }

      setHourlyApiRows(resolvedHourlyRows);
      setGlobalShiftConfig(resolvedShiftCfg);
    } catch (err) {
      setError(err?.message || 'Failed to load daily production');
      setDbMachines([]);
      setHourlyApiRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllDashboardData(selectedDate);
  }, [selectedDate, loadAllDashboardData]);

  useEffect(() => {
    let active = true;
    fetchMachinesSnapshot()
      .then((records) => {
        if (active && Array.isArray(records)) setLiveRecords(records);
      })
      .catch(() => {});

    const unsubscribe = subscribeMachineStatusStream({
      onData: (records) => {
        if (active) setLiveRecords(records);
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Escape key closes topmost modal first
  useEffect(() => {
    if (!isFullScreen) return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (selectedHourDrilldown) {
        setSelectedHourDrilldown(null);
      } else if (selectedCfmHourlyShift) {
        setSelectedCfmHourlyShift(null);
      } else if (selectedCfmMachineNum !== null) {
        setSelectedCfmMachineNum(null);
      } else if (selectedHourlyShift) {
        setSelectedHourlyShift(null);
      } else if (selectedMachineNum !== null) {
        setSelectedMachineNum(null);
      } else {
        setIsFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isFullScreen,
    selectedHourDrilldown,
    selectedCfmHourlyShift,
    selectedCfmMachineNum,
    selectedHourlyShift,
    selectedMachineNum,
    setIsFullScreen,
  ]);

  const openMachineHourlyBreakup = useCallback(
    (sid, machineLabel) => {
      if (!sid || !machineLabel) return;
      setSelectedHourlyShift(sid);
      setHourlyLoading(true);
      Promise.all([
        fetchCcProcessSummary(machineLabel, selectedDate, sid),
        fetchMachineSettings(selectedDate).catch(() => null),
      ])
        .then(([sumRes, setRes]) => {
          setHourlySummary(sumRes);
          setHourlyBreakupSlots(setRes?.globalShiftConfig?.shiftBreakup?.[sid] || null);
        })
        .catch(() => setHourlySummary(null))
        .finally(() => setHourlyLoading(false));
    },
    [selectedDate]
  );

  const openCfmHourlyBreakup = useCallback(
    (sid, machineLabel) => {
      if (!sid || !machineLabel) return;
      setSelectedCfmHourlyShift(sid);
      setCfmHourlyLoading(true);
      Promise.all([
        fetchCcProcessSummary(machineLabel, selectedDate, sid),
        fetchMachineSettings(selectedDate).catch(() => null),
      ])
        .then(([sumRes, setRes]) => {
          setCfmHourlySummary(sumRes);
          setCfmHourlyBreakupSlots(setRes?.globalShiftConfig?.shiftBreakup?.[sid] || null);
        })
        .catch(() => setCfmHourlySummary(null))
        .finally(() => setCfmHourlyLoading(false));
    },
    [selectedDate]
  );

  // 1. Machine-wise Daily Production Data
  const chartData = useMemo(() => {
    const dbByNum = new Map();
    for (const row of dbMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) dbByNum.set(num, row);
    }
    const liveByNum = buildMachineStatusMap(liveRecords);

    const sourceMachines = onlyG448
      ? CONNECTED_CNC_MACHINES.filter((m) => m.model === 'G_448')
      : CONNECTED_CNC_MACHINES;

    return sourceMachines
      .map((m) => {
        const db = dbByNum.get(m.num);
        const live = liveByNum.get(m.num);

        const shiftA = Math.max(Number(db?.shiftA || 0), isToday ? Number(live?.shifts?.A?.production_count || 0) : 0);
        const shiftB = Math.max(Number(db?.shiftB || 0), isToday ? Number(live?.shifts?.B?.production_count || 0) : 0);
        const shiftC = Math.max(Number(db?.shiftC || 0), isToday ? Number(live?.shifts?.C?.production_count || 0) : 0);
        let total = shiftA + shiftB + shiftC;
        if (total === 0 && isToday && live?.production_count_today) {
          total = Number(live.production_count_today || 0);
        }

        const activeValue =
          selectedShift === 'A'
            ? shiftA
            : selectedShift === 'B'
              ? shiftB
              : selectedShift === 'C'
                ? shiftC
                : total;

        const targetA = Number(db?.targetA || defaultTargets.A);
        const targetB = Number(db?.targetB || defaultTargets.B);
        const targetC = Number(db?.targetC || defaultTargets.C);
        const targetTotal = Number(db?.targetTotal || targetA + targetB + targetC);
        const activeTarget =
          selectedShift === 'A'
            ? targetA
            : selectedShift === 'B'
              ? targetB
              : selectedShift === 'C'
                ? targetC
                : targetTotal;

        return {
          ...m,
          shiftA,
          shiftB,
          shiftC,
          targetA,
          targetB,
          targetC,
          targetTotal,
          total,
          activeValue,
          activeTarget,
          online: Boolean(live && live.status && live.status !== 'OFFLINE'),
        };
      })
      .filter((item) => item.activeValue > 0);
  }, [dbMachines, defaultTargets, liveRecords, isToday, selectedShift, onlyG448]);

  // 2. KPI Stats
  const stats = useMemo(() => {
    let totalProd = 0;
    let totalTarget = 0;
    let onlineCount = 0;
    let topMachine = null;

    for (const item of chartData) {
      totalProd += item.activeValue;
      totalTarget += Number(item.activeTarget || 0);
      if (item.online) onlineCount += 1;
      if (!topMachine || item.activeValue > topMachine.activeValue) {
        topMachine = item;
      }
    }

    return {
      totalProd,
      totalTarget,
      onlineCount,
      totalConnected: chartData.length,
      topMachine: topMachine && topMachine.activeValue > 0 ? topMachine : null,
    };
  }, [chartData]);

  // 3. Hourly Production Data (All Machines Combined, with its own shift filter)
  const { hourlySingleData, hourlyAllShiftsData, hourlyByMachineIndex } = useMemo(() => {
    const allowedNums = new Set(
      (onlyG448 ? CONNECTED_CNC_MACHINES.filter((m) => m.model === 'G_448') : CONNECTED_CNC_MACHINES).map((m) => m.num)
    );

    // Map `${num}|${shiftId}` -> { h1..h8 }
    const byMachineShift = new Map();
    for (const row of hourlyApiRows) {
      const num = extractMachineNumber(row?.machineId);
      if (num === null || !allowedNums.has(num)) continue;
      const sid = String(row?.shiftId || '').toUpperCase();
      if (!sid) continue;
      byMachineShift.set(`${num}|${sid}`, row);
    }

    const dbByNum = new Map();
    for (const row of dbMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) dbByNum.set(num, row);
    }

    const getMachineShiftHourlyTarget = (num, sid) => {
      const db = dbByNum.get(num);
      const hasVal = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));
      if (sid === 'A') {
        if (hasVal(db?.targetJphA)) return Math.round(Number(db.targetJphA));
        const hrs = Number(globalShiftConfig?.workingHoursA) || 7.67;
        return Math.round(Number(db?.targetA ?? defaultTargets.A) / hrs);
      }
      if (sid === 'B') {
        if (hasVal(db?.targetJphB)) return Math.round(Number(db.targetJphB));
        const hrs = Number(globalShiftConfig?.workingHoursB) || 7.67;
        return Math.round(Number(db?.targetB ?? defaultTargets.B) / hrs);
      }
      if (hasVal(db?.targetJphC)) return Math.round(Number(db.targetJphC));
      const hrs = Number(globalShiftConfig?.workingHoursC) || 6.5;
      return Math.round(Number(db?.targetC ?? defaultTargets.C) / hrs);
    };

    const getShiftHourlyTargetSum = (sid) => {
      const activeNums = [];
      for (const num of allowedNums) {
        const db = dbByNum.get(num);
        const shiftProd =
          sid === 'A'
            ? Number(db?.shiftA || 0)
            : sid === 'B'
              ? Number(db?.shiftB || 0)
              : Number(db?.shiftC || 0);
        const hRow = byMachineShift.get(`${num}|${sid}`);
        const hourlySum = hRow
          ? HOUR_KEYS.reduce((acc, hk) => acc + Number(hRow[hk] || 0), 0)
          : 0;
        if (shiftProd > 0 || hourlySum > 0) {
          activeNums.push(num);
        }
      }
      const targetNums = activeNums.length > 0 ? activeNums : Array.from(allowedNums);
      return targetNums.reduce((sum, num) => sum + getMachineShiftHourlyTarget(num, sid), 0);
    };

    const totalHourlyTargetByShift = {
      A: getShiftHourlyTargetSum('A'),
      B: getShiftHourlyTargetSum('B'),
      C: getShiftHourlyTargetSum('C'),
    };

    const shiftSlotsMap = {
      A: globalShiftConfig?.shiftBreakup?.A || DEFAULT_SHIFT_BREAKUP.A,
      B: globalShiftConfig?.shiftBreakup?.B || DEFAULT_SHIFT_BREAKUP.B,
      C: globalShiftConfig?.shiftBreakup?.C || DEFAULT_SHIFT_BREAKUP.C,
    };

    const allData = HOUR_KEYS.map((hk, idx) => {
      let sumA = 0;
      let sumB = 0;
      let sumC = 0;
      for (const num of allowedNums) {
        sumA += Number(byMachineShift.get(`${num}|A`)?.[hk] || 0);
        sumB += Number(byMachineShift.get(`${num}|B`)?.[hk] || 0);
        sumC += Number(byMachineShift.get(`${num}|C`)?.[hk] || 0);
      }
      const hasSlotA = Boolean(String(shiftSlotsMap.A[idx] || '').trim());
      const hasSlotB = Boolean(String(shiftSlotsMap.B[idx] || '').trim());
      const hasSlotC = Boolean(String(shiftSlotsMap.C[idx] || '').trim());
      return {
        hourKey: hk,
        shortHour: `${HOUR_ORDS[idx]} Hr`,
        slotLabel: '',
        shiftA: sumA,
        shiftB: sumB,
        shiftC: sumC,
        targetA: hasSlotA ? totalHourlyTargetByShift.A : 0,
        targetB: hasSlotB ? totalHourlyTargetByShift.B : 0,
        targetC: hasSlotC ? totalHourlyTargetByShift.C : 0,
      };
    });

    const activeShiftId = hourlySectionShift === 'ALL' ? 'A' : hourlySectionShift;
    const slots = shiftSlotsMap[activeShiftId] || [];
    const singleData = HOUR_KEYS.map((hk, idx) => {
      const slot = String(slots[idx] || '').trim();
      const row = allData[idx];
      const val =
        activeShiftId === 'A'
          ? row.shiftA
          : activeShiftId === 'B'
            ? row.shiftB
            : row.shiftC;
      return {
        hourKey: hk,
        shiftId: activeShiftId,
        label: `${HOUR_ORDS[idx]} Hr`,
        subLabel: slot ? `(${slot})` : '',
        slotTime: slot,
        activeValue: val,
        activeTarget: slot ? totalHourlyTargetByShift[activeShiftId] : 0,
      };
    });

    return {
      hourlySingleData: singleData,
      hourlyAllShiftsData: allData,
      hourlyByMachineIndex: byMachineShift,
    };
  }, [hourlyApiRows, dbMachines, defaultTargets, globalShiftConfig, onlyG448, hourlySectionShift]);

  // Machine-wise breakdown for the clicked Hour Bar in Hourly Section
  const hourDrilldownMachines = useMemo(() => {
    if (!selectedHourDrilldown) return [];
    const { hourKey, shiftId } = selectedHourDrilldown;
    const dbByNum = new Map();
    for (const row of dbMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) dbByNum.set(num, row);
    }
    const shiftWorkingHrs =
      shiftId === 'A'
        ? Number(globalShiftConfig?.workingHoursA) || 7.67
        : shiftId === 'B'
          ? Number(globalShiftConfig?.workingHoursB) || 7.67
          : Number(globalShiftConfig?.workingHoursC) || 6.5;
    const sourceMachines = onlyG448
      ? CONNECTED_CNC_MACHINES.filter((m) => m.model === 'G_448')
      : CONNECTED_CNC_MACHINES;

    return sourceMachines
      .map((m) => {
        const row = hourlyByMachineIndex.get(`${m.num}|${shiftId}`);
        const val = Number(row?.[hourKey] || 0);
        const db = dbByNum.get(m.num);
        const directJph =
          shiftId === 'A'
            ? db?.targetJphA
            : shiftId === 'B'
              ? db?.targetJphB
              : db?.targetJphC;
        const shiftTarget =
          shiftId === 'A'
            ? Number(db?.targetA ?? defaultTargets.A)
            : shiftId === 'B'
              ? Number(db?.targetB ?? defaultTargets.B)
              : Number(db?.targetC ?? defaultTargets.C);
        const hasDirectJph = directJph !== null && directJph !== undefined && Number.isFinite(Number(directJph));
        const hourlyTarget = hasDirectJph ? Math.round(Number(directJph)) : Math.round(shiftTarget / shiftWorkingHrs);
        return {
          ...m,
          activeValue: val,
          activeTarget: hourlyTarget,
        };
      })
      .filter((m) => m.activeValue > 0);
  }, [selectedHourDrilldown, onlyG448, hourlyByMachineIndex, dbMachines, defaultTargets, globalShiftConfig]);

  // 4. CFA Graph Data (uses top filters only: G448, Shifts, Date)
  const cfmChartData = useMemo(() => {
    const dbByNum = new Map();
    for (const row of dbMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) dbByNum.set(num, row);
    }
    const liveByNum = buildMachineStatusMap(liveRecords);

    const sourceMachines = onlyG448
      ? ALL_CNC_MACHINES.filter((m) => m.model === 'G_448')
      : ALL_CNC_MACHINES;

    return sourceMachines
      .map((m) => {
        const db = dbByNum.get(m.num);
        const live = liveByNum.get(m.num);

        const cfmRA = Math.max(Number(db?.cfmRA || 0), isToday ? Number(live?.shifts?.A?.cfm_error_r || 0) : 0);
        const cfmFA = Math.max(Number(db?.cfmFA || 0), isToday ? Number(live?.shifts?.A?.cfm_error_f || 0) : 0);
        const cfmRB = Math.max(Number(db?.cfmRB || 0), isToday ? Number(live?.shifts?.B?.cfm_error_r || 0) : 0);
        const cfmFB = Math.max(Number(db?.cfmFB || 0), isToday ? Number(live?.shifts?.B?.cfm_error_f || 0) : 0);
        const cfmRC = Math.max(Number(db?.cfmRC || 0), isToday ? Number(live?.shifts?.C?.cfm_error_r || 0) : 0);
        const cfmFC = Math.max(Number(db?.cfmFC || 0), isToday ? Number(live?.shifts?.C?.cfm_error_f || 0) : 0);

        let cfmR =
          selectedShift === 'A'
            ? cfmRA
            : selectedShift === 'B'
              ? cfmRB
              : selectedShift === 'C'
                ? cfmRC
                : cfmRA + cfmRB + cfmRC;
        let cfmF =
          selectedShift === 'A'
            ? cfmFA
            : selectedShift === 'B'
              ? cfmFB
              : selectedShift === 'C'
                ? cfmFC
                : cfmFA + cfmFB + cfmFC;

        if (selectedShift === 'ALL' && isToday) {
          cfmR = Math.max(cfmR, Number(live?.cfm_r?.error_count || 0));
          cfmF = Math.max(cfmF, Number(live?.cfm_f?.error_count || 0));
        }

        const cfmTotal = cfmR + cfmF;
        const activeProd =
          selectedShift === 'A'
            ? Math.max(Number(db?.shiftA || 0), isToday ? Number(live?.shifts?.A?.production_count || 0) : 0)
            : selectedShift === 'B'
              ? Math.max(Number(db?.shiftB || 0), isToday ? Number(live?.shifts?.B?.production_count || 0) : 0)
              : selectedShift === 'C'
                ? Math.max(Number(db?.shiftC || 0), isToday ? Number(live?.shifts?.C?.production_count || 0) : 0)
                : Math.max(Number(db?.totalProduction || 0), isToday ? Number(live?.production_count_today || 0) : 0);

        return {
          ...m,
          cfmR,
          cfmF,
          cfmTotal,
          shiftA: cfmRA + cfmFA,
          shiftB: cfmRB + cfmFB,
          shiftC: cfmRC + cfmFC,
          activeProd,
        };
      })
      .filter((item) => item.cfmTotal > 0 || item.activeProd > 0);
  }, [dbMachines, liveRecords, isToday, onlyG448, selectedShift]);

  const totalCfmSum = useMemo(
    () => cfmChartData.reduce((sum, item) => sum + item.cfmTotal, 0),
    [cfmChartData]
  );

  // Selected items for Modals
  const selectedMachine = useMemo(
    () => chartData.find((item) => item.num === selectedMachineNum) || null,
    [chartData, selectedMachineNum]
  );

  const shiftModalData = useMemo(() => {
    if (!selectedMachine) return [];
    return [
      { shiftId: 'A', label: 'Shift A (06:00 - 14:30)', activeValue: selectedMachine.shiftA, activeTarget: selectedMachine.targetA },
      { shiftId: 'B', label: 'Shift B (14:30 - 23:00)', activeValue: selectedMachine.shiftB, activeTarget: selectedMachine.targetB },
      { shiftId: 'C', label: 'Shift C (23:00 - 06:00)', activeValue: selectedMachine.shiftC, activeTarget: selectedMachine.targetC },
    ];
  }, [selectedMachine]);

  const selectedCfmMachine = useMemo(
    () => cfmChartData.find((item) => item.num === selectedCfmMachineNum) || null,
    [cfmChartData, selectedCfmMachineNum]
  );

  const cfmShiftModalData = useMemo(() => {
    if (!selectedCfmMachine) return [];
    return [
      { shiftId: 'A', label: 'Shift A (06:00 - 14:30)', activeValue: selectedCfmMachine.shiftA },
      { shiftId: 'B', label: 'Shift B (14:30 - 23:00)', activeValue: selectedCfmMachine.shiftB },
      { shiftId: 'C', label: 'Shift C (23:00 - 06:00)', activeValue: selectedCfmMachine.shiftC },
    ];
  }, [selectedCfmMachine]);

  return (
    <div
      className={
        isFullScreen
          ? 'fixed inset-0 z-50 bg-white p-6 overflow-y-auto flex flex-col gap-5'
          : 'bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col gap-5 w-full'
      }
    >
      {/* Top Bar & Global Filters (Above KPI Cards) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 shrink-0">
        <div className="flex items-start gap-3">
          {isFullScreen && (
            <button
              type="button"
              onClick={() => setIsFullScreen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer transition-colors shrink-0"
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 m-0">
                C&amp;C Connected Machines — Production &amp; Telemetry Dashboard
              </h3>
              {isToday && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 mb-0">
              {onlyG448
                ? `Bawal Unit • Model: G_448 (${stats.totalConnected} Machines)`
                : `Bawal Unit • Connected Models: Alpha_355, TRD_301, TRD_411F, G_448, G_253, JAM (${stats.totalConnected} Machines)`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyG448((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
              onlyG448
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            G448
          </button>

          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            {SHIFT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedShift(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  selectedShift === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative flex items-center">
            <Calendar size={14} className="absolute left-2.5 text-slate-400 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              max={currentProdDate}
              onChange={(e) => setSelectedDate(e.target.value || currentProdDate)}
              className="pl-8 pr-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={() => loadAllDashboardData(selectedDate)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>

          {!isFullScreen && (
            <button
              type="button"
              onClick={() => setIsFullScreen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
              title="Open full screen"
            >
              <Maximize2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
        <div className="bg-blue-50/60 border border-blue-100 rounded-xl px-4 py-3 flex items-center justify-between">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
              Total Target / Total Production / Gap
            </div>
            {(() => {
              const gap = stats.totalProd - stats.totalTarget;
              const isMet = gap >= 0;
              return (
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-semibold text-slate-500 leading-none">Target</span>
                    <span className="text-lg font-extrabold text-blue-700 leading-tight">
                      {stats.totalTarget.toLocaleString()}
                    </span>
                  </div>
                  <span className="text-slate-300 font-bold text-lg">/</span>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-semibold text-slate-500 leading-none">Production</span>
                    <span className="text-lg font-extrabold text-slate-900 leading-tight">
                      {stats.totalProd.toLocaleString()}
                    </span>
                  </div>
                  <span className="text-slate-300 font-bold text-lg">/</span>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-semibold text-slate-500 leading-none">Gap</span>
                    <span className={`text-lg font-extrabold leading-tight ${isMet ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {gap > 0 ? `+${gap.toLocaleString()}` : gap.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
            <Activity size={18} />
          </div>
        </div>

        <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              Connected Machines Online
            </div>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">
              {stats.onlineCount}{' '}
              <span className="text-xs font-semibold text-slate-500">/ {stats.totalConnected}</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <Cpu size={18} />
          </div>
        </div>

        <div className="bg-amber-50/60 border border-amber-100 rounded-xl px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
              Top Producing Machine
            </div>
            <div className="text-base font-extrabold text-slate-900 mt-0.5">
              {stats.topMachine
                ? `${stats.topMachine.label} (${stats.topMachine.activeValue.toLocaleString()} pcs)`
                : 'No production yet'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
            <Award size={18} />
          </div>
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 shrink-0">
          {error}
        </div>
      )}

      {/* SECTION 1: Daily Production Count (Machine-wise) */}
      <div className="border border-slate-200 rounded-2xl p-4 bg-white flex flex-col gap-3 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 m-0">
              Daily Production Count — Machine-wise
            </h4>
            <p className="text-xs text-slate-500 mt-0.5 mb-0">
              {onlyG448 ? 'Model: G_448 • ' : ''}
              {selectedDate} • {SHIFT_OPTIONS.find((s) => s.id === selectedShift)?.label || 'All Shifts'} • Click any bar for shift breakup
            </p>
          </div>
        </div>

        <NativeBarChart
          data={chartData}
          valueKey="activeValue"
          targetKey="activeTarget"
          labelKey="label"
          subLabelKey="subLabel"
          height={380}
          barMinWidth={82}
          barWidthPx={44}
          getBarColor={(item) => (item.activeValue >= item.activeTarget ? '#059669' : '#e11d48')}
          onBarClick={(item) => {
            setSelectedHourlyShift(null);
            setSelectedMachineNum(item.num);
          }}
          emptyText="No connected machines have production count > 0 for the selected filter."
          renderTooltip={(row) => {
            const pct = row.activeTarget > 0 ? ((row.activeValue / row.activeTarget) * 100).toFixed(1) : '0.0';
            const met = row.activeValue >= row.activeTarget;
            return (
              <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[200px]">
                <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100">
                  <span className="font-bold text-slate-900">{row.label}</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {row.model}
                  </span>
                </div>
                <div className="flex flex-col gap-1 text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-blue-600 font-medium">Shift A:</span>
                    <span className="font-bold text-slate-800">{row.shiftA.toLocaleString()} pcs</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-600 font-medium">Shift B:</span>
                    <span className="font-bold text-slate-800">{row.shiftB.toLocaleString()} pcs</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-amber-600 font-medium">Shift C:</span>
                    <span className="font-bold text-slate-800">{row.shiftC.toLocaleString()} pcs</span>
                  </div>
                  <div className="flex justify-between pt-1 mt-1 border-t border-slate-100 font-bold text-slate-900">
                    <span>Production:</span>
                    <span>{row.activeValue.toLocaleString()} pcs</span>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span>Target:</span>
                    <span>{row.activeTarget.toLocaleString()} pcs</span>
                  </div>
                  <div className={`flex justify-between font-bold ${met ? 'text-emerald-600' : 'text-rose-600'}`}>
                    <span>Status:</span>
                    <span>{met ? 'Meets target' : 'Below target'} ({pct}%)</span>
                  </div>
                </div>
              </div>
            );
          }}
        />

        <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-700">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
            Meets target (&ge; Target)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
            Below target (&lt; Target)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-5 h-[3.5px] rounded bg-slate-900 inline-block" />
            Target (JPH &times; Working Hrs)
          </span>
          <span className="text-xs font-medium text-slate-400">
            (Click any bar for shift breakup)
          </span>
        </div>
      </div>

      {/* SECTION 2: Hourly Production Count Graph (Own Shift Filter, Defaults to Current Shift) */}
      <div className="border border-slate-200 rounded-2xl p-4 bg-white flex flex-col gap-3 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Clock size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 m-0">
                Hourly Production Count — All Machines Combined
              </h4>
              <p className="text-xs text-slate-500 mt-0.5 mb-0">
                {onlyG448 ? 'Model: G_448 • ' : ''}
                {selectedDate} • {SHIFT_OPTIONS.find((s) => s.id === hourlySectionShift)?.label} • Click any bar for machine-wise production in that hour
              </p>
            </div>
          </div>

          {/* Hourly Graph's Own Shift Filter */}
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 self-start sm:self-auto">
            {SHIFT_OPTIONS.map((opt) => (
              <button
                key={`hourly-${opt.id}`}
                type="button"
                onClick={() => setHourlySectionShift(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  hourlySectionShift === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {hourlySectionShift === 'ALL' ? (
          <>
            <NativeGroupedBarChart
              data={hourlyAllShiftsData}
              groups={HOURLY_SHIFT_GROUPS}
              labelKey="shortHour"
              height={360}
              slotMinWidth={138}
              onGroupBarClick={(hourItem, group) => {
                const slots =
                  globalShiftConfig?.shiftBreakup?.[group.shiftId] ||
                  DEFAULT_SHIFT_BREAKUP[group.shiftId] ||
                  [];
                const idx = HOUR_KEYS.indexOf(hourItem.hourKey);
                setSelectedHourDrilldown({
                  hourKey: hourItem.hourKey,
                  shortHour: hourItem.shortHour,
                  slotTime: idx >= 0 ? String(slots[idx] || '').trim() : '',
                  shiftId: group.shiftId,
                });
              }}
              renderTooltip={(row) => (
                <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[215px]">
                  <div className="font-bold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100">
                    {row.shortHour} — All Shifts
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between gap-3">
                      <span className="font-semibold text-slate-700">Shift A:</span>
                      <span className={`font-bold ${row.shiftA >= row.targetA ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {row.shiftA.toLocaleString()} / {row.targetA.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="font-semibold text-slate-700">Shift B:</span>
                      <span className={`font-bold ${row.shiftB >= row.targetB ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {row.shiftB.toLocaleString()} / {row.targetB.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="font-semibold text-slate-700">Shift C:</span>
                      <span className={`font-bold ${row.targetC > 0 && row.shiftC >= row.targetC ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {row.shiftC.toLocaleString()} / {row.targetC.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            />
            <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                Meets target (&ge; Target)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
                Below target (&lt; Target)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-5 h-[3.5px] rounded bg-slate-900 inline-block" />
                Hourly Target
              </span>
              <span className="text-xs font-medium text-slate-500">
                Bars: <strong>A</strong> = Shift A, <strong>B</strong> = Shift B, <strong>C</strong> = Shift C
              </span>
              <span className="text-xs font-medium text-slate-400">
                (Click any shift bar to view machine-wise output for that hour)
              </span>
            </div>
          </>
        ) : (
          <>
            <NativeBarChart
              data={hourlySingleData}
              valueKey="activeValue"
              targetKey="activeTarget"
              labelKey="label"
              subLabelKey="subLabel"
              height={360}
              barMinWidth={96}
              barWidthPx={48}
              getBarColor={(item) =>
                item.activeTarget > 0 && item.activeValue >= item.activeTarget ? '#059669' : '#e11d48'
              }
              onBarClick={(item) => {
                setSelectedHourDrilldown({
                  hourKey: item.hourKey,
                  shortHour: item.label,
                  slotTime: item.slotTime,
                  shiftId: item.shiftId,
                });
              }}
              renderTooltip={(row) => (
                <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[190px]">
                  <div className="font-bold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100">
                    {row.label} {row.subLabel}
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>Total Output:</span>
                      <span className="text-blue-600">{row.activeValue.toLocaleString()} pcs</span>
                    </div>
                    {row.activeTarget > 0 && (
                      <div className="flex justify-between font-semibold text-slate-700">
                        <span>Hourly Target:</span>
                        <span>{row.activeTarget.toLocaleString()} pcs</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            />
            <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                Meets target (&ge; Target)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
                Below target (&lt; Target)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-5 h-[3.5px] rounded bg-slate-900 inline-block" />
                Hourly Target
              </span>
              <span className="text-xs font-medium text-slate-400">
                (Click any bar to view machine-wise production in that hour)
              </span>
            </div>
          </>
        )}
      </div>

      {/* SECTION 3: CFA Graph — Machine-wise CFM Errors (Uses Top Filters Only) */}
      <div className="border border-slate-200 rounded-2xl p-4 bg-white flex flex-col gap-3 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 m-0">
              CFA Graph — Machine-wise CFM Errors
            </h4>
            <p className="text-xs text-slate-500 mt-0.5 mb-0">
              {onlyG448 ? 'Model: G_448 • ' : ''}
              Total CFM error counts across machines ({selectedDate} • {SHIFT_OPTIONS.find((s) => s.id === selectedShift)?.label || 'All Shifts'})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
              Total: {totalCfmSum.toLocaleString()}
            </span>
          </div>
        </div>

        <NativeBarChart
          data={cfmChartData}
          valueKey="cfmTotal"
          labelKey="label"
          subLabelKey="subLabel"
          height={380}
          barMinWidth={82}
          barWidthPx={44}
          valuePosition="top"
          integerYAxis={true}
          getBarColor={() => '#2563eb'}
          onBarClick={(item) => {
            setSelectedCfmHourlyShift(null);
            setSelectedCfmMachineNum(item.num);
          }}
          emptyText="No CFM error data available for the selected filter."
          renderTooltip={(row) => (
            <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[190px]">
              <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100">
                <span className="font-bold text-slate-900">{row.label}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                  {row.model}
                </span>
              </div>
              <div className="flex justify-between font-bold text-slate-900">
                <span>Total CFM Errors:</span>
                <span className="text-blue-600">{row.cfmTotal.toLocaleString()}</span>
              </div>
            </div>
          )}
        />

        <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-700">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
            Total CFM Errors
          </span>
          <span className="text-xs font-medium text-slate-400">
            (Click any bar for shift breakup)
          </span>
        </div>
      </div>

      {/* MODAL: Hourly Section Drilldown -> Machine-wise Production for Selected Hour & Shift */}
      {selectedHourDrilldown && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedHourDrilldown(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-[95vw] max-w-6xl p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h4 className="text-base font-extrabold text-slate-900 m-0">
                  Machine-wise Production — Shift {selectedHourDrilldown.shiftId} • {selectedHourDrilldown.shortHour}
                  {selectedHourDrilldown.slotTime ? ` (${selectedHourDrilldown.slotTime})` : ''}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Date: {selectedDate} • Total Hour Output:{' '}
                  {hourDrilldownMachines.reduce((s, m) => s + m.activeValue, 0).toLocaleString()} pcs across{' '}
                  {hourDrilldownMachines.length} machines
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHourDrilldown(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            <NativeBarChart
              data={hourDrilldownMachines}
              valueKey="activeValue"
              targetKey="activeTarget"
              labelKey="label"
              subLabelKey="subLabel"
              height={360}
              barMinWidth={76}
              barWidthPx={42}
              valuePosition="center"
              getBarColor={(m) => (m.activeValue >= m.activeTarget ? '#059669' : '#e11d48')}
              emptyText="No machine production recorded in this hour."
              renderTooltip={(row) => {
                const met = row.activeValue >= row.activeTarget;
                const pct = row.activeTarget > 0 ? ((row.activeValue / row.activeTarget) * 100).toFixed(1) : '0.0';
                return (
                  <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[190px]">
                    <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100">
                      <span className="font-bold text-slate-900">{row.label}</span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {row.model}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>Production:</span>
                        <span>{row.activeValue.toLocaleString()} pcs</span>
                      </div>
                      <div className="flex justify-between font-semibold text-slate-700">
                        <span>Hourly Target:</span>
                        <span>{row.activeTarget.toLocaleString()} pcs</span>
                      </div>
                      <div className={`flex justify-between font-bold ${met ? 'text-emerald-600' : 'text-rose-600'}`}>
                        <span>Status:</span>
                        <span>{met ? 'Meets target' : 'Below target'} ({pct}%)</span>
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                Meets target (&ge; Target)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
                Below target (&lt; Target)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-5 h-[3.5px] rounded bg-slate-900 inline-block" />
                Hourly Target (JPH / hr)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1 (Production): Shift-wise 3-Bar Graph for Clicked Machine */}
      {selectedMachine && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            setSelectedHourlyShift(null);
            setSelectedMachineNum(null);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedMachine.label} — Shift-Wise Production
                  </h4>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {selectedMachine.model}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Date: {selectedDate} • Click any shift bar to view 8-hour production breakup
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedHourlyShift(null);
                  setSelectedMachineNum(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            <NativeBarChart
              data={shiftModalData}
              valueKey="activeValue"
              targetKey="activeTarget"
              labelKey="label"
              height={300}
              barMinWidth={150}
              barWidthPx={64}
              getBarColor={(s) => (s.activeValue >= s.activeTarget ? '#059669' : '#e11d48')}
              onBarClick={(s) => openMachineHourlyBreakup(s.shiftId, selectedMachine.label)}
            />
          </div>
        </div>
      )}

      {/* MODAL 2 (Production): 8-Hour Breakup for Selected Machine & Shift */}
      {selectedMachine && selectedHourlyShift && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedHourlyShift(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-[95vw] max-w-5xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedHourlyShift(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedMachine.label} — Shift {selectedHourlyShift} Hourly Production Breakup
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 mb-0">
                    Date: {selectedDate} • Plan: {Number(hourlySummary?.plan || 0).toLocaleString()} pcs • Total Shift Output:{' '}
                    {Number(hourlySummary?.shiftTotalProduction || 0).toLocaleString()} pcs
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHourlyShift(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {hourlyLoading ? (
              <div className="w-full h-[360px] flex items-center justify-center text-sm font-semibold text-slate-500">
                Loading hourly production breakup...
              </div>
            ) : (() => {
              const shiftSlots = hourlyBreakupSlots || DEFAULT_SHIFT_BREAKUP[selectedHourlyShift] || [];
              const targetJph = Number(hourlySummary?.targetJph || 1350);
              const hourlyRows = HOUR_KEYS.map((hk, idx) => {
                const slot = String(shiftSlots[idx] || '').trim();
                return {
                  label: `${HOUR_ORDS[idx]} Hr`,
                  subLabel: slot ? `(${slot})` : '',
                  production: Number(hourlySummary?.hours?.[hk] || 0),
                  activeTarget: slot ? Math.round(targetJph) : 0,
                };
              });

              return (
                <>
                  <NativeBarChart
                    data={hourlyRows}
                    valueKey="production"
                    targetKey="activeTarget"
                    labelKey="label"
                    subLabelKey="subLabel"
                    height={360}
                    barMinWidth={96}
                    barWidthPx={52}
                    getBarColor={(hr) => (hr.production >= hr.activeTarget ? '#059669' : '#e11d48')}
                  />
                  <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                      Meets target (&ge; Target)
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
                      Below target (&lt; Target)
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="w-5 h-[3.5px] rounded bg-slate-900 inline-block" />
                      Hourly Target ({targetJph.toLocaleString()} JPH / hr)
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL 1 (CFA): Shift-wise CFM Errors for Clicked Machine */}
      {selectedCfmMachine && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            setSelectedCfmHourlyShift(null);
            setSelectedCfmMachineNum(null);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedCfmMachine.label} — Shift-Wise CFM Errors
                  </h4>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {selectedCfmMachine.model}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Date: {selectedDate} • Click any shift bar to view 8-hour CFM error breakup
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCfmHourlyShift(null);
                  setSelectedCfmMachineNum(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            <NativeBarChart
              data={cfmShiftModalData}
              valueKey="activeValue"
              labelKey="label"
              height={300}
              barMinWidth={150}
              barWidthPx={64}
              valuePosition="top"
              integerYAxis={true}
              getBarColor={() => '#2563eb'}
              onBarClick={(s) => openCfmHourlyBreakup(s.shiftId, selectedCfmMachine.label)}
            />
          </div>
        </div>
      )}

      {/* MODAL 2 (CFA): 8-Hour CFM Error Breakup for Selected Machine & Shift */}
      {selectedCfmMachine && selectedCfmHourlyShift && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedCfmHourlyShift(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-[95vw] max-w-5xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedCfmHourlyShift(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedCfmMachine.label} — Shift {selectedCfmHourlyShift} Hourly CFM Error Breakup
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 mb-0">
                    Date: {selectedDate} • Total Shift CFM Errors:{' '}
                    {Number(
                      cfmHourlySummary?.shiftTotalCfm ??
                        selectedCfmMachine[`shift${selectedCfmHourlyShift}`] ??
                        0
                    ).toLocaleString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCfmHourlyShift(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {cfmHourlyLoading ? (
              <div className="w-full h-[360px] flex items-center justify-center text-sm font-semibold text-slate-500">
                Loading hourly CFM error breakup...
              </div>
            ) : (() => {
              const shiftSlots = cfmHourlyBreakupSlots || DEFAULT_SHIFT_BREAKUP[selectedCfmHourlyShift] || [];
              const totalShiftCfm = Number(
                cfmHourlySummary?.shiftTotalCfm ??
                  selectedCfmMachine[`shift${selectedCfmHourlyShift}`] ??
                  0
              );

              let cfmByHour = cfmHourlySummary?.cfmHours || null;
              if (!cfmByHour && totalShiftCfm > 0) {
                const prodHours = cfmHourlySummary?.hours || {};
                const prodSum = HOUR_KEYS.reduce((sum, k) => sum + Number(prodHours[k] || 0), 0);
                cfmByHour = { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0, h7: 0, h8: 0 };
                if (prodSum > 0) {
                  let running = 0;
                  let lastIdx = -1;
                  HOUR_KEYS.forEach((k, idx) => {
                    if (Number(prodHours[k] || 0) > 0) lastIdx = idx;
                  });
                  HOUR_KEYS.forEach((k, idx) => {
                    const pVal = Number(prodHours[k] || 0);
                    if (pVal <= 0) {
                      cfmByHour[k] = 0;
                    } else if (idx === lastIdx) {
                      cfmByHour[k] = Math.max(0, totalShiftCfm - running);
                    } else {
                      const part = Math.round((pVal / prodSum) * totalShiftCfm);
                      const clamped = Math.min(part, Math.max(0, totalShiftCfm - running));
                      cfmByHour[k] = clamped;
                      running += clamped;
                    }
                  });
                } else {
                  cfmByHour.h1 = totalShiftCfm;
                }
              }

              const hourlyRows = HOUR_KEYS.map((hk, idx) => {
                const slot = String(shiftSlots[idx] || '').trim();
                return {
                  label: `${HOUR_ORDS[idx]} Hr`,
                  subLabel: slot ? `(${slot})` : '',
                  cfmErrors: Number(cfmByHour?.[hk] || 0),
                };
              });

              return (
                <>
                  <NativeBarChart
                    data={hourlyRows}
                    valueKey="cfmErrors"
                    labelKey="label"
                    subLabelKey="subLabel"
                    height={360}
                    barMinWidth={96}
                    barWidthPx={52}
                    valuePosition="top"
                    integerYAxis={true}
                    getBarColor={() => '#2563eb'}
                  />
                  <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
                      Hourly Total CFM Errors
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
