import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from "date-fns";
import { Loader2, Search, ChevronLeft, ChevronRight, X } from "lucide-react";
import axiosInstance from "@/services/requests/axiosInstance.js";
import { Button } from "@/components/common/ui/button.jsx";
import { Badge } from "@/components/common/ui/badge.jsx";
import { Input } from "@/components/forms/primitives/input.jsx";
import { Label } from "@/components/forms/primitives/label.jsx";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/forms/primitives/select.jsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/tables/primitives/table.jsx";
import RowStatusCell from "./RowStatusCell.jsx";
import RejectedReasonsCell from "./RejectedReasonsCell.jsx";

const FORM_TYPE_LABELS = { standard: 'Assembly', src: 'SRC', crimping: 'Cutting & Crimping' };
const PAGE_SIZES = [10, 20, 50];
const EMPTY_MESSAGES = {
    pending: "No sheets are waiting for your approval.",
    approved: "No approved sheets match these filters.",
    rejected: "No rejected sheets match these filters.",
};

// Pending / Approved / Rejected list of the Daily 5M sheets this user may approve: their own
// departments plus any routed to them (GET /api/daily-5m/approvals/queue). Filters reset the page;
// `refreshKey` changes (e.g. after returning from a sheet) refetch the current page.
const Daily5MApprovalQueue = ({ tab, refreshKey, onOpenRecord, onCounts }) => {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [approvableDepartments, setApprovableDepartments] = useState([]);
    const [groupTotals, setGroupTotals] = useState(null);
    const [scopeMode, setScopeMode] = useState(null);
    const [deptFilter, setDeptFilter] = useState('all');
    const [sectionFilter, setSectionFilter] = useState('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [total, setTotal] = useState(0);
    const requestSeq = useRef(0);

    // Debounced search box
    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchInput.trim()), 400);
        return () => clearTimeout(timer);
    }, [searchInput]);

    // Any filter or tab change starts again from page 1
    useEffect(() => { setPage(1); }, [tab, deptFilter, sectionFilter, startDate, endDate, search, pageSize]);

    useEffect(() => {
        const seq = ++requestSeq.current;
        const controller = new AbortController();
        const params = new URLSearchParams({ tab, limit: String(pageSize), offset: String((page - 1) * pageSize) });
        if (deptFilter !== 'all') params.set('departmentId', deptFilter);
        if (sectionFilter !== 'all') params.set('sectionId', sectionFilter);
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        if (search) params.set('search', search);

        setLoading(true);
        setError(null);
        axiosInstance.get(`/api/daily-5m/approvals/queue?${params.toString()}`, { signal: controller.signal })
            .then((response) => {
                if (seq !== requestSeq.current) return; // a newer request has been sent since
                const body = response.data || {};
                // The page emptied (e.g. its sheets were just approved): go back to the first page
                if ((body.data || []).length === 0 && page > 1) {
                    setPage(1);
                    return;
                }
                setRecords(body.data || []);
                setTotal(body.pagination?.total || 0);
                setApprovableDepartments(body.approvableDepartments || []);
                setGroupTotals(body.groupTotals || null);
                setScopeMode(body.scopeMode || null);
                if (body.counts) onCounts?.(body.counts);
            })
            .catch((err) => {
                if (seq !== requestSeq.current || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
                setRecords([]);
                setTotal(0);
                setError(err?.response?.data?.message || "Failed to load the approval list.");
            })
            .finally(() => {
                if (seq === requestSeq.current) setLoading(false);
            });
        return () => controller.abort();
        // onCounts is a parent callback; refetching when it changes identity isn't wanted
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, deptFilter, sectionFilter, startDate, endDate, search, page, pageSize, refreshKey]);

    // One pass: split a list into the user's own items and the routed ones, keeping their order
    const splitByRouting = (list) => {
        const own = [];
        const routed = [];
        for (const item of list) (item.isRouted ? routed : own).push(item);
        return { own, routed };
    };
    const { own: ownDepartments, routed: routedDepartments } = useMemo(
        () => splitByRouting(approvableDepartments), [approvableDepartments]);
    const countFor = (counts) => (counts ? ` (${counts[tab] ?? 0})` : '');
    const sumCounts = (list) => (list.some(item => item.counts)
        ? { [tab]: list.reduce((sum, item) => sum + (item.counts?.[tab] ?? 0), 0) }
        : null);
    // Full admins see every department: the ones they aren't assigned to aren't necessarily routed
    const otherDeptLabel = scopeMode === 'ALL' ? 'Other Departments' : 'Routed to Me';
    const otherSectionLabel = scopeMode === 'ALL' ? 'Other Sections' : 'Routed to Me';
    const renderItems = (list) => list.map(item => (
        <SelectItem key={item.id} value={item.id}>{item.name}{countFor(item.counts)}</SelectItem>
    ));
    // Own and routed groups with their totals; a group with no items is left out
    const renderGroups = (own, routed, ownLabel, routedLabel) => [[own, ownLabel], [routed, routedLabel]]
        .filter(([list]) => list.length > 0)
        .map(([list, label]) => (
            <React.Fragment key={label}>
                <SelectSeparator />
                <SelectGroup>
                    <SelectLabel>{label}{countFor(sumCounts(list))}</SelectLabel>
                    {renderItems(list)}
                </SelectGroup>
            </React.Fragment>
        ));

    const selectedDept = approvableDepartments.find(d => d.id === deptFilter);
    const { own: ownSections, routed: routedSections } = useMemo(
        () => splitByRouting(selectedDept?.sections || []), [selectedDept]);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const hasFilters = deptFilter !== 'all' || sectionFilter !== 'all' || startDate || endDate || searchInput;
    const clearFilters = () => {
        setDeptFilter('all');
        setSectionFilter('all');
        setStartDate('');
        setEndDate('');
        setSearchInput('');
    };

    return (
        <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border-2 shadow-sm flex flex-wrap items-end gap-4">
                <div className="space-y-2 flex-1 min-w-[180px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">Source Department</Label>
                    <Select value={deptFilter} onValueChange={(value) => { setDeptFilter(value); setSectionFilter('all'); }}>
                        <SelectTrigger className="h-10"><SelectValue placeholder="All departments" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All departments{countFor(groupTotals?.all)}</SelectItem>
                            {renderGroups(ownDepartments, routedDepartments, 'My Departments', otherDeptLabel)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2 flex-1 min-w-[180px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">Source Section</Label>
                    <Select value={sectionFilter} onValueChange={setSectionFilter} disabled={deptFilter === 'all'}>
                        <SelectTrigger className="h-10"><SelectValue placeholder="All sections" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All sections{countFor(selectedDept?.counts)}</SelectItem>
                            {renderGroups(ownSections, routedSections, 'My Sections', otherSectionLabel)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2 min-w-[150px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">From</Label>
                    <Input type="date" className="h-10" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div className="space-y-2 min-w-[150px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">To</Label>
                    <Input type="date" className="h-10" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                <div className="space-y-2 flex-1 min-w-[200px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">Search</Label>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                        <Input className="h-10 pl-9" placeholder="ID, line, department, section, submitter" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
                    </div>
                </div>
                {hasFilters && (
                    <Button type="button" variant="ghost" className="h-10" onClick={clearFilters}>
                        <X className="w-4 h-4 mr-1" /> Clear
                    </Button>
                )}
            </div>

            <div className="bg-white rounded-xl border-2 shadow-sm overflow-hidden">
                <Table>
                    <TableHeader className="bg-slate-50">
                        <TableRow>
                            <TableHead className="w-20 font-bold">ID</TableHead>
                            <TableHead className="font-bold">Date</TableHead>
                            <TableHead className="font-bold">Department / Section</TableHead>
                            <TableHead className="font-bold">Form</TableHead>
                            <TableHead className="font-bold">Line / Shift</TableHead>
                            <TableHead className="font-bold">Submitted By</TableHead>
                            <TableHead className="font-bold">Row Status</TableHead>
                            <TableHead className="font-bold">Rejected Reason</TableHead>
                            <TableHead className="text-right font-bold">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading && records.length === 0 ? (
                            <TableRow><TableCell colSpan={9} className="py-12 text-center"><Loader2 className="w-6 h-6 animate-spin inline text-slate-400" /></TableCell></TableRow>
                        ) : error ? (
                            <TableRow><TableCell colSpan={9} className="py-12 text-center text-red-600">{error}</TableCell></TableRow>
                        ) : records.length === 0 ? (
                            <TableRow><TableCell colSpan={9} className="py-12 text-center text-slate-500">{EMPTY_MESSAGES[tab]}</TableCell></TableRow>
                        ) : records.map(record => (
                            <TableRow key={record.id} className={`cursor-pointer hover:bg-slate-50 ${loading ? 'opacity-60' : ''}`} onClick={() => onOpenRecord(record)}>
                                <TableCell className="font-mono text-xs text-slate-500">#{record.id}</TableCell>
                                <TableCell className="whitespace-nowrap">{record.date ? format(new Date(record.date), "dd MMM yyyy") : '—'}</TableCell>
                                <TableCell>
                                    <div className="flex flex-col gap-1">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-semibold text-slate-700">{record.departmentName || 'Department'}</span>
                                            {record.isRouted && <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">Routed</Badge>}
                                        </div>
                                        <span className="text-xs text-slate-500">{record.sectionName || '—'}</span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-sm">{FORM_TYPE_LABELS[record.formType] || record.formType}</TableCell>
                                <TableCell className="text-sm">{record.line || '—'}{record.shift ? ` / ${record.shift}` : ''}</TableCell>
                                <TableCell className="text-sm">{record.submittedByName || '—'}</TableCell>
                                <TableCell><RowStatusCell summary={record.rowStatusSummary} submitted={record.status === 'SUBMITTED'} /></TableCell>
                                <TableCell className="max-w-[220px]"><RejectedReasonsCell rejectedRows={record.rejectedRows} /></TableCell>
                                <TableCell className="text-right">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={tab === 'pending' ? 'default' : 'outline'}
                                        className={tab === 'pending' ? 'bg-blue-600 hover:bg-blue-700' : ''}
                                        onClick={(e) => { e.stopPropagation(); onOpenRecord(record); }}
                                    >
                                        {tab === 'pending' ? 'Review & Approve' : 'Open'}
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>

                {total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 border-t bg-slate-50/50 text-sm text-slate-500">
                        <div className="flex items-center gap-3">
                            <span>Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total}</span>
                            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                                <SelectTrigger className="h-8 w-[90px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {PAGE_SIZES.map(size => <SelectItem key={size} value={String(size)}>{size} / page</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>
                                <ChevronLeft className="w-4 h-4" />
                            </Button>
                            <span className="text-xs font-semibold text-slate-600">Page {page} of {totalPages}</span>
                            <Button type="button" variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage(p => p + 1)}>
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Daily5MApprovalQueue;
