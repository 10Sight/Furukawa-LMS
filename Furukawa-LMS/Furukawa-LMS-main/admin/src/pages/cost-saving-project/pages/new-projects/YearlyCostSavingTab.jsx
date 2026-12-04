import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  FolderOpen,
  Plus,
  Trash2,
  User,
  FileText,
  X,
} from "lucide-react";
import YearFolderCard from "../../../../components/cost-saving-project/YearFolderCard.jsx";
import {
  addYearlyPlan,
  deleteYearlyPlan,
  getYearlyPlans,
} from "../../data/costSavingStore.js";

export default function YearlyCostSavingTab({ selectedUnit }) {
  const [plans, setPlans] = useState(() => getYearlyPlans(selectedUnit));
  const [selectedYear, setSelectedYear] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setPlans(getYearlyPlans(selectedUnit));
    setSelectedYear(null);
  }, [selectedUnit]);

  const yearFolders = useMemo(() => {
    const groups = new Map();
    for (const plan of plans) {
      const yr = String(plan.year || "").trim() || "Unknown";
      if (!groups.has(yr)) groups.set(yr, []);
      groups.get(yr).push(plan);
    }
    return Array.from(groups.entries()).sort((a, b) =>
      b[0].localeCompare(a[0], undefined, { numeric: true })
    );
  }, [plans]);

  const activeYearPlans = useMemo(() => {
    if (!selectedYear) return [];
    return plans.filter((p) => String(p.year) === String(selectedYear));
  }, [plans, selectedYear]);

  const handleOpenCreate = () => {
    setProjectName("");
    setOwnerName("");
    setYear(selectedYear || String(new Date().getFullYear()));
    setFormError("");
    setIsModalOpen(true);
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!projectName.trim()) {
      setFormError("Please enter the Project Name.");
      return;
    }
    if (!ownerName.trim()) {
      setFormError("Please enter who did this project.");
      return;
    }
    if (!year.trim() || !/^\d{4}$/.test(year.trim())) {
      setFormError("Please enter a valid 4-digit Year (e.g. 2026).");
      return;
    }

    const updated = addYearlyPlan(selectedUnit, {
      projectName,
      ownerName,
      year,
    });
    setPlans(updated);
    setIsModalOpen(false);
  };

  const handleDelete = (id) => {
    const updated = deleteYearlyPlan(selectedUnit, id);
    setPlans(updated);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {selectedYear && (
            <button
              type="button"
              onClick={() => setSelectedYear(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-xs font-bold text-slate-700 cursor-pointer transition-all"
            >
              <ArrowLeft size={14} />
              <span>All Years</span>
            </button>
          )}
          <div>
            <h3 className="text-base font-black text-slate-900 m-0">
              {selectedYear
                ? `Yearly Cost Saving — ${selectedYear} (${selectedUnit} Unit)`
                : `Yearly Cost Saving (${selectedUnit} Unit)`}
            </h3>
            <p className="text-xs text-slate-500 m-0">
              {selectedYear
                ? `Showing ${activeYearPlans.length} project plan(s) for ${selectedYear}`
                : "Select a year folder or create a new yearly cost saving plan"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold border-none cursor-pointer shadow-sm transition-all"
        >
          <Plus size={15} />
          <span>Create Yearly Plan</span>
        </button>
      </div>

      {/* Folder View OR Selected Year Table */}
      {!selectedYear ? (
        yearFolders.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <FolderOpen size={28} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800 m-0">
                No Yearly Plans Created Yet
              </h4>
              <p className="text-xs text-slate-500 mt-1 mb-0">
                Click <strong>Create Yearly Plan</strong> to add your first cost saving project for {selectedUnit} Unit.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {yearFolders.map(([yr, items]) => (
              <YearFolderCard
                key={yr}
                year={yr}
                count={items.length}
                onClick={() => setSelectedYear(yr)}
              />
            ))}
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs text-left">
              <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5">#</th>
                  <th className="p-3.5">Project Name</th>
                  <th className="p-3.5">Who Did This Project</th>
                  <th className="p-3.5">Year</th>
                  <th className="p-3.5">Unit</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeYearPlans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No plans found for {selectedYear}.
                    </td>
                  </tr>
                ) : (
                  activeYearPlans.map((plan, idx) => (
                    <tr key={plan.id} className="hover:bg-slate-50">
                      <td className="p-3.5 font-bold text-slate-500">{idx + 1}</td>
                      <td className="p-3.5 font-bold text-slate-900">{plan.projectName}</td>
                      <td className="p-3.5 font-semibold text-slate-700">{plan.ownerName}</td>
                      <td className="p-3.5">
                        <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full font-bold text-[11px]">
                          {plan.year}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-600 font-semibold">{plan.unit}</td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(plan.id)}
                          title="Delete plan"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          <Trash2 size={12} />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Yearly Plan Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-[460px] w-full shadow-2xl">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900 m-0">
                  Create Yearly Plan
                </h3>
                <p className="text-xs text-slate-500 m-0">
                  Add a cost saving project for <strong>{selectedUnit} Unit</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 border-none bg-transparent cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 flex flex-col gap-4">
              {formError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <FileText size={13} className="text-blue-600" />
                  <span>Project Name *</span>
                </label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Enter project name"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <User size={13} className="text-blue-600" />
                  <span>Who Did This Project *</span>
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Enter person / team name"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Calendar size={13} className="text-blue-600" />
                  <span>Year *</span>
                </label>
                <input
                  type="number"
                  min="2000"
                  max="2100"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. 2026"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl border-none bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer shadow-sm"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
