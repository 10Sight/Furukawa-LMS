import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Filter, Plus, X, Loader2, Lock, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
} from "recharts";
import {
  addProjectToPlan,
  addRowToProject,
  fetchDepartmentsList,
  fetchPlanSheet,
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

export default function YearlyCostSavingDetailTable({ selectedPlan, selectedUnit, onBack }) {
  const [sheet, setSheet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(new Date().getMonth());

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
    if (!selectedPlan?.id) return;
    setLoading(true);
    try {
      const data = await fetchPlanSheet(selectedPlan.id);
      setSheet(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load plan sheet");
    } finally {
      setLoading(false);
    }
  }, [selectedPlan?.id]);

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
    plan: Array(12).fill("0.000"),
    actual: Array(12).fill("0.000"),
    planTotal: "0.000",
    actualTotal: "0.000",
  };

  const yearLabel = String(plan?.year || "2026");
  const yrSuffix = yearLabel.slice(-2);
  const monthHeaders = MONTH_PREFIXES.map((m) => `${m}-${yrSuffix}`);

  const departmentNames = useMemo(() => {
    return Array.from(new Set(projects.map((p) => p.departmentName).filter(Boolean)));
  }, [projects]);

  const visibleProjects = useMemo(() => {
    if (deptFilter === "ALL") return projects;
    return projects.filter((p) => p.departmentName === deptFilter);
  }, [deptFilter, projects]);

  // Graph 1: Department-wise Projects (Projects Count, Saving Plan Total, Actual Total)
  const deptGraphData = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      const key = p.departmentName || "Other";
      if (!map.has(key)) {
        map.set(key, {
          department: key,
          "Projects Count": 0,
          "Saving Plan Total": 0,
          "Actual Total": 0,
        });
      }
      const entry = map.get(key);
      entry["Projects Count"] += (p.rows || []).length;
      entry["Saving Plan Total"] += Number(p.footer?.planTotal || 0);
      entry["Actual Total"] += Number(p.footer?.actualTotal || 0);
    }
    return Array.from(map.values()).map((d) => ({
      ...d,
      "Saving Plan Total": Number(d["Saving Plan Total"].toFixed(3)),
      "Actual Total": Number(d["Actual Total"].toFixed(3)),
    }));
  }, [projects]);

  // Graph 2: Month-wise Department Data (This Month Target, This Month Actual, Cum-Plan, Cum-Actual)
  const monthGraphData = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      const key = p.departmentName || "Other";
      if (!map.has(key)) {
        map.set(key, {
          department: key,
          "This Month Target": 0,
          "This Month Actual": 0,
          "Cum-Plan": 0,
          "Cum-Actual": 0,
        });
      }
      const entry = map.get(key);
      entry["This Month Target"] += Number(p.footer?.plan?.[selectedMonthIdx] || 0);
      entry["This Month Actual"] += Number(p.footer?.actual?.[selectedMonthIdx] || 0);
      entry["Cum-Plan"] += Number(p.footer?.cumPlan?.[selectedMonthIdx] || 0);
      entry["Cum-Actual"] += Number(p.footer?.cumActual?.[selectedMonthIdx] || 0);
    }
    return Array.from(map.values()).map((d) => ({
      ...d,
      "This Month Target": Number(d["This Month Target"].toFixed(3)),
      "This Month Actual": Number(d["This Month Actual"].toFixed(3)),
      "Cum-Plan": Number(d["Cum-Plan"].toFixed(3)),
      "Cum-Actual": Number(d["Cum-Actual"].toFixed(3)),
    }));
  }, [projects, selectedMonthIdx]);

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
      await updateCostSavingRow(row.id, payload);
      await loadSheet();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update row");
    }
  };

  return (
    <div className="flex flex-col gap-5 text-sm">
      {/* Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Back to List</span>
          </button>
          <div>
            <h3 className="text-lg font-black text-slate-900 m-0">
              {plan?.projectName || `Cost Saving - ${yearLabel}`} ({yearLabel})
            </h3>
            <p className="text-xs text-slate-500 m-0">
              {selectedUnit} Unit | Owner: <strong>{plan?.ownerName || "—"}</strong> |{" "}
              {sheet?.permissions?.fullAccess
                ? "Full Access (All Departments Editable)"
                : "Department-scoped Editing"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {departmentNames.length > 0 && (
            <div className="flex items-center gap-2">
              <Filter size={15} className="text-slate-400" />
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none cursor-pointer"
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

          <button
            type="button"
            onClick={handleOpenAddProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold border-none cursor-pointer shadow-sm"
          >
            <Plus size={15} />
            <span>Add Project</span>
          </button>
        </div>
      </div>

      {/* Analytics Graphs (Above Table) */}
      {projects.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Graph 1: Department-wise Projects */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-3 m-0">
              Department-wise Projects (Count, Saving Plan Total & Actual Total)
            </h4>
            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptGraphData} margin={{ top: 24, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="department" tick={{ fontSize: 12, fontWeight: 700, fill: "#1e293b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
                  <Bar dataKey="Projects Count" fill="#6366f1" radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="Projects Count" position="top" style={{ fontSize: 11, fontWeight: 700, fill: "#4338ca" }} />
                  </Bar>
                  <Bar dataKey="Saving Plan Total" fill="#0ea5e9" radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="Saving Plan Total" position="top" style={{ fontSize: 11, fontWeight: 700, fill: "#0369a1" }} />
                  </Bar>
                  <Bar dataKey="Actual Total" fill="#10b981" radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="Actual Total" position="top" style={{ fontSize: 11, fontWeight: 700, fill: "#047857" }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Graph 2: Month-wise Department Performance */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider m-0">
                Month-wise Performance ({MONTH_PREFIXES[selectedMonthIdx]}-{yrSuffix})
              </h4>
              <select
                value={selectedMonthIdx}
                onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 outline-none cursor-pointer"
              >
                {MONTH_PREFIXES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}-{yrSuffix}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthGraphData} margin={{ top: 24, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="department" tick={{ fontSize: 12, fontWeight: 700, fill: "#1e293b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit=" M" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
                  <Bar dataKey="This Month Target" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="This Month Actual" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Cum-Plan" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Cum-Actual" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Main Sheet Table */}
      <div className="bg-white border border-slate-300 rounded-2xl shadow-sm overflow-hidden">
        {loading && !sheet ? (
          <div className="p-12 text-center text-slate-400">
            <span className="inline-flex items-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              Loading Cost Saving Sheet...
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px] min-w-[1400px]">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-400">
                  <th className="border-r border-slate-300 px-2.5 py-3 text-center w-20">Sr. No</th>
                  <th className="border-r border-slate-300 px-3 py-3 text-left min-w-[270px]">Items</th>
                  <th className="border-r border-slate-300 px-2.5 py-3 text-center w-28">Department</th>
                  <th className="border-r border-slate-300 px-2 py-3 text-center w-24">Investment MINR</th>
                  <th className="border-r border-slate-300 px-2 py-3 text-center w-24">Total Plan saving</th>
                  <th className="border-r border-slate-300 px-2 py-3 text-center w-24">Plan Vs Actual</th>
                  {monthHeaders.map((mh) => (
                    <th key={mh} className="border-r border-slate-300 px-2 py-3 text-center min-w-[68px]">
                      {mh}
                    </th>
                  ))}
                  <th className="px-2.5 py-3 text-center min-w-[76px] bg-slate-200/70">Total</th>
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
                              <td rowSpan={2} className="border-r border-slate-300 px-2 py-2 text-center font-bold align-middle">
                                <div className="flex flex-col items-center gap-1">
                                  <span>{row.srNo}</span>
                                  {rowIdx === 0 && editable && (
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
                                </div>
                              </td>

                              <td rowSpan={2} className={`border-r border-slate-300 px-2.5 py-2 align-middle ${row.isRed && !isRedBg ? "text-red-600 font-medium" : ""}`}>
                                {editable ? (
                                  <input
                                    type="text"
                                    defaultValue={row.itemName}
                                    onBlur={(e) => handleSaveRowField(row, "itemName", e.target.value)}
                                    placeholder="Enter project item..."
                                    className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1.5 py-1 text-[13px] outline-none"
                                  />
                                ) : (
                                  <span className="leading-snug">{row.itemName || "—"}</span>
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
                                  <input
                                    type="text"
                                    defaultValue={row.investmentMinr}
                                    onBlur={(e) => handleSaveRowField(row, "investmentMinr", e.target.value)}
                                    className="w-full text-center bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1 py-1 text-[13px] outline-none tabular-nums"
                                  />
                                ) : (
                                  <span>{row.investmentMinr}</span>
                                )}
                              </td>

                              <td rowSpan={2} className="border-r border-slate-300 px-1.5 py-2 text-center align-middle font-bold text-blue-700">
                                {editable ? (
                                  <input
                                    type="text"
                                    defaultValue={row.totalPlanSaving}
                                    onBlur={(e) => handleSaveRowField(row, "totalPlanSaving", e.target.value)}
                                    className="w-full text-center bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1 py-1 text-[13px] font-bold text-blue-700 outline-none tabular-nums"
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
                                    <input
                                      type="text"
                                      defaultValue={row.planValues?.[mIdx] ?? ""}
                                      onBlur={(e) => handleSaveRowField(row, "planValues", e.target.value, mIdx)}
                                      className="w-full text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1 py-0.5 text-[13px] text-blue-700 outline-none tabular-nums"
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
                                    <input
                                      type="text"
                                      defaultValue={row.actualValues?.[mIdx] ?? ""}
                                      onBlur={(e) => handleSaveRowField(row, "actualValues", e.target.value, mIdx)}
                                      className="w-full text-right bg-transparent border border-transparent hover:border-slate-300 focus:border-emerald-500 focus:bg-white rounded px-1 py-0.5 text-[13px] text-emerald-700 outline-none tabular-nums"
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
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-3 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2.5 py-1.5 text-center font-bold text-slate-900">
                              {project.departmentName}
                            </td>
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
                            <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-3 py-1.5" />
                            <td rowSpan={2} className="border-r border-slate-300 px-2.5 py-1.5 text-center text-slate-900">
                              {project.departmentName}
                            </td>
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
                            <td colSpan={19} className="h-1.5 p-0" />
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
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-3 py-2.5 text-center text-base text-blue-700 font-black">
                      Plan
                    </td>
                    <td className="border-r border-slate-300 px-2.5 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5 text-center text-blue-700 tabular-nums">
                      {grandTotal.investmentMinr}
                    </td>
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
                    <td className="border-r border-slate-300 px-2 py-2.5" />
                    <td className="border-r border-slate-300 px-3 py-2.5 text-center text-base text-emerald-600 font-black">
                      Actual
                    </td>
                    <td className="border-r border-slate-300 px-2.5 py-2.5" />
                    <td className="border-r border-slate-300 px-2 py-2.5" />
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
    </div>
  );
}
