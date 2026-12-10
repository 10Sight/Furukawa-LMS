import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileQuestion, Scissors } from 'lucide-react';

const Y2V_PROCESSES = [
  'Wire Cutting and Stripping',
  'Manual Crimping',
  'Sub Assy',
  'Grommet Connector Boot Installation',
  'Dimension Inspection',
  'Continuity Test',
  'With-Stand Voltage MARU VR',
  'Visual Inspection',
  'Line Report',
];

export default function Y2vLayout({ selectedUnitLocation = 'Gujrat' }) {
  const { unit } = useParams();
  const navigate = useNavigate();
  const currentUnit = unit || selectedUnitLocation;
  const [activeProcess, setActiveProcess] = useState(Y2V_PROCESSES[0]);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Navigation & Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-sm gap-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 py-2 px-4 rounded-xl border border-blue-200/80 bg-blue-50/70 text-blue-600 text-xs font-bold cursor-pointer hover:bg-blue-100/70 hover:border-blue-300 transition-all"
          onClick={() => navigate(`/cms/man-machine-interlink/${currentUnit}`)}
          title="Back to Operational Units"
        >
          <ArrowLeft size={15} />
          <span>Back to Sections</span>
        </button>

        <div className="flex items-center gap-2 bg-slate-100 py-1.5 px-3.5 rounded-full text-xs font-medium">
          <span className="text-slate-500 font-semibold">{currentUnit} Unit</span>
          <span className="text-slate-400">/</span>
          <span className="text-blue-600 font-bold">Y2V Line</span>
          <span className="text-slate-400">/</span>
          <span className="text-slate-800 font-bold">{activeProcess}</span>
        </div>
      </div>

      {/* Process Tabs Bar */}
      <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto">
        {Y2V_PROCESSES.map((process) => {
          const isActive = activeProcess === process;
          return (
            <button
              key={process}
              type="button"
              onClick={() => setActiveProcess(process)}
              className={`px-3.5 py-2 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-slate-900 font-bold shadow-sm border border-slate-200/70'
                  : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-white/50 border border-transparent'
              }`}
            >
              {process}
            </button>
          );
        })}
      </div>

      {/* Process Overview Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl px-6 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight m-0">
            {activeProcess} Process Overview
          </h2>
          <p className="text-xs text-slate-500 m-0">
            Real-time status, health, and operational logs for {activeProcess} ({currentUnit} Plant)
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            0 Active Machines
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Setup Pending
          </span>
        </div>
      </div>

      {/* Empty Checksheets Placeholder Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-10 sm:p-16 shadow-sm flex flex-col items-center justify-center text-center min-h-[340px]">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-400 mb-4">
          <FileQuestion size={26} />
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 mb-3">
          <Scissors size={13} />
          {activeProcess} Process
        </span>

        <h3 className="text-xl font-extrabold text-slate-900 tracking-tight m-0 mb-2">
          Checksheets are not added
        </h3>

        <p className="text-xs sm:text-sm text-slate-500 m-0 max-w-md leading-relaxed">
          The operational checksheets and machines for{' '}
          <strong className="text-slate-700 font-semibold">{activeProcess}</strong> have not been
          configured for the {currentUnit} Plant yet.
        </p>
      </div>
    </div>
  );
}
