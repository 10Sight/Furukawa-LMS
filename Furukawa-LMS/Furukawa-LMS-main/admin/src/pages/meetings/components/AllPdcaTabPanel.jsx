import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/common/ui/card.jsx";
import { BarChart3, RefreshCw } from "lucide-react";
import pdcaApi from "@/services/api/pdcaApi.js";
import { listLPAWorkbooks } from "@/pages/lpa/lpaStore.js";
import { upgradeAssemblyRecord } from "@/components/lpa/assemblySheetUtils.js";
import { ccTemplate, upgradeCcTemplateRecord } from "@/pages/lpa/ccTemplate.js";
import LpaGraphSection from "@/components/lpa/LpaGraphSection.jsx";
import GlobalPdcaSheet from "./GlobalPdcaSheet.jsx";

const DUMMY_LPA_PDCA_IDS = new Set([
    "PDCA-LPA-CC-BAWAL",
    "PDCA-LPA-CC-GUJRAT",
    "PDCA-LPA-ASSEMBLY-BAWAL",
    "PDCA-LPA-ASSEMBLY-GUJRAT"
]);

const isDummyPdcaRecord = (rec) => {
    if (!rec) return true;
    const id = String(rec.id || rec.recordId || "").trim().toUpperCase();
    const title = String(rec.topic || rec.title || "").trim().toLowerCase();
    if (DUMMY_LPA_PDCA_IDS.has(id)) return true;
    if (title === "c&c - lpa observation (pdca)" || title === "assembly - lpa observation (pdca)") return true;
    return false;
};

const normalizeSection = (value) => {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "c&c" || raw === "cc") return "cc";
    if (raw === "assembly") return "assembly";
    return raw;
};

/**
 * The "All PDCA" tab of a department in Daily Meeting (MIS Portal).
 * Displays:
 *  1. PDCA Sheet Summary Table (click Sheet Topic or Open to view sheet in View-Only mode).
 *  2. LPA Graph Only (no LPA sheet/table).
 *  3. Single PDCA Graph.
 */
export default function AllPdcaTabPanel({ departmentName }) {
    const authUser = useSelector((state) => state.auth.user);
    const isAdmin = useMemo(
        () => authUser?.role === "SUPERADMIN" || authUser?.role === "ADMIN" || authUser?.isAdmin === 1 || authUser?.isAdmin === true,
        [authUser]
    );

    const [pdcaRecords, setPdcaRecords] = useState([]);
    const [pdcaLoading, setPdcaLoading] = useState(true);
    const [pdcaError, setPdcaError] = useState("");

    const [lpaWorkbooks, setLpaWorkbooks] = useState([]);
    const [lpaLoading, setLpaLoading] = useState(true);

    const fetchAllData = useCallback(async () => {
        // 1. Fetch all PDCA records across the portal (paginated)
        setPdcaLoading(true);
        setPdcaError("");
        try {
            const collected = [];
            let page = 1;
            let total = Infinity;
            while (collected.length < total) {
                const res = await pdcaApi.getRecords({ page, limit: 15 });
                const pageRecords = res?.records || (Array.isArray(res) ? res : []);
                if (!Array.isArray(pageRecords) || pageRecords.length === 0) break;
                collected.push(...pageRecords);
                total = typeof res?.total === "number" ? res.total : pageRecords.length;
                if (pageRecords.length < 15) break;
                page += 1;
            }
            setPdcaRecords(collected.filter((r) => r && !r.isDeleted && !isDummyPdcaRecord(r)));
        } catch (err) {
            console.error("Failed to load Global PDCA records:", err);
            setPdcaError(err?.message || "Failed to load PDCA records.");
        } finally {
            setPdcaLoading(false);
        }

        // 2. Fetch LPA workbooks for the LPA Graph only
        setLpaLoading(true);
        try {
            const workbooks = await listLPAWorkbooks();
            const realWorkbooks = (workbooks || []).filter((w) => w && !w.sampleData);
            setLpaWorkbooks(realWorkbooks);
        } catch (err) {
            console.error("Failed to load LPA workbooks for graph:", err);
            setLpaWorkbooks([]);
        } finally {
            setLpaLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    const lpaGraphRecords = useMemo(
        () =>
            lpaWorkbooks.map((r) =>
                normalizeSection(r.section) === "assembly"
                    ? upgradeAssemblyRecord(r)
                    : r.name === ccTemplate.name
                        ? upgradeCcTemplateRecord(r)
                        : r
            ),
        [lpaWorkbooks]
    );

    const lpaGraphNode = (
        <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                <BarChart3 className="h-4 w-4 text-indigo-600" />
                <span>LPA Performance Graph</span>
            </div>
            <LpaGraphSection
                records={lpaGraphRecords}
                loading={lpaLoading}
                selectedUnit=""
                isAdmin={isAdmin}
            />
        </div>
    );

    return (
        <Card className="border-slate-200/70 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-100 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-lg font-bold text-slate-800">All PDCA — Global View</CardTitle>
                        {departmentName && (
                            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                                {departmentName}
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={fetchAllData}
                        disabled={pdcaLoading || lpaLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                        title="Refresh PDCA & LPA data"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${pdcaLoading || lpaLoading ? "animate-spin" : ""}`} />
                        <span>Refresh</span>
                    </button>
                </div>
                <CardDescription>
                    Global PDCA Sheets (View-Only), LPA Performance Graph, and Daily PDCA Status Graph.
                </CardDescription>
            </CardHeader>

            <CardContent className="bg-slate-50/40 p-3 sm:p-4 space-y-5">
                {pdcaError ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
                        {pdcaError}
                    </div>
                ) : (
                    <GlobalPdcaSheet
                        records={pdcaRecords}
                        loading={pdcaLoading}
                        selectedDepartment="All Departments"
                        selectedUnit="All"
                        searchQuery=""
                        showDoneRows={false}
                        currentUser={authUser}
                        isAdmin={isAdmin}
                        lpaGraphNode={lpaGraphNode}
                    />
                )}
            </CardContent>
        </Card>
    );
}
