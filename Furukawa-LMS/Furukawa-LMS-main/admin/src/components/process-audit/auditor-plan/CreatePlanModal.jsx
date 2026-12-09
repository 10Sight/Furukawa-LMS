import React, { useEffect, useState } from 'react';
import { Calendar, Plus, X } from 'lucide-react';
import { FOLDERS } from '../shared/processAuditHelpers';

export default function CreatePlanModal({ isOpen, onClose, folderId, defaultUnit, onConfirm }) {
  const selectedFolder = FOLDERS.find((f) => f.id === folderId) || FOLDERS[2];
  const selectedFormKey = selectedFolder.formKey;
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState('');
  const [title, setTitle] = useState('');
  const unit = defaultUnit || 'Bawal';
  const [code, setCode] = useState('');
  const [revDate, setRevDate] = useState('');
  useEffect(() => {
    if (isOpen) { setYear(''); setTitle(''); setCode(''); setRevDate(''); }
  }, [isOpen, selectedFormKey]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const folder = FOLDERS.find((f) => f.formKey === selectedFormKey) || FOLDERS[2];
    onConfirm({
      folderId: folder.id,
      formKey: selectedFormKey,
      title: title.trim() || `${selectedFormKey} - ${year}`,
      year: Number(year),
      unit,
      code: code.trim(),
      revDate: revDate.trim(),
      description: `Created for Year ${year} â€¢ ${unit}`,
    });
  };

  const quickYears = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Create New Audit Plan / Document</h3>
              <p className="text-xs text-slate-500">Configure annual plans by year or create new document records</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Plan Year
              </label>
              <div className="flex items-center gap-1">
                {quickYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYear(y)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${year === y
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="number"
                min="2020"
                max="2035"
                value={year}
                onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Document Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Reference Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />

          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Revision / Effective Date
            </label>
            <input
              type="text"
              value={revDate}
              onChange={(e) => setRevDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Create & Open Form</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
