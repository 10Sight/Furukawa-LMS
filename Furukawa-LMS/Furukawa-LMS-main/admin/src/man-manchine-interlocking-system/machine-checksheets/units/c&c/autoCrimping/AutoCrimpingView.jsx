import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Cpu, Settings } from 'lucide-react';
import { canAccessMmiSettings } from '@/constants/navigation/pageRegistry';
import { getMachineModel } from '../../../../utils/machineModels';
import {
  buildMachineStatusMap,
  extractMachineNumber,
  fetchCncDailyProduction,
  fetchMachinesSnapshot,
  getCurrentProductionDate,
  subscribeMachineStatusStream,
} from '../../../../services/machineStatusService';

const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253', 'JAM']);
const EXCLUDED_MACHINES = new Set([13, 21]);

const CARD_THEMES = {
  RUNNING: {
    label: 'Running',
    cardBg: 'bg-emerald-50 hover:bg-emerald-100/70 border-emerald-300',
    iconBg: 'bg-emerald-200/80 text-emerald-900',
    pill: 'bg-emerald-200 text-emerald-950 border border-emerald-400',
    dot: 'bg-emerald-600',
    divider: 'border-emerald-200/80',
  },
  IDLE: {
    label: 'Stop',
    cardBg: 'bg-rose-50 hover:bg-rose-100/70 border-rose-300',
    iconBg: 'bg-rose-200/80 text-rose-900',
    pill: 'bg-rose-200 text-rose-950 border border-rose-400',
    dot: 'bg-rose-600',
    divider: 'border-rose-200/80',
  },
  POWER_OFF: {
    label: 'Shut Down',
    cardBg: 'bg-slate-50 hover:bg-slate-100/80 border-slate-200',
    iconBg: 'bg-slate-200/80 text-slate-700',
    pill: 'bg-slate-200 text-slate-800 border border-slate-300',
    dot: 'bg-slate-500',
    divider: 'border-slate-200/80',
  },
};

function formatDurationHms(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds || 0)));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export default function AutoCrimpingView({
  selectedUnitLocation = 'Bawal',
  onSelectMachine,
}) {
  const navigate = useNavigate();
  const [liveRecords, setLiveRecords] = useState([]);
  const [dbDailyMachines, setDbDailyMachines] = useState([]);
  const [defaultTargets, setDefaultTargets] = useState({
    A: Math.round(1350 * 7.67),
    B: Math.round(1350 * 7.67),
    C: Math.round(1350 * 6.5),
  });
  const [sseConnected, setSseConnected] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const statusSinceRef = useRef(() => {
    try {
      const raw = localStorage.getItem('mmi_status_since_map');
      const parsed = raw ? JSON.parse(raw) : {};
      return new Map(Object.entries(parsed).map(([k, v]) => [Number(k), v]));
    } catch {
      return new Map();
    }
  });
  if (typeof statusSinceRef.current === 'function') {
    statusSinceRef.current = statusSinceRef.current();
  }

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;

    const loadDaily = () => {
      fetchCncDailyProduction(getCurrentProductionDate())
        .then((res) => {
          if (!active) return;
          if (Array.isArray(res?.machines)) {
            setDbDailyMachines(res.machines);
          }
          if (res?.defaultTargets) {
            setDefaultTargets(res.defaultTargets);
          }
        })
        .catch(() => {});
    };

    loadDaily();
    fetchMachinesSnapshot()
      .then((records) => {
        if (active && Array.isArray(records)) {
          setLiveRecords(records);
        }
      })
      .catch(() => {});

    const unsubscribe = subscribeMachineStatusStream({
      onOpen: () => {
        if (active) setSseConnected(true);
      },
      onData: (records) => {
        if (active) setLiveRecords(records);
      },
      onError: () => {
        if (active) setSseConnected(false);
        fetchMachinesSnapshot()
          .then((records) => {
            if (active && Array.isArray(records)) {
              setLiveRecords(records);
            }
          })
          .catch(() => {});
      },
    });

    const fallbackTimer = setInterval(() => {
      if (!active) return;
      fetchMachinesSnapshot()
        .then((records) => {
          if (active && Array.isArray(records)) {
            setLiveRecords(records);
          }
        })
        .catch(() => {});
      loadDaily();
    }, 5000);

    return () => {
      active = false;
      clearInterval(fallbackTimer);
      unsubscribe();
    };
  }, []);

  const liveStatusMap = useMemo(
    () => buildMachineStatusMap(liveRecords),
    [liveRecords]
  );

  const dbStatusMap = useMemo(() => {
    const map = new Map();
    for (const row of dbDailyMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) map.set(num, row);
    }
    return map;
  }, [dbDailyMachines]);

  const machines = useMemo(() => {
    return Array.from({ length: 32 }, (_, i) => i + 1)
      .filter((num) => !EXCLUDED_MACHINES.has(num))
      .map((num) => {
        const model = getMachineModel(num);
        const isConnectedModel = CONNECTED_MODELS.has(model);
        const live = isConnectedModel ? liveStatusMap.get(num) : null;
        const db = isConnectedModel ? dbStatusMap.get(num) : null;

        let statusKey = 'POWER_OFF';
        let output = 0;
        let stateName = isConnectedModel ? 'Offline' : 'Not Connected';
        let shiftA = Number(db?.shiftA || 0);
        let shiftB = Number(db?.shiftB || 0);
        let shiftC = Number(db?.shiftC || 0);

        if (isConnectedModel && live) {
          if (live.status === 'RUNNING') {
            statusKey = 'RUNNING';
          } else if (live.status === 'IDLE') {
            statusKey = 'IDLE';
          } else {
            statusKey = 'POWER_OFF';
          }
          shiftA = Math.max(shiftA, Number(live?.shifts?.A?.production_count || 0));
          shiftB = Math.max(shiftB, Number(live?.shifts?.B?.production_count || 0));
          shiftC = Math.max(shiftC, Number(live?.shifts?.C?.production_count || 0));
          const prodDay = Number(live.production_count_prod_day);
          const safeProdDay = Number.isFinite(prodDay) && prodDay >= 0 ? prodDay : 0;
          output = Math.max(safeProdDay, shiftA + shiftB + shiftC);
          stateName = live.state_name || 'Unknown';
        } else if (isConnectedModel) {
          output = shiftA + shiftB + shiftC;
        }

        const targetA = Number(db?.targetA ?? defaultTargets.A);
        const targetB = Number(db?.targetB ?? defaultTargets.B);
        const targetC = Number(db?.targetC ?? defaultTargets.C);

        // Track when this machine entered its current status (prefers server status_changed_at, falls back to persisted client transition time)
        const serverChangedMs = live?.status_changed_at ? Date.parse(live.status_changed_at) : NaN;
        let statusSinceMs;
        let changed = false;
        if (Number.isFinite(serverChangedMs)) {
          statusSinceMs = serverChangedMs;
          const prev = statusSinceRef.current.get(num);
          if (!prev || prev.statusKey !== statusKey || prev.sinceMs !== serverChangedMs) {
            statusSinceRef.current.set(num, { statusKey, sinceMs: serverChangedMs });
            changed = true;
          }
        } else {
          const prev = statusSinceRef.current.get(num);
          if (!prev || prev.statusKey !== statusKey) {
            statusSinceMs = Date.now();
            statusSinceRef.current.set(num, { statusKey, sinceMs: statusSinceMs });
            changed = true;
          } else {
            statusSinceMs = prev.sinceMs;
          }
        }
        if (changed) {
          try {
            localStorage.setItem(
              'mmi_status_since_map',
              JSON.stringify(Object.fromEntries(statusSinceRef.current.entries()))
            );
          } catch {
            // ignore storage errors
          }
        }

        return {
          num,
          name: `C&C ${String(num).padStart(2, '0')}`,
          model,
          isConnectedModel,
          statusKey,
          statusSinceMs,
          output,
          shiftA,
          shiftB,
          shiftC,
          targetA,
          targetB,
          targetC,
          stateName,
        };
      });
  }, [liveStatusMap, dbStatusMap, defaultTargets]);

  const runningCount = machines.filter((m) => m.statusKey === 'RUNNING').length;
  const stopCount = machines.filter((m) => m.statusKey === 'IDLE').length;
  const shutDownCount = machines.filter((m) => m.statusKey === 'POWER_OFF').length;
  const authUser = useSelector((state) => state.auth?.user);
  const canSeeSettings = canAccessMmiSettings(authUser);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Banner: Auto Crimping (C&C Machines Overview) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 m-0">C&amp;C Machines Overview</h3>
          <p className="text-xs text-slate-500 m-0">
            Real-time status, health, and output monitoring for C&amp;C 1 to C&amp;C 32 ({selectedUnitLocation} Plant)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                sseConnected ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            ></span>
            {sseConnected ? 'Live (SSE)' : 'Reconnecting...'}
          </span>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            {runningCount} Running
          </span>
          <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
            {stopCount} Stop
          </span>
          <span className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-500"></span>
            {shutDownCount} Shut Down
          </span>
          {canSeeSettings && (
            <button
              type="button"
              onClick={() => navigate(`/mmi/${selectedUnitLocation}/CNC/settings`)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 py-1.5 px-3 rounded-xl cursor-pointer transition-colors"
              title="Configure Target JPH & Shift Working Hours"
            >
              <Settings size={14} className="text-blue-600" />
              <span>Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid of 31 Auto Crimping Machine Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5 w-full">
        {machines.map((machine) => {
          const {
            num: machineNum,
            name: machineName,
            model: modelName,
            isConnectedModel,
            output,
            shiftA,
            shiftB,
            shiftC,
            targetA,
            targetB,
            targetC,
            statusKey,
            statusSinceMs,
            stateName,
          } = machine;
          const theme = CARD_THEMES[statusKey];
          const showDowntimeTimer = statusKey === 'IDLE' || statusKey === 'POWER_OFF';
          const downtimeSec = showDowntimeTimer
            ? Math.max(0, Math.floor((nowMs - (statusSinceMs || nowMs)) / 1000))
            : 0;

          return (
            <div
              key={machineNum}
              className={`rounded-2xl p-5 sm:p-6 flex flex-col justify-between border cursor-pointer transition-all hover:-translate-y-1 hover:shadow-lg min-h-[175px] shadow-sm ${theme.cardBg}`}
              onClick={() =>
                onSelectMachine &&
                onSelectMachine({
                  id: machineNum,
                  name: machineName,
                  model: modelName,
                  process: 'Auto Crimping',
                })
              }
              title={`Click to open checksheets for ${machineName}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-base font-extrabold text-slate-900 tracking-tight">
                    {machineName}
                  </span>
                  <span className="text-xs font-bold text-slate-600">
                    ({modelName})
                  </span>
                </div>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${theme.iconBg}`}
                >
                  <Cpu size={18} />
                </div>
              </div>

              <div className="my-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-3xl font-black text-slate-900">
                    {output.toLocaleString()}
                  </span>
                  <span className="text-sm font-bold text-slate-600"> pcs</span>
                </div>
                {isConnectedModel && (
                  <div className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-600 bg-white/75 border border-slate-200/80 rounded-lg px-2.5 py-1 min-w-[112px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-blue-700 font-bold">A</span>
                      <span className="font-bold text-slate-800 whitespace-nowrap">
                        {shiftA.toLocaleString()}
                        <span className="text-slate-400 font-semibold"> / {targetA.toLocaleString()}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-700 font-bold">B</span>
                      <span className="font-bold text-slate-800 whitespace-nowrap">
                        {shiftB.toLocaleString()}
                        <span className="text-slate-400 font-semibold"> / {targetB.toLocaleString()}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-amber-700 font-bold">C</span>
                      <span className="font-bold text-slate-800 whitespace-nowrap">
                        {shiftC.toLocaleString()}
                        <span className="text-slate-400 font-semibold"> / {targetC.toLocaleString()}</span>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`flex items-center justify-between gap-2 text-xs pt-3 border-t ${theme.divider}`}
              >
                <span className="text-[11px] font-mono text-slate-500 truncate">
                  {stateName}
                </span>
                <span
                  className={`text-[11px] font-bold py-1 px-3 rounded-full flex items-center gap-1.5 shrink-0 ${theme.pill}`}
                >
                  <span className={`w-2 h-2 rounded-full ${theme.dot}`}></span>
                  <span>{theme.label}</span>
                  {showDowntimeTimer && (
                    <span className="font-mono tabular-nums text-[10.5px] opacity-90">
                      · {formatDurationHms(downtimeSec)}
                    </span>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
