import React from 'react';
import { Cpu } from 'lucide-react';

const SHUT_DOWN_THEME = {
  label: 'Shut Down',
  cardBg: 'bg-white hover:bg-slate-50 border-slate-200',
  iconBg: 'bg-slate-100 text-slate-700',
  pill: 'bg-slate-100 text-slate-800 border border-slate-300',
  dot: 'bg-slate-500',
  divider: 'border-slate-200/80',
};

export default function ManualCrimpingView({
  selectedUnitLocation = 'Bawal',
  onSelectMachine,
}) {
  const machines = [
    {
      num: 1,
      name: 'MCR',
      model: 'Mecal-05',
      output: 0,
    },
  ];

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Banner: Manual Crimping Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 m-0">Manual Crimping Overview</h3>
          <p className="text-xs text-slate-500 m-0">
            Real-time status, health, and output monitoring for Manual Crimping ({selectedUnitLocation} Plant)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            0 Running
          </span>
          <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
            0 Stop
          </span>
          <span className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 py-1 px-3 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-500"></span>
            {machines.length} Shut Down
          </span>
        </div>
      </div>

      {/* Grid of Manual Crimping Machine Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5 w-full">
        {machines.map((machine) => {
          const { num: machineNum, name: machineName, model: modelName, output } = machine;
          const theme = SHUT_DOWN_THEME;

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
                  process: 'Manual Crimping',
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
                <span className="text-3xl font-black text-slate-900">{output}</span>
                <span className="text-sm font-bold text-slate-600"> pcs/hr</span>
              </div>

              <div
                className={`flex items-center justify-between gap-2 text-xs pt-3 border-t ${theme.divider}`}
              >
                <span className="text-[11px] font-mono text-slate-500 truncate">
                  Not Connected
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
