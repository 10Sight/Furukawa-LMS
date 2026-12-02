import React, { useEffect, useMemo, useState } from 'react';
import { Cpu } from 'lucide-react';
import { getMachineModel } from '../../../../utils/machineModels';
import {
  buildMachineStatusMap,
  fetchMachinesSnapshot,
  subscribeMachineStatusStream,
} from '../../../../services/machineStatusService';

const CONNECTED_MODEL = 'TRD_411F';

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

export default function AutoCrimpingView({
  selectedUnitLocation = 'Bawal',
  onSelectMachine,
}) {
  const [liveRecords, setLiveRecords] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);

  useEffect(() => {
    let active = true;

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
    }, 3000);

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

  const machines = useMemo(() => {
    return Array.from({ length: 32 }, (_, i) => i + 1)
      .filter((num) => num !== 13)
      .map((num) => {
        const model = getMachineModel(num);
        const isConnectedModel = model === CONNECTED_MODEL;
        const live = isConnectedModel ? liveStatusMap.get(num) : null;

        let statusKey = 'POWER_OFF';
        let output = 0;
        let stateName = isConnectedModel ? 'Offline' : 'Not Connected';

        if (isConnectedModel && live) {
          if (live.status === 'RUNNING') {
            statusKey = 'RUNNING';
          } else if (live.status === 'IDLE') {
            statusKey = 'IDLE';
          } else {
            statusKey = 'POWER_OFF';
          }
          const prodDay = Number(live.production_count_prod_day);
          const prodToday = Number(live.production_count_today);
          output = Number.isFinite(prodDay) && prodDay > 0
            ? prodDay
            : Number.isFinite(prodToday)
              ? prodToday
              : 0;
          stateName = live.state_name || 'Unknown';
        }

        return {
          num,
          name: `C&C ${String(num).padStart(2, '0')}`,
          model,
          isConnectedModel,
          statusKey,
          output,
          stateName,
        };
      });
  }, [liveStatusMap]);

  const runningCount = machines.filter((m) => m.statusKey === 'RUNNING').length;
  const stopCount = machines.filter((m) => m.statusKey === 'IDLE').length;
  const shutDownCount = machines.filter((m) => m.statusKey === 'POWER_OFF').length;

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
        </div>
      </div>

      {/* Grid of 31 Auto Crimping Machine Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5 w-full">
        {machines.map((machine) => {
          const {
            num: machineNum,
            name: machineName,
            model: modelName,
            output,
            statusKey,
            stateName,
          } = machine;
          const theme = CARD_THEMES[statusKey];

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

              <div className="my-3">
                <span className="text-3xl font-black text-slate-900">
                  {output.toLocaleString()}
                </span>
                <span className="text-sm font-bold text-slate-600"> pcs</span>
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
                  {theme.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
