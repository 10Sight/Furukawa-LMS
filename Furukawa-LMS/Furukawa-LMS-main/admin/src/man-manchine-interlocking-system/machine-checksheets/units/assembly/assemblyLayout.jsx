import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Boxes, ChevronRight, FileQuestion, Layers } from 'lucide-react';

const ASSEMBLY_LINES = [
  { srNo: 1, name: 'IP YHB-1', lineNo: 'L1', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 2, name: 'IP YHB-2', lineNo: 'L4', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 3, name: 'IP YHB-3', lineNo: 'L7', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 4, name: 'YHB Floor-1', lineNo: 'L3', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 5, name: 'YHB Floor-2', lineNo: 'L5', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 6, name: 'YHB Floor-3', lineNo: 'L6', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 7, name: 'YED-1', lineNo: 'LN', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 8, name: 'YED-2', lineNo: 'LO', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 9, name: 'YED-3', lineNo: 'L2', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'Ok', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 10, name: 'AS Door', lineNo: 'L9', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 11, name: 'DR Door', lineNo: 'LF', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 12, name: 'Small Fix Roof', lineNo: 'LC', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 13, name: 'Small Fix RR', lineNo: 'LD', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 14, name: 'Small Fix Bumper', lineNo: 'LB', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 15, name: 'Small Fix Fuel', lineNo: 'LE', unit: 'Bawal', stations: { Dimension: 'N/A', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'N/A', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 16, name: 'Small Fix Door Lamp', lineNo: 'LV', unit: 'Bawal', stations: { Dimension: 'N/A', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'N/A', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 17, name: 'YY8 Lid box', lineNo: 'LP', unit: 'Gujrat', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'N/A', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 18, name: 'YXA Ventilation', lineNo: 'LL', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'N/A', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 19, name: 'YWD FR Bumper', lineNo: 'L0', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'N/A', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 20, name: 'Back Door', lineNo: 'LJ', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'Ok', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
  { srNo: 21, name: 'ISUZU', lineNo: 'IJ', unit: 'Bawal', stations: { Dimension: 'Ok', ECT: 'Ok', 'H.V': 'N/A', COH: 'N/A', EMDEP: 'N/A', Optional: 'N/A', Visual: 'Ok', 'Re-Work': 'Ok' } },
];

export default function AssemblyLayout({ selectedUnitLocation = 'Bawal' }) {
  const { unit } = useParams();
  const navigate = useNavigate();
  const currentUnit = unit || selectedUnitLocation;

  const unitLines = useMemo(() => {
    const normalized = String(currentUnit || '').trim().toLowerCase();
    return ASSEMBLY_LINES.filter((l) => l.unit.toLowerCase() === normalized);
  }, [currentUnit]);

  const [selectedLineNo, setSelectedLineNo] = useState(null);
  const [activeStation, setActiveStation] = useState('');

  const selectedLine = useMemo(
    () => unitLines.find((l) => l.lineNo === selectedLineNo) || null,
    [unitLines, selectedLineNo]
  );

  const availableStations = useMemo(() => {
    if (!selectedLine) return [];
    return Object.entries(selectedLine.stations)
      .filter(([, val]) => val === 'Ok')
      .map(([name]) => name);
  }, [selectedLine]);

  const currentStation = availableStations.includes(activeStation)
    ? activeStation
    : availableStations[0] || '';

  const handleOpenLine = (line) => {
    const firstOk =
      Object.entries(line.stations).find(([, val]) => val === 'Ok')?.[0] || 'Re-Work';
    setSelectedLineNo(line.lineNo);
    setActiveStation(firstOk);
  };

  // Dedicated full-width line view (like C&C / YY8) once a line is clicked
  if (selectedLine) {
    return (
      <div className="flex flex-col gap-5 w-full">
        {/* Top Back & Breadcrumb Bar */}
        <div className="flex flex-wrap items-center justify-between bg-white p-3 px-4 rounded-2xl border border-slate-200 shadow-sm gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 py-2 px-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer hover:bg-blue-100 transition-all shadow-sm"
            onClick={() => setSelectedLineNo(null)}
            title="Back to Assembly Lines"
          >
            <ArrowLeft size={16} />
            <span>Back to Assembly Lines</span>
          </button>

          <div className="flex items-center gap-2 bg-slate-100 py-1.5 px-3.5 rounded-full text-xs font-medium flex-wrap">
            <span className="text-slate-500 font-semibold">{currentUnit} Unit</span>
            <span className="text-slate-400">/</span>
            <span className="text-emerald-700 font-bold">Assembly</span>
            <span className="text-slate-400">/</span>
            <span className="text-slate-700 font-bold">
              {selectedLine.name} ({selectedLine.lineNo})
            </span>
            {currentStation && (
              <>
                <span className="text-slate-400">/</span>
                <span className="text-slate-900 font-bold">{currentStation}</span>
              </>
            )}
          </div>
        </div>

        {/* Station Pill Tabs (only Ok stations + Re-Work at the end) */}
        <div>
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl max-w-full">
            {availableStations.map((stationName) => {
              const isActive = currentStation === stationName;
              return (
                <button
                  key={stationName}
                  type="button"
                  onClick={() => setActiveStation(stationName)}
                  className={`border-none py-2 px-4 rounded-full text-xs font-semibold cursor-pointer inline-flex items-center gap-2 whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-sm font-bold'
                      : 'bg-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {stationName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Station Content */}
        <div className="flex flex-col gap-5 w-full">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 m-0">
                {currentStation} — {selectedLine.name} ({selectedLine.lineNo})
              </h2>
              <p className="text-xs text-slate-500 m-0 mt-1">
                Station checksheets and operational status for{' '}
                <strong className="text-slate-700">{selectedLine.name}</strong> ({currentUnit} Plant)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Line: {selectedLine.lineNo}
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-10 sm:p-14 shadow-sm flex flex-col items-center justify-center text-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <FileQuestion size={24} />
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
              {currentStation} Station
            </span>
            <h3 className="text-lg font-extrabold text-slate-900 m-0">
              Checksheets are not added
            </h3>
            <p className="text-xs text-slate-500 m-0 max-w-md leading-relaxed">
              The operational checksheets and live telemetry for{' '}
              <strong className="text-slate-700">{currentStation}</strong> on{' '}
              <strong className="text-slate-700">{selectedLine.name}</strong> have not been configured yet.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Top Back & Breadcrumb Bar */}
      <div className="flex items-center justify-between bg-white p-3 px-4 rounded-2xl border border-slate-200 shadow-sm gap-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 py-2 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer hover:bg-blue-50 hover:border-blue-300 hover:text-blue-600 transition-all shadow-sm"
          onClick={() => navigate(`/cms/man-machine-interlink/${currentUnit}`)}
          title="Back to Operational Units"
        >
          <ArrowLeft size={16} />
          <span>Back to Sections</span>
        </button>

        <div className="flex items-center gap-2 bg-slate-100 py-1.5 px-3.5 rounded-full text-xs font-medium">
          <span className="text-slate-500 font-semibold">{currentUnit} Unit</span>
          <span className="text-slate-400">/</span>
          <span className="text-emerald-700 font-bold">Assembly</span>
        </div>
      </div>

      {/* Vertical Line Selection Sidebar + Prompt Panel */}
      <div className="flex flex-col lg:flex-row items-start gap-6 w-full">
        <aside className="w-full lg:w-auto lg:min-w-[340px] lg:max-w-[420px] bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-4 shadow-sm shrink-0">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              ASSEMBLY LINES ({unitLines.length})
            </span>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 py-0.5 px-2 rounded-full">
              {currentUnit}
            </span>
          </div>

          <div className="flex flex-col gap-2 max-h-[620px] overflow-y-auto pr-1">
            {unitLines.map((line) => (
              <button
                key={line.lineNo}
                type="button"
                onClick={() => handleOpenLine(line)}
                className="flex items-center gap-3 w-full p-3 border rounded-xl text-left cursor-pointer transition-all group bg-slate-50 border-slate-200 hover:bg-white hover:border-emerald-500 hover:translate-x-0.5 hover:shadow-sm"
              >
                <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-emerald-100 text-emerald-700">
                  <Boxes size={18} />
                </div>
                <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-slate-900 whitespace-nowrap">
                      {line.name}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 shrink-0">
                      {line.lineNo}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 truncate">
                    {Object.entries(line.stations)
                      .filter(([, val]) => val === 'Ok')
                      .map(([k]) => k)
                      .join(', ')}
                  </span>
                </div>
                <ChevronRight
                  size={16}
                  className="shrink-0 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all"
                />
              </button>
            ))}
          </div>
        </aside>

        {/* Right Prompt Panel */}
        <div className="flex-1 w-full bg-white border border-slate-200 rounded-3xl p-8 sm:p-10 shadow-sm min-h-[380px] flex flex-col justify-center">
          <div className="flex flex-col items-center justify-center text-center gap-3 py-8">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Layers size={28} />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 m-0">
              Please Select an Assembly Line for {currentUnit} Unit
            </h2>
            <p className="text-sm text-slate-500 m-0 max-w-md leading-relaxed">
              Choose a line from the vertical list on the left to open its station pages.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
