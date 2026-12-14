import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Filter, Plus, X, Loader2, Lock, ChevronDown, Trash2, SlidersHorizontal, AlertTriangle, Repeat, Calendar } from "lucide-react";
import { toast } from "sonner";
import {
  addProjectToPlan,
  addRowToProject,
  carryForwardCostSavingRow,
  createCarryForwardYear,
  deleteCarryForwardRow,
  deleteCarryForwardYear,
  deleteCostSavingRow,
  fetchCarryForwardPlan,
  fetchDepartmentsList,
  fetchPlanSheet,
  updateCarryForwardRow,
  updateCostSavingRow,
} from "@/services/api/costSavingApi.js";

const MONTH_PREFIXES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function sumValues(arr) {
  if (!Array.isArray(arr)) return 0;
  return arr.reduce((acc, v) => {
    const n = Number(v);
    return acc + (Number.isFinite(n) && v !== "" && v !== "-" ? n : 0);
  }, 0);
}

function AutoGrowTextarea({ defaultValue, onBlur, placeholder, className }) {
  const ref = useRef(null);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    resize();
  }, [defaultValue, resize]);

  return (
    <textarea
      ref={ref}
      rows={1}
      defaultValue={defaultValue}
      onInput={resize}
      onBlur={onBlur}
      placeholder={placeholder}
      className={className}
    />
  );
}

function AutoGrowInput({ defaultValue = "", onBlur, className = "", minChars = 6 }) {
  const [val, setVal] = useState(defaultValue ?? "");

  useEffect(() => {
    setVal(defaultValue ?? "");
  }, [defaultValue]);

  const charCount = Math.max(minChars, String(val ?? "").length + 2);

  return (
    <input
      type="text"
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={(e) => onBlur?.(e)}
      style={{ minWidth: `${charCount}ch` }}
      className={className}
    />
  );
}

export default function YearlyCostSavingDetailTable({
  selectedPlan,
  selectedUnit,
  onBack,
  allowAddProject = true,
  isCarryForward = false,
}) {
  const [sheet, setSheet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [cfYear, setCfYear] = useState(String(new Date().getFullYear()));
  const [isNewYearModalOpen, setIsNewYearModalOpen] = useState(false);
  const [newYearInput, setNewYearInput] = useState(String(new Date().getFullYear() + 1));
  const [creatingNewYear, setCreatingNewYear] = useState(false);
  const [isDeleteYearModalOpen, setIsDeleteYearModalOpen] = useState(false);
  const [deletingYear, setDeletingYear] = useState(false);
  const [showRowActions, setShowRowActions] = useState(false);
  const [rowToDelete, setRowToDelete] = useState(null);
  const [deletingRow, setDeletingRow] = useState(false);

  // Add Project modal
  const [isAddProjOpen, setIsAddProjOpen] = useState(false);
  const [dbDepartments, setDbDepartments] = useState([]);
  const [deptInput, setDeptInput] = useState("");
  const [isDeptDropdownOpen, setIsDeptDropdownOpen] = useState(false);
  const [rowCount, setRowCount] = useState(3);
  const [projSubmitting, setProjSubmitting] = useState(false);

  // Auto-collapse sidebar while sheet is open
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("cms-sidebar-collapse", { detail: true }));
    return () => {
      if (window.innerWidth >= 820) {
        window.dispatchEvent(new CustomEvent("cms-sidebar-collapse", { detail: false }));
      }
    };
  }, []);

  const loadSheet = useCallback(async () => {
    if (!isCarryForward && !selectedPlan?.id) return;
    setLoading(true);
    try {
      const data = isCarryForward
        ? await fetchCarryForwardPlan(selectedUnit, cfYear)
        : await fetchPlanSheet(selectedPlan.id);
      setSheet(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load plan sheet");
    } finally {
      setLoading(false);
    }
  }, [cfYear, isCarryForward, selectedPlan?.id, selectedUnit]);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  useEffect(() => {
    fetchDepartmentsList()
      .then((list) => setDbDepartments(list))
      .catch(() => setDbDepartments([]));
  }, []);

  const plan = sheet?.plan || selectedPlan;
  const projects = useMemo(() => sheet?.projects || [], [sheet]);
  const grandTotal = sheet?.grandTotal || {
    investmentMinr: "",
    investmentActualMinr: "",
    plan: Array(12).fill("0.000"),
    actual: Array(12).fill("0.000"),
    planTotal: "0.000",
    actualTotal: "0.000",
  };

  const yearLabel = String(plan?.year || new Date().getFullYear());
  const yrSuffix = yearLabel.slice(-2);
  const monthHeaders = MONTH_PREFIXES.map((m) => `${m}-${yrSuffix}`);

  const departmentNames = useMemo(() => {
    return Array.from(new Set(projects.map((p) => p.departmentName).filter(Boolean)));
  }, [projects]);

  const visibleProjects = useMemo(() => {
    if (deptFilter === "ALL") return projects;
    return projects.filter((p) => p.departmentName === deptFilter);
  }, [deptFilter, projects]);

  const filteredDepartments = useMemo(() => {
    const q = deptInput.trim().toLowerCase();
    if (!q) return dbDepartments;
    return dbDepartments.filter((d) => String(d.name || "").toLowerCase().includes(q));
  }, [dbDepartments, deptInput]);

  const handleOpenAddProject = () => {
    setDeptInput("");
    setIsDeptDropdownOpen(false);
    setRowCount(3);
    setIsAddProjOpen(true);
  };

  const handleAddProjectSubmit = async (e) => {
    e.preventDefault();
    const typed = deptInput.trim();
    if (!typed) {
      toast.error("Please select or type a department");
      return;
    }

    const matched = dbDepartments.find(
      (d) => String(d.name || "").trim().toLowerCase() === typed.toLowerCase()
    );
    const departmentId = matched ? matched.id : null;
    const departmentName = matched ? matched.name : typed;

    const alreadyExists = (sheet?.projects || []).some(
      (p) =>
        (departmentId && Number(p.departmentId) === Number(departmentId)) ||
        String(p.departmentName || "").trim().toLowerCase() === departmentName.toLowerCase()
    );
    if (alreadyExists) {
      toast.error(`Project for "${departmentName}" already exists in this plan.`);
      return;
    }

    setProjSubmitting(true);
    try {
      await addProjectToPlan(plan.id, {
        departmentId,
        departmentName,
        rowCount: Number(rowCount) || 1,
      });
      toast.success("Project added");
      setIsAddProjOpen(false);
      await loadSheet();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to add project");
    } finally {
      setProjSubmitting(false);
    }
  };

  const handleAddRow = async (projectId) => {
    try {
      await addRowToProject(projectId);
      toast.success("Row added");
      await loadSheet();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to add row");
    }
  };

  const handleConfirmDeleteRow = async () => {
    if (!rowToDelete?.row) return;
    setDeletingRow(true);
    try {
      if (isCarryForward) {
        await deleteCarryForwardRow(rowToDelete.row.id);
        toast.success("Carry forward row deleted");
      } else {
        const res = await deleteCostSavingRow(rowToDelete.row.id);
        toast.success(
          res?.data?.deletedProject ? "Last row deleted; project removed" : "Row deleted"
        );
      }
      setRowToDelete(null);
      await loadSheet();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete row");
    } finally {
      setDeletingRow(false);
    }
  };

  const handleCarryForwardRow = async (row) => {
    try {
      const res = await carryForwardCostSavingRow(row.id);
      if (res?.data?.alreadyExists) {
        toast.info(res.message || "Already in Carry Forward for this year");
      } else {
        toast.success(res?.message || "Row carried forward to Carry Forward table");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to carry forward row");
    }
  };

  const handleCreateNewYear = async (e) => {
    e.preventDefault();
    const yr = String(newYearInput || "").trim();
    if (!/^\d{4}$/.test(yr)) {
      toast.error("Please enter a valid 4-digit year (e.g. 2027)");
      return;
    }
    setCreatingNewYear(true);
    try {
      const res = await createCarryForwardYear({ unit: selectedUnit, targetYear: yr });
      toast.success(res?.message || `Created Carry Forward sheet for ${yr}`);
      setIsNewYearModalOpen(false);
      setCfYear(yr);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create new year");
    } finally {
      setCreatingNewYear(false);
    }
  };

  const handleDeleteCarryForwardYear = async () => {
    setDeletingYear(true);
    try {
      const res = await deleteCarryForwardYear({ unit: selectedUnit, year: cfYear });
      toast.success(res?.message || `Deleted Carry Forward data for ${cfYear}`);
      setIsDeleteYearModalOpen(false);
      setDeptFilter("ALL");
      const currentYr = String(new Date().getFullYear());
      if (cfYear !== currentYr) {
        setCfYear(currentYr);
      } else {
        await loadSheet();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete year");
    } finally {
      setDeletingYear(false);
    }
  };

  const handleSaveRowField = async (row, field, value, monthIdx = null) => {
    try {
      let payload = {};
      if (field === "planValues" && monthIdx !== null) {
        const next = [...(row.planValues || Array(12).fill(""))];
        if (next[monthIdx] === value) return;
        next[monthIdx] = value;
        payload = { planValues: next };
      } else if (field === "actualValues" && monthIdx !== null) {
        const next = [...(row.actualValues || Array(12).fill(""))];
        if (next[monthIdx] === value) return;
        next[monthIdx] = value;
        payload = { actualValues: next };
      } else {
        if (String(row[field] ?? "") === String(value)) return;
        payload = { [field]: value };
      }
      if (isCarryForward) {
        await updateCarryForwardRow(row.id, payload);
      } else {
        await updateCostSavingRow(row.id, payload);
      }
      await loadSheet();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update row");
    }
  };

  return (
    <div className="flex flex-col gap-5 text-base">
      {/* Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-sm font-bold text-slate-700 cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Back to List</span>
            </button>
          )}
          <div>
            <h3 className="text-xl font-black text-slate-900 m-0">
              {plan?.projectName || `Cost Saving - ${yearLabel}`} ({yearLabel})
            </h3>
            <p className="text-sm text-slate-500 m-0">
              {selectedUnit} Unit | Owner: <strong>{plan?.ownerName || "—"}</strong> |{" "}
              {sheet?.permissions?.fullAccess
                ? "Full Access (All Departments Editable)"
                : "Department-scoped Editing"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isCarryForward && (
            <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 shadow-xs">
              <Calendar size={18} className="text-blue-600 shrink-0" />
              <select
                value={cfYear}
                onChange={(e) => {
                  setDeptFilter("ALL");
                  setCfYear(e.target.value);
                }}
                className="bg-transparent text-sm font-bold text-slate-800 outline-none cursor-pointer pr-2 min-w-[72px]"
              >
                {(sheet?.availableYears || [cfYear]).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          )}

          {departmentNames.length > 0 && (
            <div className="flex items-center gap-2">
              <Filter size={17} className="text-slate-400" />
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-800 outline-none cursor-pointer shadow-xs"
              >
                <option value="ALL">All Departments</option>
                {departmentNames.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isCarryForward && (
            <>
              <button
                type="button"
                onClick={() => {
                  setNewYearInput(String(Number(cfYear) + 1));
                  setIsNewYearModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold border-none cursor-pointer shadow-sm"
              >
                <Plus size={17} />
                <span>Create Year</span>
              </button>

              {sheet?.permissions?.fullAccess && (sheet?.projects?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setIsDeleteYearModalOpen(true)}
                  title={`Delete all Carry Forward data for ${cfYear}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-bold border border-rose-200 cursor-pointer shadow-xs"
                >
                  <Trash2 size={16} />
                  <span>Delete {cfYear}</span>
                </button>
              )}
            </>
          )}

          {allowAddProject && (
            <button
              type="button"
              onClick={handleOpenAddProject}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold border-none cursor-pointer shadow-sm"
            >
              <Plus size={17} />
              <span>Add Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Sheet Table (Frozen Sticky Headers) */}
      <div className="bg-white border border-slate-300 rounded-2xl shadow-sm overflow-hidden">
        {loading && !sheet ? (
          <div className="p-12 text-center text-slate-400">
            <span className="inline-flex items-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              Loading Cost Saving Sheet...
            </span>
          </div>
        ) : (
          <div className="overflow-y-auto overflow-x-auto max-h-[75vh]">
            <table className="w-full border-collapse text-base">
              <thead className="sticky top-0 z-20 bg-slate-100 shadow-sm">
                <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                  {isCarryForward && (
                    <th rowSpan={2} className="border-r border-slate-300 px-1.5 py-2 text-center w-16 bg-amber-50/70 leading-tight">
                      Carry Forward From
                    </th>
                  )}
                  <th rowSpan={2} className="border-r border-slate-300 px-1 py-2 text-center w-14 bg-slate-100">
                    <div className="flex flex-col items-center gap-1">
                      <span>Sr. No</span>
                      <button
                        type="button"
                        onClick={() => setShowRowActions((prev) => !prev)}
                        title={showRowActions ? "Hide row actions" : "Show row actions"}
                        className={`inline-flex items-center justify-center w-7 h-6 rounded border cursor-pointer transition-colors ${showRowActions
                            ? "border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100"
                            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                      >
                        <SlidersHorizontal size={13} />
                      </button>
                    </div>
                  </th>
                  <th rowSpan={2} className="border-r border-slate-300 px-2 py-2 text-left min-w-[200px] bg-slate-100">
                    Items
                  </th>
                  <th rowSpan={2} className="border-r border-slate-300 px-1.5 py-2 text-center min-w-[80px] bg-slate-100">
                    Department
                  </th>
                  <th colSpan={2} className="border-r border-slate-300 px-1 py-1.5 text-center bg-amber-50">
                    Investment MINR
                  </th>
                  <th rowSpan={2} className="border-r border-slate-300 px-1 py-2 text-center min-w-[76px] bg-slate-100 leading-tight">
                    Total Plan saving
                  </th>
                  <th rowSpan={2} className="border-r border-slate-300 px-1 py-2 text-center min-w-[68px] bg-slate-100 leading-tight">
                    Plan Vs Actual
                  </th>
                  {monthHeaders.map((mh) => (
                    <th key={mh} rowSpan={2} className="border-r border-slate-300 px-1 py-2 text-center min-w-[68px] bg-slate-100 whitespace-nowrap">
                      {mh}
                    </th>
                  ))}
                  <th rowSpan={2} className="px-1.5 py-2 text-center min-w-[72px] bg-slate-200">
                    Total
                  </th>
                </tr>
                <tr className="bg-slate-100 text-slate-900 font-bold border-b-2 border-slate-400">
                  <th className="border-r border-slate-300 px-2 py-1.5 text-center min-w-[76px] text-blue-700 bg-amber-50/70">
                    Plan
                  </th>
                  <th className="border-r border-slate-300 px-2 py-1.5 text-center min-w-[76px] text-emerald-700 bg-amber-50/70">
                    Actual
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.map((project) => {
                  const editable = !!project.canEdit;
                  const rows = project.rows || [];
                  return (
                    <React.Fragment key={project.id}>
                      {rows.map((row, rowIdx) => {
                        const isRedBg = row.rowHighlight === "red";
                        const isPeachBg = row.rowHighlight === "peach";
                        const isYellowBg = row.rowHighlight === "yellow";
                        const isGreenBg = row.rowHighlight === "green";
                        const bgClass = isRedBg
                          ? "bg-red-600 text-white"
                          : isPeachBg
                            ? "bg-[#FBE5D6]"
                            : isYellowBg
                              ? "bg-[#FFF2CC]"
                              : isGreenBg
                                ? "bg-emerald-50/70"
                                : "";

                        return (
                          <React.Fragment key={row.id}>
                            <tr className={`border-b border-slate-200 ${bgClass || "hover:bg-slate-50/60"}`}>
                              {isCarryForward && (
                                <td rowSpan={2} className="border-r border-slate-300 px-2 py-2 text-center font-bold text-amber-800 bg-amber-50/40 align-middle">
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-xs">
                                    {row.carryForwardFromYear || "—"}
                                  </span>
                                </td>
                              )}
                              <td rowSpan={2} className="border-r border-slate-300 px-2 py-2 text-center font-bold align-middle">
                                <div className="flex flex-col items-center gap-1">
                                  <span>{row.srNo}</span>
                                  {showRowActions && editable && !isCarryForward && rowIdx === 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleAddRow(project.id)}
                                      title="Add row to this project"
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Plus size={11} />
                                      <span>Row</span>
                                    </button>
                                  )}
                                  {showRowActions && sheet?.permissions?.fullAccess && !isCarryForward && (
                                    <button
                                      type="button"
                                      onClick={() => handleCarryForwardRow(row)}
                                      title="Carry forward this row"
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Repeat size={11} />
                                      <span>CF</span>
                                    </button>
                                  )}
                                  {showRowActions && sheet?.permissions?.fullAccess && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRowToDelete({
                                          row,
                                          project,
                                          isLastRow: !isCarryForward && rows.length === 1,
                                        })
                                      }
                                      title="Delete this row"
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                                    >
                                      <Trash2 size={11} />
                                      <span>Del</span>
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td rowSpan={2} className={`border-r border-slate-300 px-2 py-1.5 align-middle ${row.isRed && !isRedBg ? "text-red-600 font-medium" : ""}`}>
                                {editable ? (
                                  <AutoGrowTextarea
                                    defaultValue={row.itemName}
                                    onBlur={(e) => handleSaveRowField(row, "itemName", e.target.value)}
                                    placeholder="Enter project item..."
                                    className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1.5 py-1 text-base outline-none resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug block"
                                  />
                                ) : (
                                  <span className="leading-snug whitespace-pre-wrap break-words block">{row.itemName || "—"}</span>
                                )}
                              </td>

                              <td rowSpan={2} className="border-r border-slate-300 px-2 py-2 text-center align-middle font-semibold">
                                <div className="inline-flex items-center gap-1">
                                  <span>{row.deptLabel || project.departmentName}</span>
                                  {!editable && <Lock size={11} className="text-slate-400" title="Locked to department users" />}
                                </div>
                              </td>

                              <td rowSpan={2} className="border-r border-slate-300 px-1.5 py-2 text-center align-middle">
                                {editable ? (
                                  <AutoGrowInput
                                    defaultValue={row.investmentMinr}
                                    onBlur={(e) => handleSaveRowField(row, "investmentMinr", e.target.value)}
                                    className="w-full text-center bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1 py-1 text-base text-blue-700 outline-none tabular-nums"
                                  />
                                ) : (
                                  <span className="text-blue-700 tabular-nums">{row.investmentMinr}</span>
                                )}
                              </td>

                              <td rowSpan={2} className="border-r border-slate-300 px-1.5 py-2 text-center align-middle">
                                {editable ? (
                                  <AutoGrowInput
                                    defaultValue={row.investmentActualMinr}
                                    onBlur={(e) => handleSaveRowField(row, "investmentActualMinr", e.target.value)}
                                    className="w-full text-center bg-transparent border border-transparent hover:border-slate-300 focus:border-emerald-500 focus:bg-white rounded px-1 py-1 text-base text-emerald-700 outline-none tabular-nums"
                                  />
                                ) : (
                                  <span className="text-emerald-700 tabular-nums">{row.investmentActualMinr}</span>
                                )}
                              </td>

                              <td rowSpan={2} className="border-r border-slate-300 px-1.5 py-2 text-center align-middle font-bold text-blue-700">
                                {editable ? (
                                  <AutoGrowInput
                                    defaultValue={row.totalPlanSaving}
                                    onBlur={(e) => handleSaveRowField(row, "totalPlanSaving", e.target.value)}
                                    className="w-full text-center bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1 py-1 text-base font-bold text-blue-700 outline-none tabular-nums"
                                  />
                                ) : (
                                  <span>{row.totalPlanSaving}</span>
                                )}
                              </td>

                              <td className="border-r border-slate-300 px-2 py-1.5 font-semibold text-blue-700">
                                Plan
                              </td>

                              {MONTH_PREFIXES.map((_, mIdx) => (
                                <td key={`p-${row.id}-${mIdx}`} className="border-r border-slate-200 px-1 py-1 text-right tabular-nums text-blue-700">
                                  {editable ? (
                                    <AutoGrowInput
                                      defaultValue={row.planValues?.[mIdx] ?? ""}
                                      onBlur={(e) => handleSaveRowField(row, "planValues", e.target.value, mIdx)}
                                      className="w-full text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1 py-0.5 text-[15px] text-blue-700 outline-none tabular-nums"
                                    />
                                  ) : (
                                    <span>{row.planValues?.[mIdx] || ""}</span>
                                  )}
                                </td>
                              ))}

                              <td className="px-2 py-1.5 text-right font-bold text-blue-800 bg-slate-50 tabular-nums">
                                {row.planRowTotal || (sumValues(row.planValues) > 0 ? sumValues(row.planValues).toFixed(3) : "")}
                              </td>
                            </tr>

                            <tr className={`border-b border-slate-300 ${bgClass || "hover:bg-slate-50/60"}`}>
                              <td className="border-r border-slate-300 px-2 py-1.5 font-semibold text-emerald-700">
                                Actual
                              </td>
                                {MONTH_PREFIXES.map((_, mIdx) => (
                                <td key={`a-${row.id}-${mIdx}`} className="border-r border-slate-200 px-1 py-1 text-right tabular-nums text-emerald-700">
                                  {editable ? (
                                    <AutoGrowInput
                                      defaultValue={row.actualValues?.[mIdx] ?? ""}
                                      onBlur={(e) => handleSaveRowField(row, "actualValues", e.target.value, mIdx)}
                                      className="w-full text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-emerald-500 focus:bg-white rounded px-1 py-0.5 text-[15px] text-emerald-700 outline-none tabular-nums"
                                    />
                                  ) : (
                                    <span>{row.actualValues?.[mIdx] || ""}</span>
                                  )}
                                </td>
                              ))}
                              <td className="px-2 py-1.5 text-right font-bold text-emerald-800 bg-slate-50 tabular-nums">
                                {row.actualRowTotal || (sumValues(row.actualValues) > 0 ? sumValues(row.actualValues).toFixed(3) : "")}
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      })}

                      {/* 4 Project Footer Rows: Plan, Actual, Cum-Plan, Cum-Actual */}
                      {project.footer && (
                        <>
                          <tr className="bg-[#DCE6F1] border-b border-slate-300 font-semibold">
                            {isCarryForward && <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />}
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-3 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2.5 py-1.5 text-center font-bold text-slate-900">
                              {project.departmentName}
                            </td>
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td className="border-r border-slate-300 px-2 py-1.5 text-blue-700">Plan</td>
                            {MONTH_PREFIXES.map((_, mIdx) => (
                              <td key={`pm-${project.id}-${mIdx}`} className="border-r border-slate-300 px-2 py-1.5 text-right text-blue-800 tabular-nums">
                                {project.footer.plan[mIdx]}
                              </td>
                            ))}
                            <td className="px-2 py-1.5 text-right font-extrabold text-blue-900 tabular-nums">
                              {project.footer.planTotal}
                            </td>
                          </tr>
                          <tr className="bg-[#DCE6F1] border-b border-slate-300 font-semibold">
                            <td className="border-r border-slate-300 px-2 py-1.5 text-emerald-700">Actual</td>
                            {MONTH_PREFIXES.map((_, mIdx) => (
                              <td key={`am-${project.id}-${mIdx}`} className="border-r border-slate-300 px-2 py-1.5 text-right text-emerald-800 tabular-nums">
                                {project.footer.actual[mIdx]}
                              </td>
                            ))}
                            <td className="px-2 py-1.5 text-right font-extrabold text-emerald-900 tabular-nums">
                              {project.footer.actualTotal}
                            </td>
                          </tr>

                          <tr className="bg-[#FFF2CC] border-b border-slate-300 font-bold">
                            {isCarryForward && <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />}
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-3 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2.5 py-1.5 text-center text-slate-900">
                              {project.departmentName}
                            </td>
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td className="border-r border-slate-300 px-2 py-1.5 text-blue-800">Cum-Plan</td>
                            {MONTH_PREFIXES.map((_, mIdx) => (
                              <td key={`cp-${project.id}-${mIdx}`} className="border-r border-slate-300 px-2 py-1.5 text-right text-blue-800 tabular-nums">
                                {project.footer.cumPlan[mIdx]}
                              </td>
                            ))}
                            <td className="px-2 py-1.5" />
                          </tr>
                          <tr className="bg-[#FFF2CC] border-b-[3px] border-slate-700 font-bold">
                            <td className="border-r border-slate-300 px-2 py-1.5 text-emerald-800">Cum-Actual</td>
                            {MONTH_PREFIXES.map((_, mIdx) => (
                              <td key={`ca-${project.id}-${mIdx}`} className="border-r border-slate-300 px-2 py-1.5 text-right text-slate-900 tabular-nums">
                                {project.footer.cumActual[mIdx]}
                              </td>
                            ))}
                            <td className="px-2 py-1.5" />
                          </tr>
                          <tr aria-hidden="true" className="bg-slate-200/70 border-b-[3px] border-slate-700">
                            <td colSpan={isCarryForward ? 21 : 20} className="h-1.5 p-0" />
                          </tr>
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>

              {/* Grand Total Plan & Actual Footer Rows (Always shown even when sheet is empty) */}
              {deptFilter === "ALL" && (
                <tfoot>
                  <tr className="bg-white border-t-2 border-slate-400 border-b border-slate-300 font-bold">
                    {isCarryForward && <td className="border-r border-slate-300 px-2 py-2.5" />}
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-3 py-2.5 text-center text-base text-blue-700 font-black">
                      Plan
                    </td>
                    <td className="border-r border-slate-300 px-2.5 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5 text-center text-blue-700 tabular-nums">
                      {grandTotal.investmentMinr}
                    </td>
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5 text-blue-700">Plan</td>
                    {MONTH_PREFIXES.map((_, mIdx) => (
                      <td key={`gt-p-${mIdx}`} className="border-r border-slate-300 px-2 py-2.5 text-right text-blue-700 tabular-nums">
                        {grandTotal.plan[mIdx]}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right text-blue-800 font-black bg-blue-50 tabular-nums">
                      {grandTotal.planTotal}
                    </td>
                  </tr>
                  <tr className="bg-white border-b-2 border-slate-400 font-bold">
                    {isCarryForward && <td className="border-r border-slate-300 px-2 py-2.5" />}
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-3 py-2.5 text-center text-base text-emerald-600 font-black">
                      Actual
                    </td>
                    <td className="border-r border-slate-300 px-2.5 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5 text-center text-emerald-700 tabular-nums">
                      {grandTotal.investmentActualMinr}
                    </td>
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5 text-emerald-700">Actual</td>
                    {MONTH_PREFIXES.map((_, mIdx) => (
                      <td key={`gt-a-${mIdx}`} className="border-r border-slate-300 px-2 py-2.5 text-right text-emerald-700 tabular-nums">
                        {grandTotal.actual[mIdx]}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right text-emerald-800 font-black bg-emerald-50 tabular-nums">
                      {grandTotal.actualTotal}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* Add Project Modal */}
      {isAddProjOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-[580px] w-full shadow-2xl">
            <div className="flex items-start justify-between pb-5 border-b border-slate-100">
              <div>
                <h3 className="text-xl font-black text-slate-900 m-0">Add Project</h3>
                <p className="text-sm text-slate-500 mt-1 m-0">
                  Choose a department and number of rows to add
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddProjOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 border-none bg-transparent cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddProjectSubmit} className="mt-5 flex flex-col gap-5">
              <div className="flex flex-col gap-2 relative">
                <label className="text-sm font-bold text-slate-700">Department *</label>
                <div className="relative">
                  <input
                    type="text"
                    value={deptInput}
                    onFocus={() => setIsDeptDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setIsDeptDropdownOpen(false), 150)}
                    onChange={(e) => {
                      setDeptInput(e.target.value);
                      setIsDeptDropdownOpen(true);
                    }}
                    placeholder="Select or type department name..."
                    className="w-full border border-slate-200 rounded-xl px-4 py-3 pr-10 text-base text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsDeptDropdownOpen((prev) => !prev);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 bg-transparent border-none p-0 cursor-pointer"
                    tabIndex={-1}
                  >
                    <ChevronDown size={18} />
                  </button>
                </div>

                {isDeptDropdownOpen && (
                  <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1.5">
                    {filteredDepartments.length > 0 ? (
                      filteredDepartments.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setDeptInput(d.name);
                            setIsDeptDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-2.5 text-base text-slate-800 hover:bg-blue-50 hover:text-blue-700 font-medium bg-transparent border-none cursor-pointer"
                        >
                          {d.name}
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-2.5 text-sm text-slate-500">
                        Use custom department:{" "}
                        <strong className="text-blue-700">"{deptInput.trim()}"</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-slate-700">Number of Rows *</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={rowCount}
                  onChange={(e) => setRowCount(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-base text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddProjOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={projSubmitting}
                  className="px-6 py-2.5 rounded-xl border-none bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
                >
                  {projSubmitting ? "Adding..." : "Add Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Row Confirmation Modal */}
      {rowToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-[440px] w-full shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 m-0">
                  {rowToDelete.isLastRow ? "Delete Last Row & Project?" : `Delete Row ${rowToDelete.row.srNo}?`}
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 m-0 leading-relaxed">
                  {rowToDelete.isLastRow ? (
                    <>
                      This is the last remaining row in{" "}
                      <strong>{rowToDelete.project.departmentName}</strong>. If you delete this row,
                      the <strong>whole project will be deleted</strong> from this sheet.
                    </>
                  ) : (
                    <>
                      Are you sure you want to delete row{" "}
                      <strong>{rowToDelete.row.srNo}</strong>
                      {rowToDelete.row.itemName ? ` (${rowToDelete.row.itemName})` : ""}?
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRowToDelete(null)}
                disabled={deletingRow}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRow}
                disabled={deletingRow}
                className="px-4 py-2 rounded-xl border-none bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
              >
                {deletingRow
                  ? "Deleting..."
                  : rowToDelete.isLastRow
                    ? "Delete Project"
                    : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Year Carry Forward Modal */}
      {isNewYearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-[440px] w-full shadow-2xl">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900 m-0">
                  Create New Carry Forward Year
                </h3>
                <p className="text-xs text-slate-500 mt-1 m-0">
                  Duplicates data from the immediate previous year while keeping each item&apos;s
                  original <strong>Carry Forward From</strong> year.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewYearModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 border-none bg-transparent cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateNewYear} className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700">New Year *</label>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(e.target.value)}
                  placeholder="e.g. 2027"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
                {/^\d{4}$/.test(String(newYearInput || "")) && (
                  <span className="text-[11px] text-slate-500">
                    Will copy all Carry Forward rows from{" "}
                    <strong>{Number(newYearInput) - 1}</strong> into{" "}
                    <strong>{newYearInput}</strong>.
                  </span>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewYearModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingNewYear}
                  className="px-5 py-2 rounded-xl border-none bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
                >
                  {creatingNewYear ? "Creating..." : "Duplicate & Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Carry Forward Year Confirmation Modal */}
      {isDeleteYearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-[440px] w-full shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-black text-slate-900 m-0">
                  Delete Carry Forward Year {cfYear}?
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 m-0 leading-relaxed">
                  Are you sure you want to delete the entire Carry Forward sheet for{" "}
                  <strong>{selectedUnit} Unit</strong> in <strong>{cfYear}</strong>? All rows for{" "}
                  <strong>{cfYear}</strong> will be permanently removed. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingYear}
                onClick={() => setIsDeleteYearModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingYear}
                onClick={handleDeleteCarryForwardYear}
                className="px-4 py-2 rounded-xl border-none bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
              >
                {deletingYear ? "Deleting..." : `Delete ${cfYear}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
