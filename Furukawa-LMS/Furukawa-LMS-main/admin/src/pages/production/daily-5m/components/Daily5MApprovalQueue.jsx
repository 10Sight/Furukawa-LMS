import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from "date-fns";
import { Loader2, Search, ChevronLeft, ChevronRight, X, Eye, Info } from "lucide-react";
import axiosInstance from "@/services/requests/axiosInstance.js";
import { Button } from "@/components/common/ui/button.jsx";
import { Badge } from "@/components/common/ui/badge.jsx";
import { Input } from "@/components/forms/primitives/input.jsx";
import { Label } from "@/components/forms/primitives/label.jsx";
import { Switch } from "@/components/forms/primitives/switch.jsx";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/forms/primitives/select.jsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/tables/primitives/table.jsx";
import RowStatusCell from "./RowStatusCell.jsx";
import RejectedReasonsCell from "./RejectedReasonsCell.jsx";

const FORM_TYPE_LABELS = { standard: 'Assembly', src: 'SRC', crimping: 'Cutting & Crimping' };
const PAGE_SIZES = [10, 20, 50];
const EMPTY_MESSAGES = {
    pending: "No pending sheets match these filters.",
    approved: "No approved sheets match these filters.",
    rejected: "No rejected sheets match these filters.",
};
const GROUP_ORDER = ['own', 'routed', 'viewOnly'];

// Pending / Approved / Rejected list of Daily 5M sheets (GET /api/daily-5m/approvals/queue).
// Approvers get the sheets they may approve - their own departments plus any routed to them - and
// can switch on the sheets they can only view. Everyone else gets a view-only list of the sheets in
// their scope, their own submissions included. Filters reset the page; `refreshKey` changes (e.g.
// after returning from a sheet) refetch the current page.
const Daily5MApprovalQueue = ({ tab, refreshKey, onOpenRecord, onCounts }) => {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [approvableDepartments, setApprovableDepartments] = useState([]);
    const [groupTotals, setGroupTotals] = useState(null);
    const [scopeMode, setScopeMode] = useState(null);
    // null until the first response; false = view-only list
    const [canApproveAny, setCanApproveAny] = useState(null);
    const [actionableOnly, setActionableOnly] = useState(true);
    // Approvers only: also list the sheets they can only view (and their own submissions)
    const [showViewOnly, setShowViewOnly] = useState(false);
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
    useEffect(() => { setPage(1); }, [tab, deptFilter, sectionFilter, startDate, endDate, search, pageSize, showViewOnly]);

    useEffect(() => {
        const seq = ++requestSeq.current;
        const controller = new AbortController();
        const params = new URLSearchParams({ tab, limit: String(pageSize), offset: String((page - 1) * pageSize) });
        if (deptFilter !== 'all') params.set('departmentId', deptFilter);
        if (sectionFilter !== 'all') params.set('sectionId', sectionFilter);
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        if (search) params.set('search', search);
        if (showViewOnly) params.set('actionableOnly', 'false');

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
                setCanApproveAny(Boolean(body.canApproveAny));
                setActionableOnly(Boolean(body.actionableOnly));
                // Tab badges count what the user has to act on; the wider view-only list doesn't
                // change them
                if (body.counts && (body.actionableOnly || !body.canApproveAny)) onCounts?.(body.counts);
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
    }, [tab, deptFilter, sectionFilter, startDate, endDate, search, page, pageSize, refreshKey, showViewOnly]);

    // One pass: split a list into the server's disjoint groups (own / routed / view only), keeping
    // their order; entries without a group come from an older server and use isRouted
    const splitByGroup = (list) => {
        const groups = { own: [], routed: [], viewOnly: [] };
        for (const item of list) (groups[item.group] || (item.isRouted ? groups.routed : groups.own)).push(item);
        return groups;
    };
    const departmentGroups = useMemo(() => splitByGroup(approvableDepartments), [approvableDepartments]);
    const countFor = (counts) => (counts ? ` (${counts[tab] ?? 0})` : '');
    const sumCounts = (list) => (list.some(item => item.counts)
        ? { [tab]: list.reduce((sum, item) => sum + (item.counts?.[tab] ?? 0), 0) }
        : null);
    // Full admins see every department: the ones they aren't assigned to aren't necessarily routed
    const deptLabels = {
        own: 'My Departments',
        routed: scopeMode === 'ALL' ? 'Other Departments' : 'Routed to Me',
        viewOnly: canApproveAny ? 'Other Departments (View Only)' : 'Other Departments',
    };
    const sectionLabels = {
        own: 'My Sections',
        routed: scopeMode === 'ALL' ? 'Other Sections' : 'Routed to Me',
        viewOnly: canApproveAny ? 'Other Sections (View Only)' : 'Other Sections',
    };
    // In the approver's wider list, an own item they can't approve (e.g. routed elsewhere) says so
    const viewOnlyNote = (item) => (canApproveAny && item.isViewOnly && item.group !== 'viewOnly' ? ' · view only' : '');
    const renderItems = (list) => list.map(item => (
        <SelectItem key={item.id} value={item.id}>{item.name}{viewOnlyNote(item)}{countFor(item.counts)}</SelectItem>
    ));
    // The groups with their totals; a group with no items is left out
    const renderGroups = (groups, labels) => GROUP_ORDER.map(key => [groups[key], labels[key]])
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
    const sectionGroups = useMemo(() => splitByGroup(selectedDept?.sections || []), [selectedDept]);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const hasFilters = deptFilter !== 'all' || sectionFilter !== 'all' || startDate || endDate || searchInput;
    const clearFilters = () => {
        setDeptFilter('all');
        setSectionFilter('all');
        setStartDate('');
        setEndDate('');
        setSearchInput('');
    };

    const toggleViewOnly = (checked) => {
        // The department lists differ between the two modes
        setDeptFilter('all');
        setSectionFilter('all');
        setShowViewOnly(checked);
    };
    // Older servers don't send canApprove: every sheet they listed was approvable
    const canAct = (record) => record.canApprove ?? true;
    const reviewable = (record) => tab === 'pending' && canAct(record);
    const emptyMessage = tab === 'pending' && actionableOnly ? "No sheets are waiting for your approval." : EMPTY_MESSAGES[tab];

    return (
        <div className="space-y-4">
            {canApproveAny === false && (
                <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-sm text-blue-800">
                    <Info className="w-4 h-4 shrink-0" />
                    View only: you can follow the status of these sheets, but approving or rejecting them needs approval rights.
                </div>
            )}
            <div className="bg-white p-4 rounded-xl border-2 shadow-sm flex flex-wrap items-end gap-4">
                <div className="space-y-2 flex-1 min-w-[180px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">Source Department</Label>
                    <Select value={deptFilter} onValueChange={(value) => { setDeptFilter(value); setSectionFilter('all'); }}>
                        <SelectTrigger className="h-10"><SelectValue placeholder="All departments" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All departments{countFor(groupTotals?.all)}</SelectItem>
                            {renderGroups(departmentGroups, deptLabels)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2 flex-1 min-w-[180px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">Source Section</Label>
                    <Select value={sectionFilter} onValueChange={setSectionFilter} disabled={deptFilter === 'all'}>
                        <SelectTrigger className="h-10"><SelectValue placeholder="All sections" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All sections{countFor(selectedDept?.counts)}</SelectItem>
                            {renderGroups(sectionGroups, sectionLabels)}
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
                {canApproveAny && (
                    <div className="flex items-center gap-2 h-10">
                        <Switch id="d5m-queue-view-only" checked={showViewOnly} onCheckedChange={toggleViewOnly} />
                        <Label htmlFor="d5m-queue-view-only" className="text-sm text-slate-600 cursor-pointer">Include view-only sheets</Label>
                    </div>
                )}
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
                            <TableRow><TableCell colSpan={9} className="py-12 text-center text-slate-500">{emptyMessage}</TableCell></TableRow>
                        ) : records.map(record => (
                            <TableRow key={record.id} className={`cursor-pointer hover:bg-slate-50 ${loading ? 'opacity-60' : ''}`} onClick={() => onOpenRecord(record)}>
                                <TableCell className="font-mono text-xs text-slate-500">#{record.id}</TableCell>
                                <TableCell className="whitespace-nowrap">{record.date ? format(new Date(record.date), "dd MMM yyyy") : '—'}</TableCell>
                                <TableCell>
                                    <div className="flex flex-col gap-1">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-semibold text-slate-700">{record.departmentName || 'Department'}</span>
                                            {record.isRouted && <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">Routed</Badge>}
                                            {record.isOwnSubmission && <Badge variant="outline" className="text-[10px] bg-sky-50 text-sky-700 border-sky-200">My Sheet</Badge>}
                                            {canApproveAny && record.isViewOnly && <Badge variant="outline" className="text-[10px] bg-slate-100 text-slate-600 border-slate-200">View Only</Badge>}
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
                                        variant={reviewable(record) ? 'default' : 'outline'}
                                        className={reviewable(record) ? 'bg-blue-600 hover:bg-blue-700' : ''}
                                        onClick={(e) => { e.stopPropagation(); onOpenRecord(record); }}
                                    >
                                        {reviewable(record) ? 'Review & Approve' : canAct(record) ? 'Open' : <><Eye className="w-4 h-4 mr-1" /> View</>}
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
