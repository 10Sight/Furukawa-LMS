import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Factory,
  ArrowLeft,
  MapPin,
  AlertCircle,
  Building2,
  CheckCircle2,
  Layers,
  ArrowRight
} from 'lucide-react';

export default function GujratEmptyCncPage() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-wrap items-center justify-between bg-white p-3 px-4 rounded-2xl border border-slate-200 shadow-sm gap-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 py-2 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all shadow-sm"
          onClick={() => navigate('/cms/man-machine-interlink/Gujrat')}
          title="Back to Operational Sections"
        >
          <ArrowLeft size={16} />
          <span>Back to Sections</span>
        </button>

        <div className="flex items-center gap-2 bg-slate-100 py-1.5 px-3.5 rounded-full text-xs font-medium">
          <span className="text-slate-500 font-semibold">Gujrat Unit</span>
          <span className="text-slate-400">/</span>
          <span className="text-blue-700 font-bold">C&C Section</span>
        </div>
      </div>

      {/* Main Section Details Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-10 shadow-sm">
        <div className="flex flex-col gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 bg-blue-50/80 py-1.5 px-3.5 rounded-full w-max">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            <span>Gujrat Unit</span>
            <span className="text-blue-300">•</span>
            <span>C&C Section</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight m-0">
            C&C Section (Cutting &amp; Crimping)
          </h2>
          <p className="text-sm text-slate-500 m-0 max-w-3xl leading-relaxed">
            Machine Checksheet parameters, terminal crimping inspection criteria and operational logs for{' '}
            <strong className="text-slate-700 font-semibold">Cutting &amp; Crimping</strong> in{' '}
            C&amp;C Section (Gujrat Plant).
          </p>
          <div className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 py-1.5 px-3.5 rounded-xl w-max">
            <AlertCircle size={14} />
            <span>No Machines Added to Gujrat Unit</span>
          </div>
        </div>
      </div>
    </div>
  );
}