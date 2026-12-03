import React from "react";
import { Folder, ChevronRight } from "lucide-react";

export default function YearFolderCard({ year, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative text-left w-full cursor-pointer bg-transparent border-none p-0 focus:outline-none"
    >
      {/* Folder Top Tab */}
      <div className="w-28 h-3.5 bg-amber-200 group-hover:bg-amber-300 rounded-t-xl border border-b-0 border-amber-300/90 ml-3 transition-colors" />

      {/* Folder Body */}
      <div className="bg-gradient-to-br from-amber-50 via-white to-amber-50/40 group-hover:from-amber-100/70 group-hover:to-amber-50 border border-amber-300/90 rounded-2xl rounded-tl-none p-5 shadow-sm group-hover:shadow-md group-hover:-translate-y-0.5 transition-all flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-amber-100 group-hover:bg-amber-200 text-amber-700 flex items-center justify-center shrink-0 transition-colors">
            <Folder size={24} className="fill-amber-300/60" />
          </div>
          <div>
            <div className="text-lg font-black text-slate-900 tracking-tight">
              {year}
            </div>
            <div className="text-xs font-semibold text-slate-500">
              {count} {count === 1 ? "Project Plan" : "Project Plans"}
            </div>
          </div>
        </div>
        <ChevronRight
          size={18}
          className="text-amber-600 group-hover:translate-x-0.5 transition-transform"
        />
      </div>
    </button>
  );
}
