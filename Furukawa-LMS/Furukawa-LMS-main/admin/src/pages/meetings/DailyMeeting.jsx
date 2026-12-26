import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/common/ui/card.jsx";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/common/ui/tabs.jsx";
import { Switch } from "@/components/forms/primitives/switch.jsx";
import { Checkbox } from "@/components/forms/primitives/checkbox.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/common/ui/popover.jsx";
import { Button } from "@/components/common/ui/button.jsx";
import { Label } from "@/components/forms/primitives/label.jsx";
import { Input } from "@/components/forms/primitives/input.jsx";
import { Textarea } from "@/components/forms/primitives/textarea.jsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/common/ui/dialog.jsx";
import {
    AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter,
    AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel
} from "@/components/common/ui/alert-dialog.jsx";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/tables/primitives/table.jsx";
import {
    IconCalendar, IconFolder, IconChevronDown, IconChevronUp, IconSettings, IconLoader2, IconAlertCircle, IconEye,
    IconPlus, IconPencil, IconTrash, IconArrowLeft, IconClock, IconUser, IconCalendarEvent, IconLock, IconCopy
} from "@tabler/icons-react";
import {
    useGetDailyMeetingDepartmentsQuery, useGetDailyMeetingSectionsQuery,
    useGetDailyMeetingConfigQuery, useSaveDailyMeetingConfigMutation, useGetDailyMeetingHrTabDepartmentsQuery,
    useGetDailyMorningMeetingsQuery, useGetDailyMorningMeetingDetailQuery,
    useCreateDailyMorningMeetingMutation, useCloneDailyMorningMeetingMutation,
    useUpdateDailyMorningMeetingMutation, useDeleteDailyMorningMeetingMutation
} from "@/services/api/DepartmentApi.js";
import { toast } from "sonner";
import { cn } from "@/utils/classNames.js";
import ExcelClone from "@/components/tables/spreadsheet/ExcelClone.jsx";
import ExcelGraph from "@/components/tables/spreadsheet/ExcelGraph.jsx";
import ExcelErrorBoundary from "@/components/tables/spreadsheet/ErrorBoundary.jsx";

// Loaded on demand: the LPA page is large and only needed once the LPA tab is opened.
const LpaPage = React.lazy(() => import("@/pages/lpa/LpaPage.jsx"));
const LPA_VIEW_CONTEXT = { setIsFormView: () => { } };

// Daily HR Meeting reports, loaded on demand. They are plant-wide (not tied to one section),
// so they sit beside a department's section tabs rather than inside each section, and are
// switched on per department in Settings Configuration. The open one lives in ?view=.
const DailyHrMeeting = React.lazy(() => import("@/pages/meetings/DailyHrMeeting.jsx"));
const HR_VIEWS = [
    {
        key: "hr-meeting",
        configKey: "hrMeetingShutter",
        permission: "hr_meeting:read",
        lockedTab: "manpower",
        // Opens over the whole window, with a larger sheet, for reading out in the meeting.
        fullScreen: true,
        label: "Daily HR Meeting",
        description: "Daily Manpower Report: present headcount, overtime and gap against requirement, by department."
    },
    {
        key: "handover",
        configKey: "handoverShutter",
        permission: "hr_meeting:read",
        lockedTab: "handover",
        fullScreen: true,
        label: "Daily Handover Report",
        description: "Approved handovers by section and Dojo recruits by shift."
    }
];
const HR_VIEW_KEYS = new Set(HR_VIEWS.map((v) => v.key));

// Consolidated PDCA for the whole department, so it also sits beside the section tabs.
// Open to anyone who can open this page once the department's switch is on.
const AllPdcaTabPanel = React.lazy(() => import("@/pages/meetings/components/AllPdcaTabPanel.jsx"));
const ALL_PDCA_VIEW = {
    key: "all-pdca",
    configKey: "allPdcaShutter",
    label: "All PDCA",
    description: "Consolidated PDCA tracking and action items for this department."
};

// Every tab that can sit beside the section tabs, in display order.
const EXTRA_VIEWS = [...HR_VIEWS, ALL_PDCA_VIEW];
const EXTRA_VIEW_KEYS = new Set(EXTRA_VIEWS.map((v) => v.key));

const HrViewLoading = ({ label }) => (
    <div className="flex items-center justify-center py-20 text-slate-500 text-sm">
        <IconLoader2 className="w-5 h-5 animate-spin text-indigo-600 mr-2" />
        Loading {label}...
    </div>
);

// An HR report opened full screen: covers the whole window (app sidebar, navbar and the
// department list included), like an open meeting. Portaled to <body> so no ancestor's layout
// can clip it; z-40 keeps it under dialogs and popovers.
function HrViewFullScreen({ view, onBack }) {
    const { darkMode } = useSelector((state) => state.theme);

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = previous; };
    }, []);

    return createPortal(
        <div className={cn("fixed inset-0 z-40 overflow-auto p-3 space-y-2", darkMode ? "bg-slate-950" : "bg-slate-50")}>
            <div className="flex items-center gap-3">
                <Button variant="outline" size="sm" onClick={onBack} className="cursor-pointer flex items-center gap-1.5">
                    <IconArrowLeft className="w-4 h-4" /> Back
                </Button>
                <h2 className={cn("text-xl font-bold", darkMode ? "text-slate-100" : "text-slate-800")}>{view.label}</h2>
            </div>
            <React.Suspense fallback={<HrViewLoading label={view.label} />}>
                <DailyHrMeeting lockedTab={view.lockedTab} embedded fullScreen />
            </React.Suspense>
        </div>,
        document.body
    );
}

const formatMeetingDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(`${dateStr}T00:00:00`);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const formatMeetingTime = (timeStr) => {
    if (!timeStr) return "";
    const [h, m] = timeStr.split(":").map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
};

// Mirrors server/utils/dailyMeetingAccess.util.js — kept in sync so the UI hides
// actions the backend would reject anyway. This is a UX convenience only; the
// server independently re-checks every write, so this never needs to be trusted.
const isDailyMeetingAdmin = (user) => (
    user?.role === "SUPERADMIN" || user?.role === "ADMIN" || user?.isAdmin === 1 || user?.isAdmin === true
);

const hasPermission = (user, permission) => {
    if (isDailyMeetingAdmin(user)) return true;
    return !!user?.customRole?.permissions?.includes(permission);
};

// Reads are permission-only (no department/section lock); writes additionally
// require the user be assigned (directly or via their multi-assignment list)
// to both the section's department and the section itself.
const isUserAssignedToDeptAndSec = (user, departmentId, sectionId) => {
    if (isDailyMeetingAdmin(user)) return true;

    const userSectionIds = new Set([
        user?.sectionId != null ? String(user.sectionId) : null,
        ...(Array.isArray(user?.sections) ? user.sections.map(String) : [])
    ].filter(Boolean));
    const userDeptIds = new Set([
        user?.departmentId != null ? String(user.departmentId) : null,
        ...(Array.isArray(user?.departments) ? user.departments.map(String) : [])
    ].filter(Boolean));

    return userSectionIds.has(String(sectionId)) && userDeptIds.has(String(departmentId));
};

function CreateMeetingDialog({ open, onOpenChange, onCreate, isCreating }) {
    const [agenda, setAgenda] = useState("");
    const [description, setDescription] = useState("");
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        if (open) {
            setAgenda("");
            setDescription("");
            setNow(new Date());
        }
    }, [open]);

    const handleSubmit = () => {
        if (!agenda.trim()) {
            toast.error("Agenda is required.");
            return;
        }
        onCreate({ agenda: agenda.trim(), description: description.trim() });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>New Management Information System</DialogTitle>
                    <DialogDescription>Timestamped to right now — the date and time can't be changed.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Date</Label>
                            <Input readOnly disabled value={now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} className="bg-slate-50" />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Time</Label>
                            <Input readOnly disabled value={now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })} className="bg-slate-50" />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label>Agenda *</Label>
                        <Input value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder="e.g. Line 3 downtime review" />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Description</Label>
                        <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional notes for this meeting" />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={isCreating} className="bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer flex items-center gap-1.5">
                        {isCreating ? <IconLoader2 className="w-4 h-4 animate-spin" /> : null} Create & Open
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function EditDetailsDialog({ meeting, onOpenChange, onSave, isSaving }) {
    const [agenda, setAgenda] = useState("");
    const [description, setDescription] = useState("");
    const [meetingDate, setMeetingDate] = useState("");

    useEffect(() => {
        if (meeting) {
            setAgenda(meeting.agenda || "");
            setDescription(meeting.description || "");
            setMeetingDate(meeting.meetingDate || "");
        }
    }, [meeting]);

    const handleSubmit = () => {
        if (!agenda.trim()) {
            toast.error("Agenda is required.");
            return;
        }
        if (!meetingDate) {
            toast.error("Date is required.");
            return;
        }
        onSave({ agenda: agenda.trim(), description: description.trim(), meetingDate });
    };

    return (
        <Dialog open={!!meeting} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Edit Meeting Details</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <Label>Date *</Label>
                        <Input type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Agenda *</Label>
                        <Input value={agenda} onChange={(e) => setAgenda(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Description</Label>
                        <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={isSaving} className="bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer flex items-center gap-1.5">
                        {isSaving ? <IconLoader2 className="w-4 h-4 animate-spin" /> : null} Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Prefills from the source meeting's agenda/description (both editable before
// saving), but the date/time shown are always "now" — the clone is always
// timestamped at creation time, matching the server (which ignores any
// date/time the client might send and stamps it itself).
function CloneMeetingDialog({ meeting, onOpenChange, onClone, isCloning }) {
    const [agenda, setAgenda] = useState("");
    const [description, setDescription] = useState("");
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        if (meeting) {
            setAgenda(meeting.agenda || "");
            setDescription(meeting.description || "");
            setNow(new Date());
        }
    }, [meeting]);

    const handleSubmit = () => {
        if (!agenda.trim()) {
            toast.error("Agenda is required.");
            return;
        }
        onClone({ agenda: agenda.trim(), description: description.trim() });
    };

    return (
        <Dialog open={!!meeting} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Save As New Meeting</DialogTitle>
                    <DialogDescription>Creates a copy of "{meeting?.agenda}" — same spreadsheet, charts and cell comments, timestamped to right now.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Date</Label>
                            <Input readOnly disabled value={now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} className="bg-slate-50" />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Time</Label>
                            <Input readOnly disabled value={now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })} className="bg-slate-50" />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label>Agenda *</Label>
                        <Input value={agenda} onChange={(e) => setAgenda(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Description</Label>
                        <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={isCloning} className="bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer flex items-center gap-1.5">
                        {isCloning ? <IconLoader2 className="w-4 h-4 animate-spin" /> : <IconCopy className="w-4 h-4" />} Save As
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const MEETINGS_PAGE_SIZE = 10;

function MeetingsPagination({ page, totalPages, totalItems, onPageChange }) {
    if (totalItems === 0) return null;
    const from = (page - 1) * MEETINGS_PAGE_SIZE + 1;
    const to = Math.min(page * MEETINGS_PAGE_SIZE, totalItems);
    return (
        <div className="flex items-center justify-between gap-3 flex-wrap pt-3 text-xs text-slate-500">
            <span>Showing {from}–{to} of {totalItems}</span>
            <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-7 cursor-pointer" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</Button>
                <span className="font-medium text-slate-600">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" className="h-7 cursor-pointer" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>Next</Button>
            </div>
        </div>
    );
}

function MeetingsTable({ meetings, isLoading, onView, onEdit, onDeleteRequest, onCloneRequest, canUpdate, canDelete, canCreate, startIndex = 0, emptyText = "No meetings recorded yet." }) {
    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-10">
                <IconLoader2 className="w-6 h-6 animate-spin text-indigo-500" />
            </div>
        );
    }
    if (meetings.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-10 text-center bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                <IconCalendarEvent className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm text-slate-500">{emptyText}</p>
            </div>
        );
    }
    return (
        <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
            <Table>
                <TableHeader>
                    <TableRow className="bg-slate-50 hover:bg-slate-50">
                        <TableHead className="w-14">Sr. No.</TableHead>
                        <TableHead>Agenda</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="w-28">Date</TableHead>
                        <TableHead className="w-24">Time</TableHead>
                        <TableHead className="w-40">Created By</TableHead>
                        <TableHead className="w-24 text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {meetings.map((m, idx) => (
                        <TableRow key={m.id} className="cursor-pointer" onClick={() => onView(m)}>
                            <TableCell className="text-slate-500">{startIndex + idx + 1}</TableCell>
                            <TableCell className="font-medium text-slate-800">{m.agenda}</TableCell>
                            <TableCell className="text-slate-500 max-w-xs truncate">{m.description || "—"}</TableCell>
                            <TableCell className="text-slate-600 whitespace-nowrap">{formatMeetingDate(m.meetingDate)}</TableCell>
                            <TableCell className="text-slate-600 whitespace-nowrap">{formatMeetingTime(m.meetingTime)}</TableCell>
                            <TableCell className="text-slate-600">{m.createdByName || "—"}</TableCell>
                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end gap-1">
                                    {canUpdate && (
                                        <Button variant="ghost" size="icon" className="h-7 w-7 cursor-pointer" onClick={() => onEdit(m)} title="Edit spreadsheet">
                                            <IconPencil className="w-3.5 h-3.5 text-slate-500" />
                                        </Button>
                                    )}
                                    {canCreate && (
                                        <Button variant="ghost" size="icon" className="h-7 w-7 cursor-pointer" onClick={() => onCloneRequest(m)} title="Save As (Clone)">
                                            <IconCopy className="w-3.5 h-3.5 text-slate-500" />
                                        </Button>
                                    )}
                                    {canDelete && (
                                        <Button variant="ghost" size="icon" className="h-7 w-7 cursor-pointer" onClick={() => onDeleteRequest(m)} title="Delete meeting">
                                            <IconTrash className="w-3.5 h-3.5 text-red-500" />
                                        </Button>
                                    )}
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}

// Owns the ExcelClone ref + live sheet snapshot for one section's daily
// meetings: a list/view/edit space where each meeting gets its own
// independent spreadsheet + chart snapshot instead of one shared sheet.
function SectionMeetingSpace({ sectionId, departmentId, isLpaEnabled = false }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const authUser = useSelector((state) => state.auth.user);

    // Create/update/delete are gated by both the permission string AND the user
    // actually being assigned to this department+section; admins bypass the
    // assignment check. Read has no department/section lock (permission-only,
    // enforced by the route itself further up the tree).
    const canCreate = hasPermission(authUser, "daily_meeting:create") && isUserAssignedToDeptAndSec(authUser, departmentId, sectionId);
    const canUpdate = hasPermission(authUser, "daily_meeting:update") && isUserAssignedToDeptAndSec(authUser, departmentId, sectionId);
    const canDelete = hasPermission(authUser, "daily_meeting:delete") && isUserAssignedToDeptAndSec(authUser, departmentId, sectionId);

    // Meeting-workspace state (which tab, which meeting, view vs edit) lives in the
    // URL instead of component state, so a refresh (or a shared link) lands the user
    // back where they were instead of resetting to the section's meeting list.
    const rawTab = searchParams.get("mtab");
    // "all" was a separate tab before it was folded into the month filter; old
    // links to it still land on the meetings list.
    const activeTab = rawTab === "lpa" && isLpaEnabled ? "lpa" : "month";
    // Once opened, the LPA tab stays mounted (hidden) so unsaved LPA edits survive switching sub-tabs.
    const [lpaMounted, setLpaMounted] = useState(false);
    useEffect(() => { if (activeTab === "lpa") setLpaMounted(true); }, [activeTab]);
    const selectedMeetingId = searchParams.get("meeting") || null;
    // A URL edited by hand to force ?mode=edit still can't bypass canUpdate — this
    // downgrades to view instead of trusting the query string.
    const requestedMode = selectedMeetingId ? (searchParams.get("mode") === "edit" ? "edit" : "view") : "list";
    const mode = requestedMode === "edit" && !canUpdate ? "view" : requestedMode;

    const updateParams = useCallback((updates) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(updates).forEach(([key, value]) => {
            if (value === null || value === undefined) next.delete(key);
            else next.set(key, value);
        });
        setSearchParams(next);
    }, [searchParams, setSearchParams]);

    const [createOpen, setCreateOpen] = useState(false);
    const [editDetailsMeeting, setEditDetailsMeeting] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [cloneTarget, setCloneTarget] = useState(null);
    const [isGraphVisible, setIsGraphVisible] = useState(true);

    const { data: meetingsData, isLoading: isListLoading } = useGetDailyMorningMeetingsQuery({ sectionId }, { skip: !sectionId });
    const meetings = useMemo(() => meetingsData?.data || [], [meetingsData]);
    // Every meeting is listed by default. The month (?mmonth=YYYY-MM, kept in the
    // URL like the rest of the workspace state) and the search box only narrow it
    // when filled in. Search and page are local.
    const rawMonth = searchParams.get("mmonth");
    const monthFilter = /^\d{4}-\d{2}$/.test(rawMonth || "") ? rawMonth : "";
    const [searchText, setSearchText] = useState("");
    const [page, setPage] = useState(1);
    useEffect(() => { setPage(1); }, [monthFilter, searchText, sectionId]);

    const filteredMeetings = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        return meetings.filter((m) => {
            if (monthFilter && !String(m.meetingDate || "").startsWith(monthFilter)) return false;
            if (!q) return true;
            return [m.agenda, m.description, m.createdByName].some((v) => String(v || "").toLowerCase().includes(q));
        });
    }, [meetings, monthFilter, searchText]);
    const totalPages = Math.max(1, Math.ceil(filteredMeetings.length / MEETINGS_PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const pagedMeetings = useMemo(
        () => filteredMeetings.slice((currentPage - 1) * MEETINGS_PAGE_SIZE, currentPage * MEETINGS_PAGE_SIZE),
        [filteredMeetings, currentPage]
    );

    const { data: meetingDetail, isFetching: isDetailLoading } = useGetDailyMorningMeetingDetailQuery(selectedMeetingId, { skip: !selectedMeetingId });
    const selectedMeeting = meetingDetail?.data;

    const excelRef = useRef(null);
    const [excelState, setExcelState] = useState(null);
    const handleChartsChange = useCallback((newCharts) => {
        excelRef.current?.updateCharts(newCharts);
    }, []);
    // In view mode the chart panel (and its Show/Hide toggle) only appears on a
    // sheet that has a chart — a viewer has no way to add one. Same test as
    // ExcelGraph's getChartsForSheet: a `charts` list, or a legacy `chartConfig`.
    const activeExcelSheet = excelState?.sheets?.[excelState.activeSheetName];
    const sheetHasCharts = Array.isArray(activeExcelSheet?.charts) ? activeExcelSheet.charts.length > 0 : !!activeExcelSheet?.chartConfig;
    const showChartsPanel = mode !== "view" || sheetHasCharts;
    // The snapshot belongs to one meeting — drop it when another opens, so the
    // charts never briefly render (or edit) the previous meeting's data.
    useEffect(() => { setExcelState(null); }, [selectedMeetingId]);

    const [createMeeting, { isLoading: isCreating }] = useCreateDailyMorningMeetingMutation();
    const [cloneMeeting, { isLoading: isCloning }] = useCloneDailyMorningMeetingMutation();
    const [updateMeeting, { isLoading: isUpdating }] = useUpdateDailyMorningMeetingMutation();
    const [deleteMeeting, { isLoading: isDeleting }] = useDeleteDailyMorningMeetingMutation();
    const openView = (meeting) => updateParams({ meeting: String(meeting.id), mode: "view" });
    const openEdit = (meeting) => updateParams({ meeting: String(meeting.id), mode: "edit" });
    const backToList = () => { updateParams({ meeting: null, mode: null }); setExcelState(null); };

    const handleCreate = async ({ agenda, description }) => {
        try {
            const res = await createMeeting({ sectionId, agenda, description }).unwrap();
            toast.success("Meeting created successfully!");
            setCreateOpen(false);
            openEdit(res.data);
        } catch (err) {
            toast.error("Failed to create meeting. Please try again.");
        }
    };

    const handleClone = async ({ agenda, description }) => {
        try {
            const res = await cloneMeeting({ meetingId: cloneTarget.id, sectionId, agenda, description }).unwrap();
            toast.success("Meeting cloned successfully!");
            setCloneTarget(null);
            openEdit(res.data);
        } catch (err) {
            toast.error("Failed to clone meeting. Please try again.");
        }
    };

    const handleSaveDetails = async ({ agenda, description, meetingDate }) => {
        try {
            await updateMeeting({ meetingId: editDetailsMeeting.id, sectionId, agenda, description, meetingDate }).unwrap();
            toast.success("Meeting details updated!");
            setEditDetailsMeeting(null);
        } catch (err) {
            toast.error("Failed to update meeting details.");
        }
    };

    const handleDelete = async () => {
        try {
            await deleteMeeting({ meetingId: deleteTarget.id, sectionId }).unwrap();
            toast.success("Meeting deleted successfully!");
            if (String(deleteTarget.id) === selectedMeetingId) backToList();
            setDeleteTarget(null);
        } catch (err) {
            toast.error("Failed to delete meeting.");
        }
    };

    // An open meeting covers the whole window (app sidebar and navbar
    // included), so the page behind it must not scroll underneath.
    const isMeetingOpen = mode !== "list";
    useEffect(() => {
        if (!isMeetingOpen) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = previous; };
    }, [isMeetingOpen]);

    if (isMeetingOpen) {
        // Portaled to <body> so no ancestor's layout can clip it. z-40 keeps it
        // under dialogs, popovers and the sheet/chart's own full-screen view.
        return createPortal(
            <div className="fixed inset-0 z-40 overflow-auto bg-slate-50 space-y-3 p-3">
                <Button variant="outline" size="sm" onClick={backToList} className="cursor-pointer flex items-center gap-1.5">
                    <IconArrowLeft className="w-4 h-4" /> Back to Meetings
                </Button>

                {isDetailLoading && !selectedMeeting ? (
                    <div className="flex items-center justify-center py-16">
                        <IconLoader2 className="w-6 h-6 animate-spin text-indigo-500" />
                    </div>
                ) : selectedMeeting ? (
                    <Card className="border-slate-200/70 shadow-sm">
                        <CardHeader className="pb-3 border-b border-slate-100 bg-white flex flex-row items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <CardTitle className="text-lg font-bold text-slate-800">{selectedMeeting.agenda}</CardTitle>
                                    {mode === "view" && (
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">View Only</span>
                                    )}
                                </div>
                                {selectedMeeting.description && (
                                    <CardDescription className="mt-1 max-w-2xl">{selectedMeeting.description}</CardDescription>
                                )}
                                <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 flex-wrap">
                                    <span className="flex items-center gap-1"><IconCalendar className="w-3.5 h-3.5" /> {formatMeetingDate(selectedMeeting.meetingDate)}</span>
                                    <span className="flex items-center gap-1"><IconClock className="w-3.5 h-3.5" /> {formatMeetingTime(selectedMeeting.meetingTime)}</span>
                                    {selectedMeeting.createdByName && (
                                        <span className="flex items-center gap-1"><IconUser className="w-3.5 h-3.5" /> {selectedMeeting.createdByName}</span>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {showChartsPanel && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="cursor-pointer flex items-center gap-1.5 text-slate-600 hover:text-slate-900 border-slate-200"
                                        onClick={() => setIsGraphVisible((v) => !v)}
                                        title={isGraphVisible ? "Hide Charts" : "Show Charts"}
                                    >
                                        {isGraphVisible ? <IconChevronUp className="w-4 h-4 text-slate-500" /> : <IconChevronDown className="w-4 h-4 text-slate-500" />}
                                        <span>{isGraphVisible ? "Hide Charts" : "Show Charts"}</span>
                                    </Button>
                                )}
                                {canUpdate && (
                                    <Button variant="outline" size="sm" className="shrink-0 cursor-pointer flex items-center gap-1.5" onClick={() => setEditDetailsMeeting(selectedMeeting)}>
                                        <IconPencil className="w-3.5 h-3.5" /> Edit Details
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 bg-white">
                            {/* Mounted only while visible: collapsing it with a max-height
                                transition handed recharts a 0px-tall box mid-animation. */}
                            {showChartsPanel && isGraphVisible && (
                                <div className="bg-slate-50/50 border-b border-slate-100 p-3">
                                    <ExcelErrorBoundary key={selectedMeeting.id} title="Charts failed to render" description="The chart area hit an unexpected error. The spreadsheet below is not affected.">
                                        <ExcelGraph excelData={excelState} onChartsChange={handleChartsChange} readOnly={mode === "view"} />
                                    </ExcelErrorBoundary>
                                </div>
                            )}
                            <ExcelErrorBoundary key={selectedMeeting.id} title="Spreadsheet failed to render" description="The spreadsheet hit an unexpected error. Changes you already saved are not affected.">
                                <ExcelClone ref={excelRef} meetingId={String(selectedMeeting.id)} readOnly={mode === "view"} onDataChange={setExcelState} scrollPageFirst />
                            </ExcelErrorBoundary>
                        </CardContent>
                    </Card>
                ) : null}

                <EditDetailsDialog
                    meeting={editDetailsMeeting}
                    onOpenChange={(open) => { if (!open) setEditDetailsMeeting(null); }}
                    onSave={handleSaveDetails}
                    isSaving={isUpdating}
                />
            </div>,
            document.body
        );
    }

    return (
        <div className="space-y-3 p-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Management Information System</div>
                <div className="flex items-center gap-2">
                    {/* Everyone browses every section; only one's own can be changed. */}
                    {!canCreate && !canUpdate && !canDelete && (
                        <span
                            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full"
                            title="You can open and read these meetings. Editing is for users assigned to this department and section."
                        >
                            <IconEye className="w-3 h-3" /> View only
                        </span>
                    )}
                    {canCreate && activeTab !== "lpa" && (
                        <Button size="sm" onClick={() => setCreateOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer flex items-center gap-1.5">
                            <IconPlus className="w-4 h-4" /> Management Information System
                        </Button>
                    )}
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={(val) => updateParams({ mtab: val === "month" ? null : val })} className="w-full">
                <TabsList className="bg-slate-100/80 p-1 rounded-lg h-auto border border-slate-200/50 w-fit">
                    <TabsTrigger value="month" className="text-xs font-semibold px-3 py-1.5 rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">Management Information System</TabsTrigger>
                    {isLpaEnabled && (
                        <TabsTrigger value="lpa" className="text-xs font-semibold px-3 py-1.5 rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm">LPA</TabsTrigger>
                    )}
                </TabsList>
                <TabsContent value="month" className="mt-3 space-y-3">
                    <div className="flex items-end gap-3 flex-wrap">
                        <div className="space-y-1">
                            <Label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Month</Label>
                            <Input
                                type="month"
                                className="h-8 w-44 text-sm"
                                value={monthFilter}
                                onChange={(e) => updateParams({ mmonth: e.target.value || null })}
                            />
                        </div>
                        <div className="space-y-1 flex-1 min-w-[200px] max-w-sm">
                            <Label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Search</Label>
                            <Input
                                className="h-8 text-sm"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                placeholder="Agenda, description or creator"
                            />
                        </div>
                        {(monthFilter || searchText) && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 cursor-pointer text-slate-600"
                                onClick={() => { setSearchText(""); updateParams({ mmonth: null }); }}
                            >
                                Clear
                            </Button>
                        )}
                    </div>
                    <div>
                        <MeetingsTable
                            meetings={pagedMeetings}
                            isLoading={isListLoading}
                            onView={openView}
                            onEdit={openEdit}
                            onDeleteRequest={setDeleteTarget}
                            onCloneRequest={setCloneTarget}
                            canUpdate={canUpdate}
                            canDelete={canDelete}
                            canCreate={canCreate}
                            startIndex={(currentPage - 1) * MEETINGS_PAGE_SIZE}
                            emptyText={meetings.length === 0 ? "No meetings recorded yet." : "No meetings match these filters."}
                        />
                        {!isListLoading && (
                            <MeetingsPagination page={currentPage} totalPages={totalPages} totalItems={filteredMeetings.length} onPageChange={setPage} />
                        )}
                    </div>
                </TabsContent>
                {isLpaEnabled && lpaMounted && (
                    <TabsContent value="lpa" forceMount className="mt-3 data-[state=inactive]:hidden">
                        <div className="rounded-xl border border-slate-200/80 bg-white shadow-sm overflow-hidden min-h-[650px] p-2 sm:p-4">
                            <React.Suspense fallback={
                                <div className="flex items-center justify-center py-20 text-slate-500 text-sm">
                                    <IconLoader2 className="w-5 h-5 animate-spin text-indigo-600 mr-2" />
                                    Loading LPA...
                                </div>
                            }>
                                <LpaPage viewContext={LPA_VIEW_CONTEXT} />
                            </React.Suspense>
                        </div>
                    </TabsContent>
                )}
            </Tabs>

            <CreateMeetingDialog open={createOpen} onOpenChange={setCreateOpen} onCreate={handleCreate} isCreating={isCreating} />

            <CloneMeetingDialog
                meeting={cloneTarget}
                onOpenChange={(open) => { if (!open) setCloneTarget(null); }}
                onClone={handleClone}
                isCloning={isCloning}
            />

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this meeting?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete "{deleteTarget?.agenda}" and its spreadsheet. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-red-600 hover:bg-red-700 text-white cursor-pointer flex items-center gap-1.5">
                            {isDeleting ? <IconLoader2 className="w-4 h-4 animate-spin" /> : null} Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function AdminConfigPanel({ departmentId, sections, allSectionsLoading }) {
    const { data: configData, isLoading: configLoading } = useGetDailyMeetingConfigQuery(departmentId);
    const [saveConfig, { isLoading: isSaving }] = useSaveDailyMeetingConfigMutation();

    const [shutter, setShutter] = useState(false);
    const [lpaShutter, setLpaShutter] = useState(false);
    const [hrMeetingShutter, setHrMeetingShutter] = useState(false);
    const [handoverShutter, setHandoverShutter] = useState(false);
    const [allPdcaShutter, setAllPdcaShutter] = useState(false);
    const [selectedSections, setSelectedSections] = useState([]);
    const [popoverOpen, setPopoverOpen] = useState(false);

    useEffect(() => {
        if (configData?.data) {
            setShutter(!!configData.data.shutter);
            setLpaShutter(!!configData.data.lpaShutter);
            setHrMeetingShutter(!!configData.data.hrMeetingShutter);
            setHandoverShutter(!!configData.data.handoverShutter);
            setAllPdcaShutter(!!configData.data.allPdcaShutter);
            setSelectedSections(configData.data.sections || []);
        }
    }, [configData]);

    const handleSave = async () => {
        try {
            await saveConfig({
                departmentId,
                shutter,
                sections: selectedSections,
                lpaShutter,
                hrMeetingShutter,
                handoverShutter,
                allPdcaShutter
            }).unwrap();
            toast.success("Management Information System settings saved successfully!");
        } catch (err) {
            toast.error("Failed to save settings. Please try again.");
        }
    };

    const handleToggleSection = (sectionId, checked) => {
        if (checked) {
            setSelectedSections(prev => [...prev, sectionId]);
        } else {
            setSelectedSections(prev => prev.filter(id => id !== sectionId));
        }
    };

    if (configLoading || allSectionsLoading) {
        return (
            <div className="flex items-center gap-2 text-slate-500 py-6 text-sm">
                <IconLoader2 className="w-4 h-4 animate-spin text-indigo-500" />
                Loading settings...
            </div>
        );
    }

    return (
        <Card className="border-slate-200 shadow-sm bg-slate-50/50 mb-6">
            <CardHeader className="pb-4">
                <div className="flex items-center gap-2">
                    <IconSettings className="w-5 h-5 text-indigo-600" />
                    <CardTitle className="text-base font-semibold">Settings Configuration (Admin)</CardTitle>
                </div>
                <CardDescription>Customize section visibility for other roles</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-xl border border-slate-100">
                    <div className="space-y-0.5">
                        <Label htmlFor={`shutter-${departmentId}`} className="text-sm font-semibold text-slate-900 cursor-pointer">
                            Enable Section Shutter
                        </Label>
                        <p className="text-xs text-slate-500 max-w-md">
                            When enabled, all sections will be shown automatically. If disabled, only chosen sections below will be visible.
                        </p>
                    </div>
                    <Switch
                        id={`shutter-${departmentId}`}
                        checked={shutter}
                        onCheckedChange={(val) => {
                            setShutter(val);
                            if (val) setSelectedSections([]);
                        }}
                    />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-xl border border-slate-100">
                    <div className="space-y-0.5">
                        <Label htmlFor={`lpa-shutter-${departmentId}`} className="text-sm font-semibold text-slate-900 cursor-pointer">
                            Enable LPA Tab
                        </Label>
                        <p className="text-xs text-slate-500 max-w-md">
                            When enabled, an LPA tab is shown next to the Management Information System tab in every section of this department.
                        </p>
                    </div>
                    <Switch
                        id={`lpa-shutter-${departmentId}`}
                        checked={lpaShutter}
                        onCheckedChange={setLpaShutter}
                    />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-xl border border-slate-100">
                    <div className="space-y-0.5">
                        <Label htmlFor={`hr-meeting-shutter-${departmentId}`} className="text-sm font-semibold text-slate-900 cursor-pointer">
                            Enable Daily HR Meeting Tab
                        </Label>
                        <p className="text-xs text-slate-500 max-w-md">
                            When enabled, a Daily HR Meeting tab (Daily Manpower Report) is shown next to this department's section tabs. Only users with the View Daily HR Meeting permission see it.
                        </p>
                    </div>
                    <Switch
                        id={`hr-meeting-shutter-${departmentId}`}
                        checked={hrMeetingShutter}
                        onCheckedChange={setHrMeetingShutter}
                    />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-xl border border-slate-100">
                    <div className="space-y-0.5">
                        <Label htmlFor={`handover-shutter-${departmentId}`} className="text-sm font-semibold text-slate-900 cursor-pointer">
                            Enable Daily Handover Report Tab
                        </Label>
                        <p className="text-xs text-slate-500 max-w-md">
                            When enabled, a Daily Handover Report tab is shown next to this department's section tabs. Only users with the View Daily HR Meeting permission see it.
                        </p>
                    </div>
                    <Switch
                        id={`handover-shutter-${departmentId}`}
                        checked={handoverShutter}
                        onCheckedChange={setHandoverShutter}
                    />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-xl border border-slate-100">
                    <div className="space-y-0.5">
                        <Label htmlFor={`all-pdca-shutter-${departmentId}`} className="text-sm font-semibold text-slate-900 cursor-pointer">
                            Enable All PDCA Tab
                        </Label>
                        <p className="text-xs text-slate-500 max-w-md">
                            When enabled, an All PDCA tab is shown next to this department's section tabs.
                        </p>
                    </div>
                    <Switch
                        id={`all-pdca-shutter-${departmentId}`}
                        checked={allPdcaShutter}
                        onCheckedChange={setAllPdcaShutter}
                    />
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Allowed Sections</Label>
                    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                variant="outline"
                                disabled={shutter}
                                className="w-full sm:w-80 h-10 justify-between text-left font-normal border-slate-200 hover:bg-slate-50 bg-white"
                            >
                                <span className="truncate text-slate-700">
                                    {shutter
                                        ? "All Sections (Shutter Enabled)"
                                        : selectedSections.length > 0
                                            ? `${selectedSections.length} Section(s) Selected`
                                            : "Select Sections..."}
                                </span>
                                <IconChevronDown className="h-4 w-4 opacity-50 shrink-0" stroke={2.5} />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 p-2 bg-white border border-slate-200 shadow-md rounded-xl z-50" align="start">
                            <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                                {sections.length === 0 ? (
                                    <div className="text-xs text-slate-400 p-2 text-center">No sections configured in this department</div>
                                ) : (
                                    sections.map((sec) => {
                                        const secId = String(sec.id || sec._id);
                                        const isChecked = selectedSections.includes(secId);
                                        return (
                                            <div key={secId} className="flex items-center space-x-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                                                <Checkbox
                                                    id={`sec-${departmentId}-${secId}`}
                                                    checked={isChecked}
                                                    onCheckedChange={(checked) => handleToggleSection(secId, !!checked)}
                                                />
                                                <label
                                                    htmlFor={`sec-${departmentId}-${secId}`}
                                                    className="text-xs font-medium leading-none cursor-pointer flex-1 truncate text-slate-700 select-none"
                                                >
                                                    {sec.name}
                                                </label>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>

                <div className="flex justify-end pt-2">
                    <Button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex items-center gap-1.5"
                    >
                        {isSaving ? <IconLoader2 className="w-4 h-4 animate-spin" /> : null}
                        Save Configuration
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

function SectionTabsView({ departmentId, departmentName, sections, allSectionsLoading, isPreview = false }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const { data: configData, isLoading: configLoading } = useGetDailyMeetingConfigQuery(departmentId);

    const shutter = configData?.data ? !!configData.data.shutter : false;
    const isLpaEnabled = !!configData?.data?.lpaShutter;
    const selectedSectionsList = configData?.data?.sections || [];

    // Tabs beside the sections need the department's switch and, where the tab names one, the
    // permission its data is served under; the server re-checks that on every request.
    const authUser = useSelector((state) => state.auth.user);
    const extraViews = useMemo(
        () => EXTRA_VIEWS.filter((v) => !!configData?.data?.[v.configKey] && (!v.permission || hasPermission(authUser, v.permission))),
        [configData, authUser]
    );
    const hrViews = extraViews.filter((v) => HR_VIEW_KEYS.has(v.key));
    const isAllPdcaEnabled = extraViews.includes(ALL_PDCA_VIEW);
    const requestedView = searchParams.get("view") || "";
    const activeView = extraViews.some((v) => v.key === requestedView) ? requestedView : "";

    const visibleSections = useMemo(() => {
        if (allSectionsLoading) return [];
        if (shutter) return sections;
        return sections.filter(sec => {
            const secId = String(sec.id || sec._id);
            return selectedSectionsList.includes(secId);
        });
    }, [sections, shutter, selectedSectionsList, allSectionsLoading]);

    // Active section tab lives in the URL (?section=) so a refresh re-opens the
    // same section instead of falling back to the first tab.
    const activeSectionId = searchParams.get("section") || "";
    // An open meeting takes the whole page: the section tabs and the section
    // card's header step aside until "Back to Meetings".
    const isMeetingOpen = !!searchParams.get("meeting");

    useEffect(() => {
        if (visibleSections.length === 0) return;
        const validIds = visibleSections.map((sec) => String(sec.id || sec._id));
        if (!activeSectionId || !validIds.includes(activeSectionId)) {
            const next = new URLSearchParams(searchParams);
            next.set("section", validIds[0]);
            setSearchParams(next, { replace: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visibleSections, activeSectionId]);

    // With no section shown, the first extra tab is the only content to open.
    const activeTab = activeView || (visibleSections.length > 0 ? activeSectionId : extraViews[0]?.key || "");

    // All PDCA is loaded on first open, then kept mounted (hidden) so switching tabs doesn't
    // lose its state. Changing department unmounts this whole view, which resets it.
    const [allPdcaMounted, setAllPdcaMounted] = useState(false);
    useEffect(() => {
        if (activeTab === ALL_PDCA_VIEW.key) setAllPdcaMounted(true);
    }, [activeTab]);

    if (configLoading || allSectionsLoading) {
        return (
            <div className="flex items-center justify-center py-10">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
            </div>
        );
    }

    if (visibleSections.length === 0 && extraViews.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                <div className="p-4 bg-white rounded-full shadow-sm mb-3">
                    <IconAlertCircle className="w-8 h-8 text-slate-400" />
                </div>
                <h4 className="text-sm font-semibold text-slate-700">No Sections Active</h4>
                <p className="text-xs text-slate-500 max-w-xs text-center mt-1">
                    {isPreview
                        ? "Enable the shutter or select sections in Settings Configuration to display them."
                        : "Management Information System spaces are not currently configured for this department's sections. Please contact an Administrator."}
                </p>
                {/* The settings panel is collapsed unless asked for (?config=1), so offer it here. */}
                {isPreview && searchParams.get("config") !== "1" && (
                    <Button
                        variant="outline"
                        size="sm"
                        className="mt-3 cursor-pointer flex items-center gap-1.5"
                        onClick={() => {
                            const next = new URLSearchParams(searchParams);
                            next.set("config", "1");
                            setSearchParams(next, { replace: true });
                        }}
                    >
                        <IconSettings className="w-4 h-4" />
                        Open Settings Configuration
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {isPreview && !isMeetingOpen && (
                <div className="flex items-center gap-1.5 text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">
                    <IconEye className="w-3.5 h-3.5" />
                    Preview (What Custom Roles See)
                </div>
            )}
            <Tabs
                value={activeTab}
                onValueChange={(val) => {
                    const next = new URLSearchParams(searchParams);
                    if (EXTRA_VIEW_KEYS.has(val)) {
                        next.set("view", val);
                    } else {
                        next.set("section", val);
                        next.delete("view");
                    }
                    next.delete("mtab");
                    next.delete("meeting");
                    next.delete("mode");
                    setSearchParams(next);
                }}
                className="w-full"
            >
                <TabsList className={cn("flex flex-wrap gap-1.5 justify-start bg-slate-100/80 p-1.5 rounded-lg mb-4 h-auto w-fit", isMeetingOpen && "hidden")}>
                    {visibleSections.map((sec) => {
                        const secId = String(sec.id || sec._id);
                        return (
                            <TabsTrigger
                                key={secId}
                                value={secId}
                                title={sec.name}
                                className="text-xs font-semibold px-3 py-1.5 rounded-md text-slate-600 cursor-pointer transition-all data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-sm"
                            >
                                {sec.name}
                            </TabsTrigger>
                        );
                    })}
                    {extraViews.length > 0 && visibleSections.length > 0 && (
                        <span aria-hidden="true" className="self-stretch w-px my-1 mx-1 bg-slate-300" />
                    )}
                    {extraViews.map((v) => (
                        <TabsTrigger
                            key={v.key}
                            value={v.key}
                            title={v.description}
                            className={cn(
                                "text-xs font-semibold px-3 py-1.5 rounded-md text-slate-600 cursor-pointer transition-all data-[state=active]:bg-white data-[state=active]:shadow-sm",
                                HR_VIEW_KEYS.has(v.key) ? "data-[state=active]:text-green-700" : "data-[state=active]:text-indigo-700"
                            )}
                        >
                            {v.label}
                        </TabsTrigger>
                    ))}
                </TabsList>
                {hrViews.map((v) => (
                    <TabsContent key={v.key} value={v.key}>
                        {v.fullScreen && activeView === v.key ? (
                            <HrViewFullScreen
                                view={v}
                                onBack={() => {
                                    const next = new URLSearchParams(searchParams);
                                    next.delete("view");
                                    setSearchParams(next);
                                }}
                            />
                        ) : (
                        <Card className="border-slate-200/70 shadow-sm">
                            <CardHeader className="pb-3 border-b border-slate-100 bg-white">
                                <CardTitle className="text-lg font-bold text-slate-800">{v.label}</CardTitle>
                                <CardDescription>{v.description}</CardDescription>
                            </CardHeader>
                            <CardContent className="p-2 sm:p-4 bg-white">
                                <React.Suspense fallback={<HrViewLoading label={v.label} />}>
                                    <DailyHrMeeting lockedTab={v.lockedTab} embedded />
                                </React.Suspense>
                            </CardContent>
                        </Card>
                        )}
                    </TabsContent>
                ))}
                {isAllPdcaEnabled && (
                    <TabsContent
                        value={ALL_PDCA_VIEW.key}
                        forceMount={allPdcaMounted || undefined}
                        className="data-[state=inactive]:hidden"
                    >
                        <ExcelErrorBoundary title="All PDCA could not be displayed">
                            <React.Suspense fallback={<HrViewLoading label={ALL_PDCA_VIEW.label} />}>
                                <AllPdcaTabPanel departmentId={departmentId} departmentName={departmentName} isPreview={isPreview} />
                            </React.Suspense>
                        </ExcelErrorBoundary>
                    </TabsContent>
                )}
                {visibleSections.map((sec) => (
                    <TabsContent key={sec.id || sec._id} value={String(sec.id || sec._id)}>
                        <Card className="border-slate-200/70 shadow-sm hover:shadow-md transition-shadow">
                            {!isMeetingOpen && (
                                <CardHeader className="pb-3 border-b border-slate-100 bg-white">
                                    <CardTitle className="text-lg font-bold text-slate-800">{sec.name}</CardTitle>
                                    <CardDescription>Section ID: {sec.id || sec._id} • Management Information System Sheet</CardDescription>
                                </CardHeader>
                            )}
                            <CardContent className="p-0 bg-white">
                                <SectionMeetingSpace sectionId={String(sec.id || sec._id)} departmentId={departmentId} isLpaEnabled={isLpaEnabled} />
                            </CardContent>
                        </Card>
                    </TabsContent>
                ))}
            </Tabs>
        </div>
    );
}

export default function DailyMeeting() {
    const authUser = useSelector((state) => state.auth.user);
    const canReadDailyMeeting = hasPermission(authUser, "daily_meeting:read");
    // Every department, whichever the user is assigned to: reading is open to all
    // of them, and what can be edited is decided section by section further down.
    const { data: deptsData, isLoading, error } = useGetDailyMeetingDepartmentsQuery(undefined, { skip: !canReadDailyMeeting, refetchOnMountOrArgChange: true });
    const departments = useMemo(() => deptsData?.data?.departments || [], [deptsData]);

    const isAdmin = useMemo(() => {
        return authUser?.role === 'SUPERADMIN' || authUser?.role === 'ADMIN' || authUser?.isAdmin === 1 || authUser?.isAdmin === true;
    }, [authUser]);

    const [searchParams, setSearchParams] = useSearchParams();

    // Active department tab lives in the URL (?dept=) so a refresh re-opens the same
    // department/section/meeting instead of restarting from the first department.
    const activeDeptId = searchParams.get("dept") || "";
    // While a meeting is open (?meeting=) the page shows only that meeting's
    // charts and spreadsheet: page header, department sidebar and the admin
    // settings panel are hidden so the workspace gets the full width.
    const isMeetingOpen = !!searchParams.get("meeting");
    // The department list stays on screen the whole time departments and sections
    // are being browsed; only an open meeting hides it. The admin settings panel
    // is separate: collapsed until an admin asks for it from the header, and kept
    // in the URL (?config=1) like the rest of this page's state, so it is still
    // open after a refresh or a change of department.
    const isAdminConfigOpen = searchParams.get("config") === "1";
    const toggleAdminConfig = () => {
        const next = new URLSearchParams(searchParams);
        if (isAdminConfigOpen) next.delete("config"); else next.set("config", "1");
        setSearchParams(next, { replace: true });
    };

    // A link that asks for an HR report tab without a department (the old
    // /daily-meeting/hr-meeting page redirects here with ?view=) opens the first
    // department where that tab is switched on, instead of simply the first department.
    const requestedView = searchParams.get("view") || "";
    const wantsHrViewDept = HR_VIEW_KEYS.has(requestedView) && !activeDeptId;
    const { data: hrTabDeptsData, error: hrTabDeptsError } = useGetDailyMeetingHrTabDepartmentsQuery(undefined, {
        skip: !wantsHrViewDept || !canReadDailyMeeting
    });

    useEffect(() => {
        if (departments.length === 0) return;
        const validIds = departments.map((d) => String(d.id || d._id));
        if (!activeDeptId || !validIds.includes(activeDeptId)) {
            if (wantsHrViewDept && !hrTabDeptsData && !hrTabDeptsError) return;
            let target = validIds[0];
            if (wantsHrViewDept) {
                const configKey = HR_VIEWS.find((v) => v.key === requestedView)?.configKey;
                const match = (hrTabDeptsData?.data || []).find((row) => row[configKey] && validIds.includes(String(row.departmentId)));
                if (match) target = String(match.departmentId);
            }
            const next = new URLSearchParams(searchParams);
            next.set("dept", target);
            setSearchParams(next, { replace: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [departments, activeDeptId, hrTabDeptsData, hrTabDeptsError]);

    const { data: sectionsData, isLoading: sectionsLoading } = useGetDailyMeetingSectionsQuery(activeDeptId, {
        skip: !activeDeptId || !canReadDailyMeeting,
        // Sections are added and renamed on another page, which doesn't refresh this list.
        refetchOnMountOrArgChange: true
    });
    const sections = useMemo(() => sectionsData?.data || [], [sectionsData]);

    return (
        <div className="space-y-6 w-full pb-20 p-2 md:p-4 min-h-screen">
            {/* Page Header */}
            <div className={cn("flex flex-col md:flex-row justify-between items-start md:items-center gap-4", isMeetingOpen && "hidden")}>
                <div className="flex items-center gap-3">
                    <div className="p-3 bg-indigo-500 rounded-xl shadow-lg shadow-indigo-200">
                        <IconCalendar className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 leading-tight">Management Information System</h1>
                        <p className="text-sm text-slate-500 font-medium">Browse daily standup and metrics by department and section</p>
                    </div>
                </div>
                {isAdmin && departments.length > 0 && (
                    <Button
                        variant="outline"
                        size="sm"
                        className={cn("cursor-pointer flex items-center gap-1.5", isAdminConfigOpen && "bg-indigo-50 border-indigo-200 text-indigo-700")}
                        aria-expanded={isAdminConfigOpen}
                        onClick={toggleAdminConfig}
                        title={isAdminConfigOpen ? "Hide the section settings" : "Choose which sections other roles see"}
                    >
                        <IconSettings className="w-4 h-4" />
                        <span>Settings Configuration</span>
                        {isAdminConfigOpen ? <IconChevronUp className="w-4 h-4 opacity-70" /> : <IconChevronDown className="w-4 h-4 opacity-70" />}
                    </Button>
                )}
            </div>

            {!canReadDailyMeeting ? (
                <div className="flex flex-col items-center justify-center py-20 bg-slate-50/50 rounded-3xl border-2 border-dashed border-slate-200">
                    <div className="p-5 bg-white rounded-full shadow-sm mb-5">
                        <IconLock className="w-12 h-12 text-slate-300" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-700">Access Denied</h3>
                    <p className="text-sm text-slate-500 max-w-sm text-center mt-2 leading-relaxed">
                        You do not have permission to view Management Information System. Contact an administrator if you believe this is a mistake.
                    </p>
                </div>
            ) : isLoading ? (
                <div className="flex items-center justify-center py-20">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center py-20 bg-red-50/50 rounded-3xl border border-red-100 text-red-600">
                    <p className="font-semibold">Failed to load departments</p>
                    <p className="text-sm text-red-500 mt-1">Please try refreshing the page.</p>
                </div>
            ) : departments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 bg-slate-50/50 rounded-3xl border-2 border-dashed border-slate-200">
                    <div className="p-5 bg-white rounded-full shadow-sm mb-5">
                        <IconFolder className="w-12 h-12 text-slate-300" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-700">No Departments Found</h3>
                    <p className="text-sm text-slate-500 max-w-sm text-center mt-2 leading-relaxed">
                        Please create departments first to view tabs.
                    </p>
                </div>
            ) : (
                <Tabs
                    value={activeDeptId}
                    onValueChange={(val) => {
                        const next = new URLSearchParams(searchParams);
                        next.set("dept", val);
                        next.delete("section");
                        next.delete("view");
                        next.delete("mtab");
                        next.delete("meeting");
                        next.delete("mode");
                        setSearchParams(next);
                    }}
                    orientation="vertical"
                    className="w-full flex flex-col md:flex-row items-start gap-4"
                >
                    {/* On a wide screen a column down the left that stays put while the
                        page scrolls, with a scroll of its own for a long list. On a narrow
                        one, where it sits above the sections, a single row to swipe along
                        so it doesn't push them down the page. */}
                    <TabsList className={cn(
                        "flex flex-row md:flex-col items-stretch gap-1 justify-start bg-slate-100/70 p-1.5 rounded-xl w-full md:w-56 shrink-0 h-auto",
                        "overflow-x-auto md:overflow-x-hidden md:overflow-y-auto md:sticky md:top-4 md:max-h-[calc(100vh-2rem)]",
                        isMeetingOpen && "hidden"
                    )}>
                        {departments.map((d) => {
                            const deptId = String(d.id || d._id);
                            return (
                                <TabsTrigger
                                    key={deptId}
                                    value={deptId}
                                    title={d.name}
                                    className="flex-none w-auto md:w-full justify-start text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 whitespace-nowrap md:whitespace-normal cursor-pointer transition-all hover:bg-white/70 data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-sm"
                                >
                                    {d.name}
                                </TabsTrigger>
                            );
                        })}
                    </TabsList>

                    <div className="flex-1 min-w-0 w-full">
                        {departments.map((d) => {
                            const deptId = String(d.id || d._id);
                            return (
                                <TabsContent key={deptId} value={deptId} className="space-y-6 mt-0">
                                    {isAdmin ? (
                                        <>
                                            {!isMeetingOpen && isAdminConfigOpen && (
                                                <AdminConfigPanel
                                                    departmentId={deptId}
                                                    sections={sections}
                                                    allSectionsLoading={sectionsLoading && activeDeptId === deptId}
                                                />
                                            )}
                                            <SectionTabsView
                                                departmentId={deptId}
                                                departmentName={d.name}
                                                sections={sections}
                                                allSectionsLoading={sectionsLoading && activeDeptId === deptId}
                                                isPreview={true}
                                            />
                                        </>
                                    ) : (
                                        <SectionTabsView
                                            departmentId={deptId}
                                            departmentName={d.name}
                                            sections={sections}
                                            allSectionsLoading={sectionsLoading && activeDeptId === deptId}
                                            isPreview={false}
                                        />
                                    )}
                                </TabsContent>
                            );
                        })}
                    </div>
                </Tabs>
            )}
        </div>
    );
}
