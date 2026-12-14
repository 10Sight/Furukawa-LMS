import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  Calendar,
  Plus,
  Trash2,
  FileText,
  X,
  Loader2,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import {
  createYearlyPlan,
  deleteYearlyPlan,
  fetchYearlyPlans,
} from "@/services/api/costSavingApi.js";
import YearlyCostSavingDetailTable from "./YearlyCostSavingDetailTable.jsx";

export default function YearlyCostSavingTab({ selectedUnit }) {
  const { user } = useSelector((state) => state.auth);
  const hasFullCostSavingAccess = useMemo(() => {
    if (!user) return false;
    if (user.role === "ADMIN" || user.role === "SUPERADMIN") return true;
    const perms = [
      ...(Array.isArray(user.permissions) ? user.permissions : []),
      ...(Array.isArray(user.customRole?.permissions) ? user.customRole.permissions : []),
    ];
    return perms.includes("cost_saving:full_access");
  }, [user]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterYear, setFilterYear] = useState("ALL");
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [planToDelete, setPlanToDelete] = useState(null);
  const [deletingPlan, setDeletingPlan] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [formError, setFormError] = useState("");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchYearlyPlans({ unit: selectedUnit, year: "ALL" });
      setPlans(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load yearly plans");
    } finally {
      setLoading(false);
    }
  }, [selectedUnit]);

  useEffect(() => {
    setFilterYear("ALL");
    setSelectedPlan(null);
    loadPlans();
  }, [selectedUnit, loadPlans]);

  const availableYears = useMemo(() => {
    const yrs = Array.from(
      new Set(plans.map((p) => String(p.year || "").trim()).filter(Boolean))
    );
    return yrs.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  }, [plans]);

  const visiblePlans = useMemo(() => {
    const sorted = [...plans].sort((a, b) =>
      String(b.year || "").localeCompare(String(a.year || ""), undefined, {
        numeric: true,
      })
    );
    if (filterYear === "ALL") return sorted;
    return sorted.filter((p) => String(p.year) === String(filterYear));
  }, [plans, filterYear]);

  const handleOpenCreate = () => {
    setProjectName("");
    setYear(filterYear !== "ALL" ? filterYear : String(new Date().getFullYear()));
    setFormError("");
    setIsModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!projectName.trim()) {
      setFormError("Please enter the Project Name.");
      return;
    }
    if (!year.trim() || !/^\d{4}$/.test(year.trim())) {
      setFormError("Please enter a valid 4-digit Year (e.g. 2026).");
      return;
    }

    setSubmitting(true);
    try {
      await createYearlyPlan({
        unit: selectedUnit,
        projectName: projectName.trim(),
        year: year.trim(),
      });
      toast.success("Yearly plan created");
      setIsModalOpen(false);
      await loadPlans();
    } catch (err) {
      setFormError(err?.response?.data?.message || "Failed to create yearly plan");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!planToDelete) return;
    setDeletingPlan(true);
    try {
      await deleteYearlyPlan(planToDelete.id);
      toast.success("Yearly plan deleted");
      setPlanToDelete(null);
      await loadPlans();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete yearly plan");
    } finally {
      setDeletingPlan(false);
    }
  };

  if (selectedPlan) {
    return (
      <YearlyCostSavingDetailTable
        selectedPlan={selectedPlan}
        selectedUnit={selectedUnit}
        onBack={() => {
          setSelectedPlan(null);
          loadPlans();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black text-slate-900 m-0">
            Yearly Cost Saving Plan ({selectedUnit} Unit)
          </h3>
          <p className="text-sm text-slate-500 m-0">
            Showing {visiblePlans.length} project plan(s)
            {filterYear !== "ALL" ? ` for ${filterYear}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-700 outline-none cursor-pointer"
          >
            <option value="ALL">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          {hasFullCostSavingAccess && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold border-none cursor-pointer shadow-sm transition-all"
            >
              <Plus size={16} />
              <span>Create Yearly Plan</span>
            </button>
          )}
        </div>
      </div>

      {/* Table List View */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-base text-left">
            <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="p-3.5">#</th>
                <th className="p-3.5">Project Name</th>
                <th className="p-3.5">Owner</th>
                <th className="p-3.5">Year</th>
                <th className="p-3.5">Unit</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-400">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      Loading yearly plans...
                    </span>
                  </td>
                </tr>
              ) : visiblePlans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-400">
                    No yearly plans found for {selectedUnit} Unit
                    {filterYear !== "ALL" ? ` (${filterYear})` : ""}. Click{" "}
                    <strong>Create Yearly Plan</strong> to add one.
                  </td>
                </tr>
              ) : (
                visiblePlans.map((plan, idx) => (
                  <tr
                    key={plan.id}
                    onClick={() => setSelectedPlan(plan)}
                    className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                  >
                    <td className="p-3.5 font-bold text-slate-500">{idx + 1}</td>
                    <td className="p-3.5 font-bold text-blue-700">
                      <span className="inline-flex items-center gap-1.5 hover:underline">
                        <FileText size={15} className="text-blue-600 shrink-0" />
                        <span>{plan.projectName}</span>
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-slate-700">{plan.ownerName}</td>
                    <td className="p-3.5">
                      <span className="bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full font-bold text-sm hover:bg-amber-100">
                        {plan.year}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-600 font-semibold">{plan.unit}</td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlan(plan);
                          }}
                          title="Open sheet"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-sm font-bold cursor-pointer transition-colors"
                        >
                          <ExternalLink size={14} />
                          <span>Open Sheet</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlanToDelete(plan);
                          }}
                          title="Delete plan"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-bold cursor-pointer transition-colors"
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
                  Unit: <strong>{selectedUnit} Unit</strong> | Owner:{" "}
                  <strong>{user?.fullName || user?.userName || "Current User"}</strong>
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
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl border-none bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs font-bold text-white cursor-pointer shadow-sm"
                >
                  {submitting ? "Creating..." : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Plan Confirmation Modal */}
      {planToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-[420px] w-full shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 m-0">Delete Yearly Plan?</h3>
                <p className="text-xs text-slate-600 mt-1 m-0 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong>{planToDelete.projectName}</strong> ({planToDelete.year})? All projects
                  and rows inside this plan will be permanently deleted.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPlanToDelete(null)}
                disabled={deletingPlan}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingPlan}
                className="px-4 py-2 rounded-xl border-none bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
              >
                {deletingPlan ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
