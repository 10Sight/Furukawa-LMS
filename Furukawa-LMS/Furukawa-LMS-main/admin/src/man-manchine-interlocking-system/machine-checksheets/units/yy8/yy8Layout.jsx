import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';

const YY8_PROCESSES = ['Ferruel Crimping'];

const FERRUEL_COLUMNS = [
  'DATE',
  'Shift',
  'TIME',
  'Part Number',
  'Lot No.',
  'Circuit No.',
  'Wire Type',
  'Inner Ferruel',
  'Outer Ferruel',
  'Inner Ferruel Presence',
  'Outer Ferruel Presence',
  'Crimp Height Min.',
  'Crimp Height Max.',
  'Crimp Height Observed',
  'Pull Force Min.',
  'Pull Force Max.',
  'Pull Force Observe',
  'Crimping VIisual Check-1',
  'Crimping VIisual Check-2',
  'REMARK',
  'image',
];

const PAGE_SIZE = 20;

const DUMMY_FERRUEL_ROWS = [
  { date: '29-03-2025', shift: '', time: '16:35:01', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.25', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'NG', visualCheck2: '', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '16:41:03', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.25', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '16:41:52', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.25', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'NG', visualCheck2: '', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '16:43:06', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.25', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '16:44:35', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.25', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'NG', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '16:46:00', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.25', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '17:52:05', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'NG', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '17:55:35', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'NG', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '18:00:09', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '18:04:10', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '18:09:35', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '18:11:18', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '18:15:54', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.30', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '19:11:59', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.20', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '19:12:45', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.20', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '19:18:34', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.20', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'NG', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '19:38:01', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.22', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '19:42:41', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.22', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '19:44:21', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.22', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'NG', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '19:58:39', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.22', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'NG', visualCheck2: '', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '20:03:37', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.22', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'NG', visualCheck2: '', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '20:06:53', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,01,102', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.24', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: 'LOT OK', image: '' },
  { date: '29-03-2025', shift: '', time: '20:08:08', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.24', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
  { date: '29-03-2025', shift: '', time: '20:08:27', partNumber: '366N0-58U00-5', lotNo: 'B25477', circuitNo: '1,06,107', wireType: 'BEEXS', innerFerruel: 'FER-I828-1', outerFerruel: 'FER-O829-1', innerPresence: 'OK', outerPresence: 'OK', crimpMin: '6.15', crimpMax: '6.35', crimpObserved: '6.24', pullMin: '100', pullMax: '300', pullObserved: '177', visualCheck1: 'OK', visualCheck2: 'OK', remark: '', image: '' },
];

function getShiftFromTime(timeStr) {
  if (!timeStr) return '—';
  const [hh, mm] = String(timeStr).split(':').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return '—';
  const mins = hh * 60 + mm;
  if (mins >= 360 && mins < 870) return 'A';
  if (mins >= 870 && mins < 1380) return 'B';
  return 'C';
}

function renderStatusCell(val) {
  if (!val) return <span className="text-slate-300">—</span>;
  if (val === 'OK') {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        OK
      </span>
    );
  }
  if (val === 'NG') {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
        NG
      </span>
    );
  }
  return val;
}

export default function Yy8Layout({ selectedUnitLocation = 'Gujrat' }) {
  const { unit } = useParams();
  const navigate = useNavigate();
  const currentUnit = unit || selectedUnitLocation;
  const isGujrat = currentUnit.toLowerCase() === 'gujrat';
  const [activeProcess, setActiveProcess] = useState('Ferruel Crimping');
  const [currentPage, setCurrentPage] = useState(1);

  const totalRecords = DUMMY_FERRUEL_ROWS.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedRows = DUMMY_FERRUEL_ROWS.slice(startIndex, startIndex + PAGE_SIZE);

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
            No Ferruel Crimping processes are configured for the {currentUnit} Plant.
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
                Ferruel Crimping — YY8 Line
              </h3>
              <p className="text-xs text-slate-500 m-0">
                Real-time status, health, and operational logs for Ferruel Crimping ({currentUnit} Plant)
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 py-1 px-3 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                {DUMMY_FERRUEL_ROWS.length} Records
              </span>
            </div>
          </div>

          {/* Ferruel Crimping Data Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    {FERRUEL_COLUMNS.map((col) => (
                      <th
                        key={col}
                        className="px-2 py-2 font-bold border-r border-slate-200 last:border-r-0 whitespace-normal leading-tight align-bottom max-w-[92px]"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800 whitespace-nowrap">
                  {paginatedRows.map((row, idx) => (
                    <tr key={`${row.date}-${row.time}-${idx}`} className="hover:bg-slate-50/80">
                      <td className="px-2 py-2 border-r border-slate-100">{row.date}</td>
                      <td className="px-2 py-2 border-r border-slate-100 text-center font-bold text-blue-700">
                        {row.shift || getShiftFromTime(row.time)}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100 font-mono">{row.time}</td>
                      <td className="px-3 py-2 border-r border-slate-100 font-semibold">{row.partNumber}</td>
                      <td className="px-3 py-2 border-r border-slate-100">{row.lotNo}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right">{row.circuitNo}</td>
                      <td className="px-3 py-2 border-r border-slate-100">{row.wireType}</td>
                      <td className="px-3 py-2 border-r border-slate-100 font-mono">{row.innerFerruel}</td>
                      <td className="px-3 py-2 border-r border-slate-100 font-mono">{row.outerFerruel}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-center">
                        {renderStatusCell(row.innerPresence)}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100 text-center">
                        {renderStatusCell(row.outerPresence)}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right">{row.crimpMin}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right">{row.crimpMax}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right font-semibold">{row.crimpObserved}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right">{row.pullMin}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right">{row.pullMax}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-right font-semibold">{row.pullObserved}</td>
                      <td className="px-3 py-2 border-r border-slate-100 text-center">
                        {renderStatusCell(row.visualCheck1)}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100 text-center">
                        {renderStatusCell(row.visualCheck2)}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100">{row.remark || '—'}</td>
                      <td className="px-3 py-2">{row.image || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar (default 20 records per page) */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
              <span>
                Showing <strong>{startIndex + 1}</strong>–
                <strong>{Math.min(startIndex + PAGE_SIZE, totalRecords)}</strong> of{' '}
                <strong>{totalRecords}</strong> records
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      page === safePage
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {page}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
