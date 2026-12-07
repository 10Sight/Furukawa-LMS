import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Wrench, FileQuestion } from 'lucide-react';

const YY8_PROCESSES = ['Ferrule Crimping'];

export default function Yy8Layout({ selectedUnitLocation = 'Gujrat' }) {
  const { unit } = useParams();
  const navigate = useNavigate();
  const currentUnit = unit || selectedUnitLocation;
  const isGujrat = currentUnit.toLowerCase() === 'gujrat';
  const [activeProcess, setActiveProcess] = useState('Ferrule Crimping');

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Top Breadcrumb & Back Bar */}
      <div className="flex flex-wrap items-center justify-between bg-white p-3 px-4 rounded-2xl border border-slate-200 shadow-sm gap-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 py-2 px-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer hover:bg-blue-100 transition-all shadow-sm"
          onClick={() => navigate(`/cms/man-machine-interlink/${currentUnit}`)}
          title="Back to Operational Units"
        >
          <ArrowLeft size={16} />
          <span>Back to Sections</span>
        </button>

        <div className="flex items-center gap-2 bg-slate-100 py-1.5 px-3.5 rounded-full text-xs font-medium flex-wrap">
          <button
            type="button"
            className="text-slate-500 font-semibold hover:text-blue-600 bg-transparent border-none p-0 cursor-pointer"
            onClick={() => navigate('/cms/man-machine-interlink')}
            title="Change Unit"
          >
            {currentUnit} Unit
          </button>
          <span className="text-slate-400">/</span>
          <span className="text-amber-700 font-bold">YY8 Line</span>
          {isGujrat && (
            <>
              <span className="text-slate-400">/</span>
              <span className="text-slate-900 font-bold">{activeProcess}</span>
            </>
          )}
        </div>
      </div>

      {!isGujrat ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-14 shadow-sm flex flex-col items-center justify-center text-center min-h-[350px]">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center mb-4">
            <FileQuestion size={32} />
          </div>
          <h3 className="text-xl font-black text-slate-800 tracking-tight m-0 mb-2">
            YY8 Line is configured for Gujrat Unit only
          </h3>
          <p className="text-sm text-slate-500 m-0 max-w-md leading-relaxed">
            No Ferrule Crimping processes are configured for the {currentUnit} Plant.
          </p>
        </div>
      ) : (
        <>
          {/* Process Filter Pill Tabs (matching C&C style) */}
          <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-full max-w-full overflow-x-auto whitespace-nowrap w-max">
            {YY8_PROCESSES.map((tabName) => {
              const isActive = activeProcess === tabName;
              return (
                <button
                  key={tabName}
                  type="button"
                  className={`border-none py-2 px-4 rounded-full text-xs font-semibold cursor-pointer inline-flex items-center gap-2 whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-sm font-bold'
                      : 'bg-transparent text-slate-500 hover:text-slate-900'
                  }`}
                  onClick={() => setActiveProcess(tabName)}
                >
                  {tabName}
                </button>
              );
            })}
          </div>

          {/* Top Banner: Ferrule Crimping Overview */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900 m-0">
                Ferrule Crimping — YY8 Line
              </h3>
              <p className="text-xs text-slate-500 m-0">
                Real-time status, health, and operational logs for Ferrule Crimping ({currentUnit} Plant)
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 py-1 px-3 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                0 Active Machines
              </span>
              <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 py-1 px-3 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Setup Pending
              </span>
            </div>
          </div>

          {/* Ferrule Crimping Content Card */}
          <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-14 shadow-sm flex flex-col items-center justify-center text-center min-h-[350px]">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center mb-4">
              <FileQuestion size={32} />
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-700 bg-amber-50 py-1 px-3 rounded-full mb-3">
              <Wrench size={14} />
              <span>Ferrule Crimping Process</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight m-0 mb-2">
              Ferrule Crimping — YY8 Line
            </h3>
            <p className="text-sm text-slate-500 m-0 max-w-md leading-relaxed">
              Machine checksheets and telemetry for{' '}
              <strong className="text-slate-800 font-bold">Ferrule Crimping</strong> on{' '}
              <strong className="text-slate-800 font-bold">YY8 Line</strong> ({currentUnit} Plant) will appear here once configured.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
