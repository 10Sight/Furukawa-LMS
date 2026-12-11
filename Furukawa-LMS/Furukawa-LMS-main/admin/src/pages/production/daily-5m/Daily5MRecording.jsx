import brandLogoUrl from "@/assets/logos/fme-transparent.png";

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import useRevisionInfo from "@/hooks/useRevisionInfo.js";
import { useSelector } from 'react-redux';
import { Card, CardContent } from "@/components/common/ui/card.jsx";
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/forms/primitives/select.jsx";
import { useGetAllDepartmentsQuery } from "@/services/api/DepartmentApi.js";
import { useGetSectionsByDepartmentQuery } from "@/services/api/SectionApi.js";
import { useGetLinesBySectionQuery } from "@/services/api/LineApi.js";
import { useGetMachinesByLineQuery, useGetMachinesBySubSectionQuery } from "@/services/api/MachineApi.js";
import { useGetActiveConfigQuery } from "@/services/api/CourseLevelConfigApi.js";
import { useLazyGetAllStudentsQuery } from "@/services/api/InstructorApi.js";
import { useLazyGetAllUsersQuery } from "@/services/api/UserApi.js";
import { useGetSubSectionsQuery } from "@/services/api/SubSectionApi.js";
import { useLogActionMutation } from "@/services/api/AuditApi.js";
import { canActOnRow as canActOnRowShared, extractUserIdSet, hasDaily5MApprovePermission, isDaily5MQueueAdmin } from "../../../../../shared/daily5mRouting.js";
import { ROW_STATUS, rowKey, isRejectedStatus, normalizeRejectReason, removeRowsFromRecordData, DAILY_5M_MAX_ROWS } from "../../../../../shared/daily5mRowStatus.js";
import {
    getRowDimensionCheckState, getStageIndexForField, countCompletedDimChecks, getRowDimCheckLockedCount,
    isLegacyDimLockStatus, findDimCheckSequenceError, findChangedLockedRows, findUnlockableCheckRows, DIM_CHECK_COUNT
} from "../../../../../shared/daily5mDimensionCheck.js";
import { validateMandatoryRows, formatMandatoryErrors, isVisualQtyRequired, VISUAL_QTY_FIELDS, findSaveBlockers, formatBlockers } from "../../../../../shared/daily5mMandatory.js";
import RejectReasonDialog from "./components/RejectReasonDialog.jsx";
import RejectReasonRow from "./components/RejectReasonRow.jsx";
import RejectedReasonsCell from "./components/RejectedReasonsCell.jsx";
import { Daily5MHeaderRows, Daily5MChangeTypeTable } from "./components/Daily5MLayoutParts.jsx";
import { DEFAULT_CRIMPING_CONFIG, countSheetColumns } from "./components/daily5mLayoutDefaults.js";
import { Button } from "@/components/common/ui/button.jsx";
import {
    IconSettings,
    IconPrinter,
    IconClipboardList,
    IconPlus,
    IconArrowLeft,
    IconSearch,
    IconTrash,
    IconExternalLink,
    IconCheck,
    IconX,
    IconScissors,
    IconLayout2,
    IconCpu,
    IconFilter,
    IconClipboardCheck,
    IconMail,
    IconPhoto,
    IconDownload,
    IconMinus,
    IconClock,
    IconLock
} from "@tabler/icons-react";
import Daily5MApprovalQueue from "./components/Daily5MApprovalQueue.jsx";
import AssignmentSelect from "@/components/forms/filters/AssignmentSelect.jsx";
import { Badge } from "@/components/common/ui/badge.jsx";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/tables/primitives/table.jsx";

const AssignmentManagementDialog = ({ open, onOpenChange, departmentId, departmentName }) => {
    const [assignments, setAssignments] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [trigger, { data: searchResults, isFetching: isSearching }] = useLazyGetAllUsersQuery();
    const [selectedRole, setSelectedRole] = useState("QA_SHIFT_INCHARGE");
    const [logAction] = useLogActionMutation();

    const roles = [
        { id: "QA_SHIFT_INCHARGE", label: "QA Shift In-charge" }
    ];

    const fetchAssignments = async () => {
        if (!departmentId) return;
        setLoading(true);
        try {
            const response = await axiosInstance.get(`/api/daily-5m/assignments/${departmentId}`);
            if (response.data.success) {
                setAssignments(response.data.data);
            }
        } catch (error) {
            console.error("Error fetching assignments:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open) {
            fetchAssignments();
            logAction({ action: "VIEW_DAILY_5M_PEOPLE_MANAGEMENT", details: { departmentId } }).catch(() => { });
        }
    }, [open, departmentId]);

    const handleSearch = (val) => {
        setSearchTerm(val);
        if (val.length >= 2) {
            trigger({ search: val, limit: 10 });
        }
    };

    const handleAdd = async (user) => {
        try {
            const response = await axiosInstance.post('/api/daily-5m/assignments/add', {
                departmentId,
                role: selectedRole,
                userId: user.id || user._id,
                userName: user.fullName
            });
            if (response.data.success) {
                toast.success("User assigned successfully");
                fetchAssignments();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to assign user");
        }
    };

    const handleDelete = async (id) => {
        if (!confirm("Are you sure you want to remove this assignment?")) return;
        try {
            const response = await axiosInstance.delete(`/api/daily-5m/assignments/${id}`);
            if (response.data.success) {
                toast.success("Assignment removed");
                fetchAssignments();
            }
        } catch (error) {
            toast.error("Failed to remove assignment");
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange} className="max-w-[600px] max-h-[90vh] flex flex-col overflow-hidden">
            <DialogContent className="flex-1 flex flex-col p-1 space-y-6 overflow-hidden">
                <DialogHeader>
                    <DialogTitle>Manage People - {departmentName}</DialogTitle>
                </DialogHeader>

                <div className="flex-1 overflow-auto p-1 space-y-6">
                    <div className="space-y-4 border p-4 rounded-lg bg-slate-50">
                        <h3 className="font-bold text-sm uppercase text-slate-500">Add New Assignment</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Select Role</Label>
                                <Select value={selectedRole} onValueChange={setSelectedRole}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {roles.map(r => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>Search Person (ID or Name)</Label>
                                <div className="relative">
                                    <Input
                                        placeholder="Type to search..."
                                        value={searchTerm}
                                        onChange={(e) => handleSearch(e.target.value)}
                                    />
                                    {isSearching && <Loader2 className="absolute right-2 top-2 h-4 w-4 animate-spin text-slate-400" />}
                                </div>
                            </div>
                        </div>

                        {searchTerm.length >= 2 && searchResults?.data?.users?.length > 0 && (
                            <div className="border rounded-md bg-white shadow-sm max-h-[150px] overflow-auto z-[9999]">
                                {searchResults.data.users.map(u => (
                                    <div
                                        key={u.id || u._id}
                                        className="p-2 hover:bg-slate-100 cursor-pointer flex justify-between items-center border-b last:border-0"
                                        onClick={() => handleAdd(u)}
                                    >
                                        <div className="flex-1 min-w-0 mr-2">
                                            <div className="font-bold text-sm truncate">{u.fullName}</div>
                                            <div className="text-[11px] text-slate-500 truncate">
                                                ID: {u.empId} {u.deptName ? `| ${u.deptName}` : ''} {u.role && u.role !== 'USER' ? `| ${u.role}` : ''}
                                            </div>
                                        </div>
                                        <Button size="xs" variant="ghost" className="text-blue-600">Add</Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-4">
                        <h3 className="font-bold text-sm uppercase text-slate-500">Current Assignments</h3>
                        {loading ? (
                            <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>
                        ) : assignments.length === 0 ? (
                            <div className="text-center py-10 text-slate-400 border-2 border-dashed rounded-lg">No assignments found</div>
                        ) : (
                            <div className="space-y-2">
                                {roles.map(role => {
                                    const roleAssignments = assignments.filter(a => a.role === role.id);
                                    if (roleAssignments.length === 0) return null;
                                    return (
                                        <div key={role.id} className="space-y-1">
                                            <div className="text-[16px] font-bold text-slate-400 ml-1 uppercase">{role.label}</div>
                                            {roleAssignments.map(a => (
                                                <div key={a.id} className="flex justify-between items-center p-2 bg-white border rounded-md group hover:border-blue-300">
                                                    <span className="text-sm font-medium">{a.userName}</span>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                                        onClick={() => handleDelete(a.id)}
                                                    >
                                                        <IconTrash size={16} />
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};
import axiosInstance from "@/services/requests/axiosInstance.js";
import { toast } from 'sonner';
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/common/ui/dialog.jsx";
import { Textarea } from "@/components/forms/primitives/textarea.jsx";
import { Input } from "@/components/forms/primitives/input.jsx";
import { Label } from "@/components/forms/primitives/label.jsx";
import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';
import { cn } from "@/utils/classNames.js";
import UserAutocomplete from "@/components/forms/filters/UserAutocomplete.jsx";

const todayStr = new Date().toLocaleDateString('en-CA');

// Sheet zoom (full-screen recording view). Persisted per browser.
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 1.5;
const ZOOM_STEP = 0.05;
const ZOOM_DEFAULT = 1;
const ZOOM_STORAGE_KEY = "daily_5m_sheet_zoom";
const clampZoom = (value) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value / ZOOM_STEP) * ZOOM_STEP));
const readStoredZoom = () => {
    try {
        const stored = parseFloat(localStorage.getItem(ZOOM_STORAGE_KEY));
        return Number.isFinite(stored) ? clampZoom(stored) : ZOOM_DEFAULT;
    } catch {
        return ZOOM_DEFAULT;
    }
};


// Builds a "child (parent)" display label, falling back to whichever part is present.
const formatHierarchyOption = (childName, parentName) => {
    if (childName && parentName) return `${childName} (${parentName})`;
    return childName || parentName || "";
};

const LINE_SELECT_OTHER = "__other__";

const LineSelect = ({ recIndex, formData, onInputChange, disabled }) => {
    const lineOption = formatHierarchyOption(
        formData[`rec_${recIndex}_DeputedSubSectionName`],
        formData[`rec_${recIndex}_DeputedLineName`]
    );
    const options = [lineOption].filter(Boolean);

    const currentFrom = formData[`rec_${recIndex}_From`] || "";
    const [otherSelected, setOtherSelected] = useState(false);
    const isOther = otherSelected || (currentFrom !== "" && currentFrom !== lineOption);
    const selectValue = isOther ? LINE_SELECT_OTHER : currentFrom;

    const handleChange = (e) => {
        const val = e.target.value;
        if (val === LINE_SELECT_OTHER) {
            setOtherSelected(true);
            onInputChange(recIndex, 'From', "");
        } else {
            setOtherSelected(false);
            onInputChange(recIndex, 'From', val);
        }
    };

    return (
        <div className="flex flex-col gap-1 items-center w-full">
            <select
                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                value={selectValue}
                onChange={handleChange}
                disabled={disabled}
            >
                <option value="">-</option>
                {options.map((opt, idx) => (
                    <option key={idx} value={opt}>{opt}</option>
                ))}
                <option value={LINE_SELECT_OTHER}>Other</option>
            </select>
            {isOther && (
                <input
                    type="text"
                    className="w-full text-center bg-transparent outline-none h-7 text-[16px] border border-black"
                    value={currentFrom}
                    onChange={(e) => onInputChange(recIndex, 'From', e.target.value)}
                    placeholder="Enter value"
                    disabled={disabled}
                />
            )}
        </div>
    );
};

// Line selector component for Assembly & SRC with wrapped text: lineName <br> (sectionName)
const Daily5MLineSelect = ({ recIndex, lines, formData, handleInputChange, isLocked }) => {
    const currentLineVal = formData[`rec_${recIndex}_Line`] || "";
    const selectedLine = lines.find(l => l.name === currentLineVal);

    let displayLineName = currentLineVal;
    let displaySectionName = selectedLine?.sectionName || "";

    if (!displaySectionName && currentLineVal && currentLineVal.includes('(')) {
        const match = currentLineVal.match(/^(.*?)\s*\((.*?)\)$/);
        if (match) {
            displayLineName = match[1].trim();
            displaySectionName = match[2].trim();
        }
    }

    return (
        <div className="relative w-full h-full min-h-[36px] flex items-center justify-center p-1">
            <div className="text-center leading-tight text-[15px] font-medium break-words pointer-events-none select-none">
                {displayLineName ? (
                    <>
                        <span className="font-semibold text-slate-800">{displayLineName}</span>
                        {displaySectionName && (
                            <>
                                <br />
                                <span className="text-[12px] text-slate-600 font-normal">
                                    ({displaySectionName})
                                </span>
                            </>
                        )}
                    </>
                ) : (
                    <span className="text-slate-400">-</span>
                )}
            </div>
            <select
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                value={currentLineVal}
                onChange={(e) => {
                    const val = e.target.value;
                    handleInputChange(recIndex, 'Line', val);
                    const sel = lines.find(l => l.name === val);
                    const leader = cleanLeaderName(sel?.lineLeader || "");
                    handleInputChange(recIndex, 'FP_Leader', leader);
                    handleInputChange(recIndex, 'FP_1', leader);
                    // Clear Process and ReqSkill on line change
                    handleInputChange(recIndex, 'Process', "");
                    handleInputChange(recIndex, 'ReqSkill', "");
                }}
                disabled={isLocked}
                title={displaySectionName ? `${displayLineName} (${displaySectionName})` : displayLineName}
            >
                <option value="">-</option>
                {currentLineVal && !selectedLine && <option value={currentLineVal}>{currentLineVal}</option>}
                {lines.map((line, idx) => (
                    <option key={line._id || line.id || idx} value={line.name}>
                        {line.name} {line.sectionName ? `(${line.sectionName})` : ''}
                    </option>
                ))}
            </select>
        </div>
    );
};

export const cleanLeaderName = (str) => {
    if (!str) return "";
    return str
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/^[A-Za-z0-9_-]+\s*[-:]\s*/g, "")
        .trim();
};

export const parseLeadersList = (leaderStr) => {
    if (!leaderStr) return [];
    return leaderStr
        .split(/[,/;\n]+/)
        .map(s => cleanLeaderName(s))
        .filter(Boolean);
};

const LeaderSelect = ({ recIndex, value, onChange, selectedLineName, lines, disabled }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = React.useRef(null);

    const selectedLine = (lines || []).find(l => l.name === selectedLineName);
    const lineLeaders = parseLeadersList(selectedLine?.lineLeader || "");

    const otherLeaders = [];
    (lines || []).forEach(l => {
        if (l.lineLeader) {
            parseLeadersList(l.lineLeader).forEach(ldr => {
                if (!lineLeaders.includes(ldr) && !otherLeaders.includes(ldr)) {
                    otherLeaders.push(ldr);
                }
            });
        }
    });

    const allAvailableLeaders = Array.from(new Set([...lineLeaders, ...otherLeaders]));
    const selectedLeaders = parseLeadersList(value || "");

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen]);

    const handleToggleLeader = (leader) => {
        let updated;
        if (selectedLeaders.includes(leader)) {
            updated = selectedLeaders.filter(l => l !== leader);
        } else {
            updated = [...selectedLeaders, leader];
        }
        onChange(recIndex, 'FP_Leader', updated.join(', '));
    };

    const displayCleanValue = selectedLeaders.join(', ');

    return (
        <div ref={dropdownRef} className="relative w-full h-full min-h-[32px] flex items-center justify-center p-0.5">
            <div
                onClick={() => { if (!disabled && allAvailableLeaders.length > 0) setIsOpen(prev => !prev); }}
                className={cn(
                    "w-full text-center text-[15px] font-semibold text-blue-800 break-words cursor-pointer select-none px-1 py-0.5 min-h-[26px] flex items-center justify-center",
                    disabled ? "cursor-not-allowed opacity-70" : "hover:bg-blue-50/50 rounded"
                )}
                title={allAvailableLeaders.length > 0 ? "Click to select leader(s)" : ""}
            >
                {displayCleanValue || (
                    allAvailableLeaders.length > 0 ? (
                        <span className="text-slate-400 font-normal text-xs">- Select -</span>
                    ) : (
                        <AutoResizeTextarea
                            className="text-center font-semibold text-blue-800"
                            placeholder="Leader"
                            value={value || ""}
                            onChange={(e) => onChange(recIndex, 'FP_Leader', cleanLeaderName(e.target.value))}
                            disabled={disabled}
                        />
                    )
                )}
            </div>

            {isOpen && allAvailableLeaders.length > 0 && !disabled && (
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1 z-50 bg-white border border-slate-300 rounded shadow-lg p-2 min-w-[160px] max-w-[240px] text-left">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 pb-1 border-b">
                        Select Leader(s)
                    </div>
                    <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                        {allAvailableLeaders.map((ldr, idx) => {
                            const isChecked = selectedLeaders.includes(ldr);
                            return (
                                <label
                                    key={idx}
                                    className="flex items-center gap-2 p-1 rounded hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-800 select-none"
                                >
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => handleToggleLeader(ldr)}
                                        className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer w-3.5 h-3.5"
                                    />
                                    <span className="truncate">{ldr}</span>
                                </label>
                            );
                        })}
                    </div>
                    <div className="mt-2 pt-1 border-t flex justify-end">
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="px-2 py-0.5 bg-blue-600 text-white rounded text-[11px] font-semibold hover:bg-blue-700"
                        >
                            Done
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

const SubSectionSelect = ({ recIndex, departmentId, sectionId, formData, onInputChange, disabled }) => {
    const { data: subSectionsData, isLoading } = useGetSubSectionsQuery({ departmentId, sectionId }, { skip: !departmentId });
    const subSections = subSectionsData?.data || [];
    const currentVal = formData[`rec_${recIndex}_StationMC`] || "";

    const matchedSS = subSections.find(ss => {
        const displayName = ss.lineName ? `${ss.name} (${ss.lineName})` : ss.name;
        return displayName === currentVal || ss.name === currentVal;
    });

    let displayLineName = currentVal;
    let displaySectionName = "";

    if (matchedSS) {
        displayLineName = matchedSS.name;
        displaySectionName = matchedSS.lineName || matchedSS.sectionName || "";
    } else if (currentVal && currentVal.includes('(')) {
        const match = currentVal.match(/^(.*?)\s*\((.*?)\)$/);
        if (match) {
            displayLineName = match[1].trim();
            displaySectionName = match[2].trim();
        }
    }

    return (
        <div className="relative w-full h-full min-h-[36px] flex items-center justify-center p-1">
            <div className="text-center leading-tight text-[15px] font-medium break-words pointer-events-none select-none">
                {displayLineName ? (
                    <>
                        <span className="font-semibold text-slate-800">{displayLineName}</span>
                        {displaySectionName && (
                            <>
                                <br />
                                <span className="text-[12px] text-slate-600 font-normal">
                                    ({displaySectionName})
                                </span>
                            </>
                        )}
                    </>
                ) : (
                    <span className="text-slate-400">{isLoading ? "Loading..." : "-"}</span>
                )}
            </div>
            <select
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                value={currentVal}
                onChange={(e) => {
                    const val = e.target.value;
                    onInputChange(recIndex, 'StationMC', val);
                    // Clear process when station/mc changes
                    onInputChange(recIndex, 'Process', "");
                    // Clear ReqSkill since it's derived from Process
                    onInputChange(recIndex, 'ReqSkill', "");
                }}
                disabled={!departmentId || disabled}
                title={displaySectionName ? `${displayLineName} (${displaySectionName})` : displayLineName}
            >
                <option value="">{isLoading ? "Loading..." : "Select Station M/C"}</option>
                {currentVal && !subSections.some(ss => (ss.lineName ? `${ss.name} (${ss.lineName})` : ss.name) === currentVal) && (
                    <option value={currentVal}>{currentVal}</option>
                )}
                {subSections.map((ss, idx) => {
                    const displayName = ss.lineName ? `${ss.name} (${ss.lineName})` : ss.name;
                    return (
                        <option key={ss.id || ss._id || idx} value={displayName}>
                            {displayName}
                        </option>
                    );
                })}
            </select>
        </div>
    );
};

// Whether this row's Process is still the saved one: auto-fill (display name, Req. Skill) only runs
// on a Process the user picked, so opening a saved sheet never changes what it stored.
const isSavedProcess = (savedData, formData, recIndex) => {
    const saved = savedData?.[`rec_${recIndex}_Process`];
    return !!saved && saved === formData[`rec_${recIndex}_Process`];
};

const StationSelect = ({ recIndex, selectedSubSectionDisplayName, departmentId, sectionId, formData, savedData, onInputChange, disabled }) => {
    const { data: subSectionsData } = useGetSubSectionsQuery({ departmentId, sectionId }, { skip: !departmentId });
    const subSections = subSectionsData?.data || [];

    const subSection = subSections.find(ss => {
        const displayName = ss.lineName ? `${ss.name} (${ss.lineName})` : ss.name;
        return displayName === selectedSubSectionDisplayName;
    });
    const subSectionId = subSection?.id || subSection?._id;

    const { data: machinesData, isLoading } = useGetMachinesBySubSectionQuery(subSectionId, { skip: !subSectionId });
    const machines = machinesData?.data || [];

    useEffect(() => {
        // Never auto-fill a row the user cannot edit (e.g. a locked row), nor a saved Process
        if (disabled || isSavedProcess(savedData, formData, recIndex)) return;
        const currentProcess = formData[`rec_${recIndex}_Process`];
        const currentReqSkill = formData[`rec_${recIndex}_ReqSkill`];
        if (currentProcess && !currentReqSkill && machines.length > 0) {
            const machine = machines.find(m => m.name === currentProcess);
            const machineLevel = machine?.minimumRequiredLevel || machine?.subSectionMinimumRequiredLevel;
            if (machineLevel) {
                onInputChange(recIndex, 'ReqSkill', machineLevel);
            }
        }
    }, [machines, formData[`rec_${recIndex}_Process`], formData[`rec_${recIndex}_ReqSkill`], recIndex, onInputChange, disabled, savedData]);

    const currentVal = formData[`rec_${recIndex}_Process`] || "";
    let displaySubSectionName = subSection?.name || "";
    let displayLineName = subSection?.lineName || "";

    if (!displaySubSectionName && currentVal) {
        displaySubSectionName = currentVal;
    }

    return (
        <div className="relative w-full h-full min-h-[36px] flex items-center justify-center p-1">
            <div className="text-center leading-tight text-[15px] font-medium break-words pointer-events-none select-none">
                {currentVal ? (
                    <>
                        <span className="font-semibold text-slate-800">{displaySubSectionName || currentVal}</span>
                        {displayLineName && (
                            <>
                                <br />
                                <span className="text-[12px] text-slate-600 font-normal">
                                    {displayLineName}
                                </span>
                            </>
                        )}
                    </>
                ) : (
                    <span className="text-slate-400">{isLoading ? "Loading..." : "-"}</span>
                )}
            </div>
            <select
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                value={currentVal}
                onChange={(e) => {
                    const val = e.target.value;
                    onInputChange(recIndex, 'Process', val);
                    const selectedMachine = machines.find(m => m.name === val);
                    onInputChange(recIndex, 'ReqSkill', selectedMachine?.minimumRequiredLevel || selectedMachine?.subSectionMinimumRequiredLevel || "");
                }}
                disabled={!subSectionId || disabled}
                title={displaySubSectionName ? (displayLineName ? `${displaySubSectionName} (${displayLineName})` : displaySubSectionName) : "Select Process"}
            >
                <option value="">{isLoading ? "Loading..." : "Select Process"}</option>
                {currentVal && !machines.some(m => m.name === currentVal) && <option value={currentVal}>{currentVal}</option>}
                {machines.map((m, idx) => (
                    <option key={m.id || m._id || idx} value={m.name}>
                        {m.name}
                    </option>
                ))}
            </select>
        </div>
    );
};

const ProcessSelect = ({ recIndex, selectedLineName, allLines, formData, savedData, onInputChange, disabled }) => {
    const line = allLines.find(l => l.name === selectedLineName);
    const lineId = line?.id || line?._id;
    const { data: machinesData, isLoading } = useGetMachinesByLineQuery(lineId, { skip: !lineId });
    const machines = machinesData?.data || [];

    useEffect(() => {
        // Never auto-fill a row the user cannot edit (e.g. a locked row), nor a saved Process
        if (disabled || isSavedProcess(savedData, formData, recIndex)) return;
        const currentValue = formData[`rec_${recIndex}_Process`];
        if (currentValue && machines.length > 0) {
            const machine = machines.find(m => m.name === currentValue);
            if (machine && machine.subSectionName) {
                const newDisplayName = `${machine.subSectionName} (${machine.name})`;
                if (currentValue === machine.name && currentValue !== newDisplayName) {
                    onInputChange(recIndex, 'Process', newDisplayName);
                    const machineLevel = machine.minimumRequiredLevel || machine.subSectionMinimumRequiredLevel;
                    if (machineLevel) {
                        onInputChange(recIndex, 'ReqSkill', machineLevel);
                    }
                }
            }
        }
    }, [machines, formData[`rec_${recIndex}_Process`], recIndex, onInputChange, disabled, savedData]);

    useEffect(() => {
        if (disabled || isSavedProcess(savedData, formData, recIndex)) return;
        const currentProcess = formData[`rec_${recIndex}_Process`];
        const currentReqSkill = formData[`rec_${recIndex}_ReqSkill`];
        if (currentProcess && !currentReqSkill && machines.length > 0) {
            const machine = machines.find(m => {
                const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
                return displayName === currentProcess || m.name === currentProcess;
            });
            const machineLevel = machine?.minimumRequiredLevel || machine?.subSectionMinimumRequiredLevel;
            if (machineLevel) {
                onInputChange(recIndex, 'ReqSkill', machineLevel);
            }
        }
    }, [machines, formData[`rec_${recIndex}_Process`], formData[`rec_${recIndex}_ReqSkill`], recIndex, onInputChange, disabled, savedData]);

    const currentVal = formData[`rec_${recIndex}_Process`] || "";
    let displaySubSectionName = "";
    let displayLineName = selectedLineName || line?.name || "";

    if (currentVal) {
        const selectedMachine = machines.find(m => {
            const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
            return displayName === currentVal || m.name === currentVal;
        });

        if (selectedMachine && selectedMachine.subSectionName) {
            displaySubSectionName = selectedMachine.subSectionName;
            if (!displayLineName && selectedMachine.lineName) {
                displayLineName = selectedMachine.lineName;
            }
        } else if (currentVal.includes('(')) {
            const match = currentVal.match(/^(.*?)\s*\((.*?)\)$/);
            if (match) {
                displaySubSectionName = match[1].trim();
                if (!displayLineName) displayLineName = match[2].trim();
            } else {
                displaySubSectionName = currentVal;
            }
        } else {
            displaySubSectionName = currentVal;
        }
    }

    return (
        <div className="relative w-full h-full min-h-[36px] flex items-center justify-center p-1">
            <div className="text-center leading-tight text-[15px] font-medium break-words pointer-events-none select-none">
                {currentVal ? (
                    <>
                        <span className="font-semibold text-slate-800">{displaySubSectionName}</span>
                        {displayLineName && (
                            <>
                                <br />
                                <span className="text-[12px] text-slate-600 font-normal">
                                    {displayLineName}
                                </span>
                            </>
                        )}
                    </>
                ) : (
                    <span className="text-slate-400">{isLoading ? "Loading..." : "-"}</span>
                )}
            </div>
            <select
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                value={currentVal}
                onChange={(e) => {
                    const val = e.target.value;
                    onInputChange(recIndex, 'Process', val);
                    const selectedMachine = machines.find(m => {
                        const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
                        return displayName === val || m.name === val;
                    });
                    onInputChange(recIndex, 'ReqSkill', selectedMachine?.minimumRequiredLevel || selectedMachine?.subSectionMinimumRequiredLevel || "");
                }}
                disabled={disabled || !lineId}
                title={displaySubSectionName ? (displayLineName ? `${displaySubSectionName} (${displayLineName})` : displaySubSectionName) : "Select Process"}
            >
                <option value="">{isLoading ? "Loading..." : "Select Process"}</option>
                {machines.map((m, idx) => {
                    const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
                    return (
                        <option key={m.id || m._id || idx} value={displayName}>
                            {displayName}
                        </option>
                    );
                })}
                {currentVal && !machines.some(m => (m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name) === currentVal || m.name === currentVal) && (
                    <option value={currentVal}>{currentVal}</option>
                )}
            </select>
        </div>
    );
};

const ProblemSelect = ({ recIndex, value, onChange, disabled }) => {
    const options = [
        "Associate on planned leave",
        "Absent without information (During start of shift)",
        "New associates",
        "Job Rotation",
        "Multi-skill",
        "Associate work after Long vacation (1 month)",
        "Planned Gate pass",
        "Other"
    ];

    const isPredefined = options.slice(0, -1).includes(value);
    const showOtherInput = value === "Other" || (value && !isPredefined);

    return (
        <div className="relative w-full h-full min-h-[36px] flex flex-col items-center justify-center p-1 min-w-[120px]">
            <div className="text-center leading-tight text-[15px] font-semibold text-blue-800 break-words whitespace-normal pointer-events-none select-none w-full">
                {value ? (isPredefined ? value : (value === "Other" ? "Other" : value)) : <span className="text-slate-400 font-normal text-xs">Select Problem</span>}
            </div>
            <select
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                value={isPredefined ? value : (value ? "Other" : "")}
                onChange={(e) => {
                    const val = e.target.value;
                    onChange(recIndex, 'Problem', val);
                }}
                disabled={disabled}
                title={value || "Select Problem"}
            >
                <option value="">Select Problem</option>
                {options.map((opt, idx) => (
                    <option key={idx} value={opt}>{opt}</option>
                ))}
            </select>
            {showOtherInput && (
                <div className="w-full mt-1 z-10">
                    <AutoResizeTextarea
                        placeholder="Enter problem details..."
                        value={value === "Other" ? "" : value}
                        disabled={disabled}
                        onChange={(e) => onChange(recIndex, 'Problem', e.target.value)}
                        className="text-blue-600 font-bold border-t border-dashed border-blue-200 pt-1 text-center w-full"
                    />
                </div>
            )}
        </div>
    );
};

const _OldStationSelect = ({ recIndex, selectedSubSectionDisplayName, departmentId, sectionId, formData, onInputChange, disabled }) => {
    const { data: subSectionsData } = useGetSubSectionsQuery({ departmentId, sectionId }, { skip: !departmentId });
    const subSections = subSectionsData?.data || [];

    // Find the subSection object to get its ID
    const subSection = subSections.find(ss => {
        const displayName = ss.lineName ? `${ss.name} (${ss.lineName})` : ss.name;
        return displayName === selectedSubSectionDisplayName;
    });
    const subSectionId = subSection?.id || subSection?._id;

    const { data: machinesData, isLoading } = useGetMachinesBySubSectionQuery(subSectionId, { skip: !subSectionId });
    const machines = machinesData?.data || [];

    // Auto-fill ReqSkill when machines load and Process is pre-selected but ReqSkill is empty
    useEffect(() => {
        const currentProcess = formData[`rec_${recIndex}_Process`];
        const currentReqSkill = formData[`rec_${recIndex}_ReqSkill`];
        if (currentProcess && !currentReqSkill && machines.length > 0) {
            const machine = machines.find(m => m.name === currentProcess);
            const machineLevel = machine?.minimumRequiredLevel || machine?.subSectionMinimumRequiredLevel;
            if (machineLevel) {
                onInputChange(recIndex, 'ReqSkill', machineLevel);
            }
        }
    }, [machines, formData[`rec_${recIndex}_Process`], formData[`rec_${recIndex}_ReqSkill`], recIndex, onInputChange]);

    return (
        <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
            value={formData[`rec_${recIndex}_Process`] || ""}
            onChange={(e) => {
                const val = e.target.value;
                onInputChange(recIndex, 'Process', val);
                // Auto-set ReqSkill from the selected machine's minimumRequiredLevel
                const selectedMachine = machines.find(m => m.name === val);
                onInputChange(recIndex, 'ReqSkill', selectedMachine?.minimumRequiredLevel || selectedMachine?.subSectionMinimumRequiredLevel || "");
            }}
            disabled={!subSectionId}
        >
            <option value="">{isLoading ? "Loading..." : "Select Process"}</option>
            {machines.map((m, idx) => (
                <option key={m.id || m._id || idx} value={m.name}>
                    {m.name}
                </option>
            ))}
        </select>
    );
};

const _OldProcessSelect = ({ recIndex, selectedLineName, allLines, formData, onInputChange, disabled }) => {
    const line = allLines.find(l => l.name === selectedLineName);
    const lineId = line?.id || line?._id;
    // console.log(`[ProcessSelect] Row ${recIndex}: Line=${selectedLineName}, ID=${lineId}`);
    const { data: machinesData, isLoading } = useGetMachinesByLineQuery(lineId, { skip: !lineId });
    const machines = machinesData?.data || [];

    // Auto-migrate old values (machine name only) to new format (subsection (machine)) AND set ReqSkill
    useEffect(() => {
        const currentValue = formData[`rec_${recIndex}_Process`];
        if (currentValue && machines.length > 0) {
            const machine = machines.find(m => m.name === currentValue);
            if (machine && machine.subSectionName) {
                const newDisplayName = `${machine.subSectionName} (${machine.name})`;
                // If it's a exact match for machine name but not the new format, upgrade it
                if (currentValue === machine.name && currentValue !== newDisplayName) {
                    onInputChange(recIndex, 'Process', newDisplayName);
                    const machineLevel = machine.minimumRequiredLevel || machine.subSectionMinimumRequiredLevel;
                    if (machineLevel) {
                        onInputChange(recIndex, 'ReqSkill', machineLevel);
                    }
                }
            }
        }
    }, [machines, formData[`rec_${recIndex}_Process`], recIndex, onInputChange]);

    // Auto-fill ReqSkill when machines load and Process is pre-selected but ReqSkill is empty
    useEffect(() => {
        const currentProcess = formData[`rec_${recIndex}_Process`];
        const currentReqSkill = formData[`rec_${recIndex}_ReqSkill`];
        if (currentProcess && !currentReqSkill && machines.length > 0) {
            const machine = machines.find(m => {
                const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
                return displayName === currentProcess || m.name === currentProcess;
            });
            const machineLevel = machine?.minimumRequiredLevel || machine?.subSectionMinimumRequiredLevel;
            if (machineLevel) {
                onInputChange(recIndex, 'ReqSkill', machineLevel);
            }
        }
    }, [machines, formData[`rec_${recIndex}_Process`], formData[`rec_${recIndex}_ReqSkill`], recIndex, onInputChange]);

    return (
        <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
            value={formData[`rec_${recIndex}_Process`] || ""}
            onChange={(e) => {
                const val = e.target.value;
                onInputChange(recIndex, 'Process', val);
                // Auto-set ReqSkill from the selected machine's minimumRequiredLevel
                const selectedMachine = machines.find(m => {
                    const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
                    return displayName === val || m.name === val;
                });
                onInputChange(recIndex, 'ReqSkill', selectedMachine?.minimumRequiredLevel || selectedMachine?.subSectionMinimumRequiredLevel || "");
            }}
            disabled={disabled || !lineId}
        >
            <option value="">{isLoading ? "Loading..." : "Select Process"}</option>
            {machines.map((m, idx) => {
                const displayName = m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name;
                return (
                    <option key={m.id || m._id || idx} value={displayName}>
                        {displayName}
                    </option>
                );
            })}
            {/* Fallback for saved values that don't match current machine list but exist in formData */}
            {formData[`rec_${recIndex}_Process`] && !machines.some(m => (m.subSectionName ? `${m.subSectionName} (${m.name})` : m.name) === formData[`rec_${recIndex}_Process`] || m.name === formData[`rec_${recIndex}_Process`]) && (
                <option value={formData[`rec_${recIndex}_Process`]}>{formData[`rec_${recIndex}_Process`]}</option>
            )}
        </select>
    );
};

const _OldProblemSelect = ({ recIndex, value, onChange, disabled }) => {
    const options = [
        "Associate on planned leave",
        "Absent without information (During start of shift)",
        "New associates",
        "Job Rotation",
        "Multi-skill",
        "Associate work after Long vacation (1 month)",
        "Planned Gate pass",
        "Other"
    ];

    // Check if the current value is one of the predefined options (excluding "Other")
    const isPredefined = options.slice(0, -1).includes(value);
    const showOtherInput = value === "Other" || (value && !isPredefined);

    return (
        <div className="flex flex-col gap-1 min-w-[120px]">
            <select
                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px] font-semibold text-blue-800"
                value={isPredefined ? value : (value ? "Other" : "")}
                onChange={(e) => {
                    const val = e.target.value;
                    onChange(recIndex, 'Problem', val);
                }}
                disabled={disabled}
            >
                <option value="">Select Problem</option>
                {options.map((opt, idx) => (
                    <option key={idx} value={opt}>{opt}</option>
                ))}
            </select>
            {showOtherInput && (
                <AutoResizeTextarea
                    placeholder="Enter problem details..."
                    value={value === "Other" ? "" : value}
                    disabled={disabled}
                    onChange={(e) => onChange(recIndex, 'Problem', e.target.value)}
                    className="text-blue-600 font-bold border-t border-dashed border-blue-200 pt-1"
                />
            )}
        </div>
    );
};

const AutoResizeTextarea = ({ value, onChange, placeholder, className, ...props }) => {
    return (
        <div className="grid min-w-[20px] relative w-max max-w-full">
            <div
                className={cn("invisible whitespace-pre-wrap min-h-[1.2rem] px-0 py-0.5 m-0 text-left pointer-events-none text-[16px]", className)}
                style={{ gridArea: '1 / 1 / 2 / 2' }}
            >
                {value || placeholder || ' '}
            </div>
            <textarea
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                className={cn("bg-transparent resize-none overflow-hidden focus:outline-none w-full h-full px-0 py-0.5 m-0 block text-black z-10 text-[16px]", className)}
                style={{ gridArea: '1 / 1 / 2 / 2' }}
                rows={1}
                {...props}
            />
        </div>
    );
};

// Parses a "YYYY-MM-DD" string as local midnight instead of UTC midnight (avoids the
// day-shift that `new Date("YYYY-MM-DD")` causes in timezones behind UTC).
const parseLocalJSDate = (dateStr) => {
    if (!dateStr) return new Date(NaN);
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return new Date(dateStr);
    return new Date(year, month - 1, day);
};

const DaysInput = ({ value, onChange, baseDate, disabled }) => {
    const [isFocused, setIsFocused] = useState(false);

    const calculateDays = (targetDate) => {
        if (!targetDate) return "";
        // Anchor to the sheet's own date rather than "today" so the day count stays
        // fixed as a historical record instead of counting down after the fact.
        const base = baseDate ? parseLocalJSDate(baseDate) : new Date();
        base.setHours(0, 0, 0, 0);
        const target = parseLocalJSDate(targetDate);
        if (isNaN(target.getTime())) return targetDate;

        target.setHours(0, 0, 0, 0);
        const diffTime = target.getTime() - base.getTime();
        // Math.round handles the floating point issues with daylight savings etc.
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;

        return `${diffDays} days`;
    };

    return (
        <input
            type={isFocused ? "date" : "text"}
            className="w-full text-center bg-transparent outline-none h-7 text-[16px]"
            value={isFocused ? value : (calculateDays(value) || "")}
            onChange={onChange}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="Select Date"
            min={todayStr}
            disabled={disabled}
        />
    );
};

// Flips an already approved/rejected row (daily5m:change_row_status). Changing to Reject goes
// through RejectReasonDialog via handleActionRow; changing to Approve asks for confirmation first.
const ChangeRowDecisionButton = ({ recIndex, rowStatus, handleActionRow }) => {
    if (rowStatus === 'APPROVED') {
        return (
            <Button
                size="sm"
                variant="outline"
                className="h-6 w-full mt-1 px-1 text-red-600 border-red-200 hover:bg-red-50 bg-white text-[9px] font-bold uppercase print:hidden"
                onClick={() => handleActionRow(recIndex, 'reject')}
                title="Change this approved row to rejected"
            >
                Change to Reject
            </Button>
        );
    }
    return (
        <Button
            size="sm"
            className="h-6 w-full mt-1 px-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-bold uppercase print:hidden"
            onClick={() => {
                if (window.confirm(`Change row ${recIndex + 1} from Rejected to Approved? Its rejection reason will be removed.`)) {
                    handleActionRow(recIndex, 'approve');
                }
            }}
            title="Change this rejected row to approved"
        >
            Change to Approve
        </Button>
    );
};

// Content of a Dimension Check cell:
//  - not reached yet: blurred, with a centred lock, until the earlier checks are complete;
//  - saved and locked: sharp and readable, with a small corner lock (its tooltip says when and by whom);
//  - otherwise as is.
const DimCheckGate = ({ stage, children }) => {
    if (stage?.blurred) {
        return (
            <div className="relative cursor-not-allowed" title={stage.hint}>
                <div className="blur-[2px] opacity-50 pointer-events-none select-none print:blur-none print:opacity-100">{children}</div>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none print:hidden">
                    <IconLock size={14} className="text-slate-500" />
                </div>
            </div>
        );
    }
    if (stage?.showSavedBadge) {
        return (
            <div className="relative bg-slate-50/70" title={stage.hint}>
                {children}
                <span className="absolute top-0 right-0 text-slate-400 pointer-events-none print:hidden" aria-label={`${stage.label} Check locked`}>
                    <IconLock size={11} />
                </span>
            </div>
        );
    }
    return children;
};

const dimLockTitle = (dim) => {
    const at = dim?.lockedAt ? new Date(dim.lockedAt).toLocaleString() : null;
    return `Locked after the 3rd Dimension Check was saved${at ? ` (${at}${dim.lockedBy ? `, ${dim.lockedBy}` : ''})` : ''}. Only an admin can change it.`;
};

// Sr. No. cell content: the row number, a lock mark for a locked row, plus a delete button when `onDeleteRow` is given.
const RowNumberCell = ({ recIndex, onDeleteRow, dim }) => (
    <div className="flex flex-col items-center justify-center gap-1">
        <span>{recIndex + 1}</span>
        {dim?.isFinalized && (
            <span className="text-slate-500 print:hidden" title={dimLockTitle(dim)} aria-label={`Row ${recIndex + 1} is locked`}>
                <IconLock size={14} />
            </span>
        )}
        {onDeleteRow && (
            <button
                type="button"
                onClick={() => onDeleteRow(recIndex)}
                className="flex items-center justify-center h-6 w-6 rounded text-red-500 hover:text-red-700 hover:bg-red-50 print:hidden"
                title={`Delete row ${recIndex + 1}`}
                aria-label={`Delete row ${recIndex + 1}`}
            >
                <IconTrash size={14} />
            </button>
        )}
    </div>
);

const CrimpingRecord = ({ recIndex, formData, initialFormData, handleInputChange, departmentId, sectionId, canApprove, canChangeRowDecision, authUser, isLocked, isSubmitter, handleActionRow, skillLevels, canEditSubmitted5M, hasEditPermission, isReview, selectedDate, recordStatus, canEditApprovedDate, dateMin, dateMax, onDeleteRow, dim }) => {
    const params = ['C/H', 'I/H', 'Strength', 'Length', 'Visual'];
    const rowStatus = formData[`rec_${recIndex}_RowStatus`];
    // A row locked after its 3rd Dimension Check is read-only for everyone but admins
    const dimLocked = !!dim?.lockedForUser;
    // The Date of an approved row is governed by its own permission, independent of the row lock
    const isDateApproved = rowStatus === 'APPROVED' || (recordStatus === 'APPROVED' && !!initialFormData[`rec_${recIndex}_Date`]);
    const isDateLocked = dimLocked || isReview || !hasEditPermission || (isDateApproved ? !canEditApprovedDate : isLocked);
    // Helper to determine if a specific containment field is locked
    const isFieldLocked = (field, isCheckField = false) => {
        if (isReview || !hasEditPermission) return true;
        if (rowStatus === 'APPROVED' && !authUser?.isAdmin) return true;
        if (rowStatus && !canEditSubmitted5M) return true;
        if (isCheckField && initialFormData[`rec_${recIndex}_${field}`] && !canEditSubmitted5M) return true;
        return false;
    };
    const isRetroLocked = dimLocked || isFieldLocked();
    // Containment Action fields stay editable after the row is approved
    const isContainmentLocked = dimLocked || isReview || !hasEditPermission;
    // 2nd/3rd Dimension Check open once the check before it is complete
    const stage = (n) => dim?.stages?.[n];
    const isCheckLocked = (n) => isContainmentLocked || !!stage(n)?.lockedForUser;

    return (
        <>
            {/* Row 1: Common fields and first parameter */}
            <tr className="hover:bg-slate-50">
                <td rowSpan="5" className="border border-black py-0.5 px-0 text-center w-10 min-w-[36px] max-w-[48px]"><RowNumberCell recIndex={recIndex} onDeleteRow={onDeleteRow} dim={dim} /></td>
                <td rowSpan="5" className="border border-black py-0.5 px-0"><input data-fields={`rec_${recIndex}_Date`} type="date" disabled={isDateLocked} className="w-full text-center bg-transparent h-7 text-[16px]" placeholder="Date" value={formData[`rec_${recIndex}_Date`] || ""} onChange={(e) => handleInputChange(recIndex, 'Date', e.target.value)} min={dateMin} max={dateMax} /></td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 text-center align-middle">
                    <SubSectionSelect
                        recIndex={recIndex}
                        departmentId={departmentId}
                        sectionId={sectionId}
                        formData={formData}
                        onInputChange={handleInputChange}
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0">
                    <select data-fields={`rec_${recIndex}_Shift`}
                        className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                        value={formData[`rec_${recIndex}_Shift`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'Shift', e.target.value)}
                        disabled={isLocked}
                    >
                        <option value="">-</option>
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="G">G</option>
                        <option value="C">C</option>
                    </select>
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0">
                    <select data-fields={`rec_${recIndex}_Type`}
                        className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                        value={formData[`rec_${recIndex}_Type`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'Type', e.target.value)}
                        disabled={isLocked}
                    >
                        <option value="">Select Type</option>
                        <option value="Planned">Planned</option>
                        <option value="Un-Planned">Un-Planned</option>
                    </select>
                </td>
                <td data-fields={`rec_${recIndex}_Problem`} rowSpan="5" className="border border-black py-0.5 px-0">
                    <ProblemSelect
                        recIndex={recIndex}
                        value={formData[`rec_${recIndex}_Problem`] || ""}
                        onChange={handleInputChange}
                        disabled={isLocked}
                    />
                </td>
                <td data-fields={`rec_${recIndex}_StationMC rec_${recIndex}_Process`} rowSpan="5" className="border border-black py-0.5 px-0">
                    <StationSelect
                        recIndex={recIndex}
                        selectedSubSectionDisplayName={formData[`rec_${recIndex}_StationMC`]}
                        departmentId={departmentId}
                        sectionId={sectionId}
                        formData={formData}
                        savedData={initialFormData}
                        onInputChange={handleInputChange}
                        disabled={isLocked}
                    />
                </td>

                {/* Auth Person (Operator/Inspector Name, ID, Current Skill Level) */}
                <td data-fields={`rec_${recIndex}_OperatorName`} rowSpan="5" className="border border-black p-0.5 min-w-[100px]">
                    <UserAutocomplete
                        compact
                        departmentId={departmentId}
                        value={formData[`rec_${recIndex}_OperatorName`] || ""}
                        onChange={(user) => {
                            handleInputChange(recIndex, 'OperatorName', user.fullName);
                            handleInputChange(recIndex, 'CSL', user.currentLevel || "L1");
                            handleInputChange(recIndex, 'OperatorId', user.empId || "");
                        }}
                        placeholder="Operator..."
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black p-0.5 text-center font-mono text-[16px]">
                    {formData[`rec_${recIndex}_OperatorId`] || ""}
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 text-center">
                    <AutoResizeTextarea data-fields={`rec_${recIndex}_CSL`}
                        className="text-center"
                        placeholder="CSL"
                        value={formData[`rec_${recIndex}_CSL`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'CSL', e.target.value)}
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 text-center">
                    <input data-fields={`rec_${recIndex}_ReqSkill`}
                        type="text"
                        className="w-full text-center bg-transparent outline-none h-7 text-[16px]"
                        value={formData[`rec_${recIndex}_ReqSkill`] || ""}
                        placeholder="Auto"
                        disabled
                    />
                </td>

                <td data-fields={`rec_${recIndex}_DeputedPerson`} rowSpan="5" className="border border-black p-0.5 min-w-[100px]">
                    <UserAutocomplete
                        value={formData[`rec_${recIndex}_DeputedPerson`] || ""}
                        onChange={({ fullName, empId, departmentId, deptName, lineName, subSectionName, currentLevel }) => {
                            handleInputChange(recIndex, 'DeputedPerson', fullName);
                            handleInputChange(recIndex, 'EmpCode', empId);
                            handleInputChange(recIndex, 'DeputedDeptId', departmentId);
                            handleInputChange(recIndex, 'DeputedDeptName', deptName);
                            handleInputChange(recIndex, 'DeputedLineName', lineName);
                            handleInputChange(recIndex, 'DeputedSubSectionName', subSectionName);
                            handleInputChange(recIndex, 'ActSkill', currentLevel || "L1");
                            handleInputChange(recIndex, 'From', formatHierarchyOption(subSectionName, lineName));
                        }}
                        placeholder="Deputed Person"
                        compact={true}
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 text-center">
                    <AutoResizeTextarea data-fields={`rec_${recIndex}_EmpCode`}
                        className="text-center"
                        placeholder="Emp Code"
                        value={formData[`rec_${recIndex}_EmpCode`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'EmpCode', e.target.value)}
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0">
                    <select data-fields={`rec_${recIndex}_ActSkill`}
                        className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                        value={formData[`rec_${recIndex}_ActSkill`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'ActSkill', e.target.value)}
                        disabled={isLocked}
                    >
                        <option value="">Act Skill</option>
                        <option value="Under Monitoring">Under Monitoring</option>
                        {(skillLevels || []).map((level, idx) => (
                            <option key={level.id || level._id || idx} value={level.name}>{level.name}</option>
                        ))}
                    </select>
                </td>
                <td data-fields={`rec_${recIndex}_From`} rowSpan="5" className="border border-black py-0.5 px-0">
                    <LineSelect
                        recIndex={recIndex}
                        formData={formData}
                        onInputChange={handleInputChange}
                        disabled={isLocked}
                    />
                </td>
                <td data-fields={`rec_${recIndex}_DeputedOnPlan`} rowSpan="5" className="border border-black py-0.5 px-0">
                    <DaysInput
                        value={formData[`rec_${recIndex}_DeputedOnPlan`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'DeputedOnPlan', e.target.value)}
                        baseDate={formData[`rec_${recIndex}_Date`] || selectedDate}
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0">
                    <select data-fields={`rec_${recIndex}_OJT`}
                        className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                        value={formData[`rec_${recIndex}_OJT`] || ""}
                        onChange={(e) => handleInputChange(recIndex, 'OJT', e.target.value)}
                        disabled={isLocked}
                    >
                        <option value="">Select</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                    </select>
                </td>

                {/* Retro Parameters (First of 5) */}
                <td className="border border-black p-0.5 text-center font-bold bg-gray-50"><AutoResizeTextarea data-fields={`rec_${recIndex}_Param_${params[0]}`} className="text-center font-bold bg-transparent" value={formData[`rec_${recIndex}_Param_${params[0]}`] !== undefined ? formData[`rec_${recIndex}_Param_${params[0]}`] : params[0]} onChange={(e) => handleInputChange(recIndex, `Param_${params[0]}`, e.target.value)} disabled={isRetroLocked} /></td>
                <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro_${params[0]}_F`} className="text-center" value={formData[`rec_${recIndex}_Retro_${params[0]}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${params[0]}_F`, e.target.value)} disabled={isRetroLocked} /></td>
                <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro_${params[0]}_R`} className="text-center" value={formData[`rec_${recIndex}_Retro_${params[0]}_R`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${params[0]}_R`, e.target.value)} disabled={isRetroLocked} /></td>
                <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Result_${params[0]}_F`} className="text-center" value={formData[`rec_${recIndex}_Result_${params[0]}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Result_${params[0]}_F`, e.target.value)} disabled={isRetroLocked} /></td>
                <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Result_${params[0]}_R`} className="text-center" value={formData[`rec_${recIndex}_Result_${params[0]}_R`] || ""} onChange={(e) => handleInputChange(recIndex, `Result_${params[0]}_R`, e.target.value)} disabled={isRetroLocked} /></td>
                <td rowSpan="2" className="border border-black p-0.5 text-center align-middle">
                    <div className="flex flex-col h-full items-center justify-center gap-1">
                        <select data-fields={`rec_${recIndex}_Retro_Status_Top`}
                            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                            value={formData[`rec_${recIndex}_Retro_Status_Top`] !== undefined ? formData[`rec_${recIndex}_Retro_Status_Top`] : "OK"}
                            onChange={(e) => handleInputChange(recIndex, 'Retro_Status_Top', e.target.value)}
                            disabled={isRetroLocked}
                        >
                            <option value="OK">OK</option>
                            <option value="Rework">Rework</option>
                            <option value="Scrap">Scrap</option>
                        </select>
                        <div className="w-full h-px bg-black/10" />
                    </div>
                </td>

                {/* Setup Part Info */}
                <td rowSpan="5" className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_InspectorName`} className="text-center" value={formData[`rec_${recIndex}_InspectorName`] || ""} onChange={(e) => handleInputChange(recIndex, 'InspectorName', e.target.value)} disabled={isLocked} /></td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 w-16 min-w-[60px] max-w-[110px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_PartNo`} className="text-center" value={formData[`rec_${recIndex}_PartNo`] || ""} onChange={(e) => handleInputChange(recIndex, 'PartNo', e.target.value)} disabled={isLocked} /></td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 w-14 min-w-[50px] max-w-[95px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_LotNo`} className="text-center" value={formData[`rec_${recIndex}_LotNo`] || ""} onChange={(e) => handleInputChange(recIndex, 'LotNo', e.target.value)} disabled={isLocked} /></td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 w-16 min-w-[60px] max-w-[100px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_CircuitNo`} className="text-center" value={formData[`rec_${recIndex}_CircuitNo`] || ""} onChange={(e) => handleInputChange(recIndex, 'CircuitNo', e.target.value)} disabled={isLocked} /></td>

                {/* Setup Verification sub-row */}
                <td className="border border-black p-0.5 text-center font-bold bg-gray-50">
                    <div className="flex flex-col items-center leading-tight">
                        <span>{params[0]}</span>
                        <span className="text-[16px] text-gray-500 font-normal">W/H</span>
                    </div>
                </td>
                <td className="border border-black py-0.5 px-0">
                    <AutoResizeTextarea data-fields={`rec_${recIndex}_Setup_${params[0]}_F`} className="text-center" value={formData[`rec_${recIndex}_Setup_${params[0]}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Setup_${params[0]}_F`, e.target.value)} disabled={isLocked} />
                </td>
                <td className="border border-black py-0.5 px-0">
                    <AutoResizeTextarea data-fields={`rec_${recIndex}_Setup_${params[0]}_R`} className="text-center" value={formData[`rec_${recIndex}_Setup_${params[0]}_R`] || ""} onChange={(e) => handleInputChange(recIndex, `Setup_${params[0]}_R`, e.target.value)} disabled={isLocked} />
                </td>

                <td data-fields={`rec_${recIndex}_QA_Incharge`} rowSpan="5" className="border border-black p-0.5 text-[16px]">
                    <AssignmentSelect
                        departmentId={departmentId}
                        role="QA_SHIFT_INCHARGE"
                        value={formData[`rec_${recIndex}_QA_Incharge`] || ""}
                        onChange={(val) => handleInputChange(recIndex, 'QA_Incharge', val)}
                        placeholder="QA Shift IC"
                        className='text-[16px]'
                        disabled={isLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Result_Status`} className="text-center" value={formData[`rec_${recIndex}_Result_Status`] || ""} onChange={(e) => handleInputChange(recIndex, 'Result_Status', e.target.value)} disabled={isLocked} /></td>

                {/* Containment */}
                <td data-fields={`rec_${recIndex}_Cont_SupportPerson`} rowSpan="5" className="border border-black py-0.5 px-0">
                    <UserAutocomplete
                        value={formData[`rec_${recIndex}_Cont_SupportPerson`] || ""}
                        onChange={({ fullName }) => handleInputChange(recIndex, 'Cont_SupportPerson', fullName)}
                        placeholder="Support Person"
                        compact={true}
                        disabled={isContainmentLocked}
                    />
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 w-12 min-w-[42px] max-w-[65px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_Cont_ProdQty`} className="text-center" value={formData[`rec_${recIndex}_Cont_ProdQty`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_ProdQty', e.target.value)} disabled={isContainmentLocked} /></td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 w-12 min-w-[42px] max-w-[65px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_Cont_NGQty`} className="text-center" value={formData[`rec_${recIndex}_Cont_NGQty`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_NGQty', e.target.value)} disabled={isContainmentLocked} /></td>

                {/* Dimension Check 1st */}
                <td rowSpan="2" className="border border-black p-0.5 align-top">
                    <DimCheckGate stage={stage(0)}>
                    <div className="flex flex-col text-[16px] p-0.5 h-full">
                        <div className="font-semibold mb-1">C/H:</div>
                        <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5"><span className="mr-0.5">Std.-</span><input data-fields={`rec_${recIndex}_Cont_CH_Std1`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_CH_Std1`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_CH_Std1', e.target.value)} disabled={isCheckLocked(0)} /></label>
                        <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full"><span className="mr-0.5">Obs.-</span><input data-fields={`rec_${recIndex}_Cont_CH_Obs1`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_CH_Obs1`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_CH_Obs1', e.target.value)} disabled={isCheckLocked(0)} /></label>
                    </div>
                    </DimCheckGate>
                </td>
                {/* Dimension Check 2nd */}
                <td rowSpan="2" className="border border-black p-0.5 align-top">
                    <DimCheckGate stage={stage(1)}>
                    <div className="flex flex-col text-[16px] p-0.5 h-full">
                        <div className="font-semibold mb-1">C/H:</div>
                        <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5"><span className="mr-0.5">Std.-</span><input data-fields={`rec_${recIndex}_Cont_CH_Std2`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_CH_Std2`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_CH_Std2', e.target.value)} disabled={isCheckLocked(1)} /></label>
                        <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full"><span className="mr-0.5">Obs.-</span><input data-fields={`rec_${recIndex}_Cont_CH_Obs2`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_CH_Obs2`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_CH_Obs2', e.target.value)} disabled={isCheckLocked(1)} /></label>
                    </div>
                    </DimCheckGate>
                </td>
                {/* Dimension Check 3rd */}
                <td rowSpan="2" className="border border-black p-0.5 align-top">
                    <DimCheckGate stage={stage(2)}>
                    <div className="flex flex-col text-[16px] p-0.5 h-full">
                        <div className="font-semibold mb-1">C/H:</div>
                        <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5"><span className="mr-0.5">Std.-</span><input data-fields={`rec_${recIndex}_Cont_CH_Std3`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_CH_Std3`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_CH_Std3', e.target.value)} disabled={isCheckLocked(2)} /></label>
                        <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full"><span className="mr-0.5">Obs.-</span><input data-fields={`rec_${recIndex}_Cont_CH_Obs3`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_CH_Obs3`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_CH_Obs3', e.target.value)} disabled={isCheckLocked(2)} /></label>
                    </div>
                    </DimCheckGate>
                </td>
                <td rowSpan="5" className="border border-black py-0.5 px-0 w-20 min-w-[70px] max-w-[130px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_Remarks`} placeholder="Remarks" value={formData[`rec_${recIndex}_Remarks`] || ""} onChange={(e) => handleInputChange(recIndex, 'Remarks', e.target.value)} disabled={isContainmentLocked} /></td>

                <td rowSpan="5" className="border border-black py-0.5 px-0">
                    <div className="flex flex-col gap-1">
                        <AutoResizeTextarea data-fields={`rec_${recIndex}_Process_Owner`}
                            className="text-center font-bold text-blue-700"

                            value={formData[`rec_${recIndex}_Process_Owner`] || ""}
                            onChange={(e) => handleInputChange(recIndex, 'Process_Owner', e.target.value)}
                            placeholder="Owner"
                            disabled={isLocked}
                        />
                    </div>
                </td>

                <td rowSpan="5" className="border border-black py-0.5 px-0">
                    <div className="flex flex-col gap-1">
                        <AutoResizeTextarea data-fields={`rec_${recIndex}_Approved_By`}
                            className="text-center font-bold text-blue-700"
                            value={formData[`rec_${recIndex}_Approved_By`] || ""}
                            onChange={(e) => handleInputChange(recIndex, 'Approved_By', e.target.value)}
                            placeholder="Approver"
                            disabled={isLocked}
                        />
                    </div>
                </td>

                <td rowSpan="5" className="border border-black p-0.5 align-middle text-center bg-slate-50/20 w-28">
                    <div className="flex flex-col items-center justify-center min-h-[100px]">
                        {rowStatus ? (
                            <div className="flex flex-col items-center w-full max-w-[90px]">
                                <div className={`p-2 rounded flex flex-col items-center gap-1 border shadow-sm ${rowStatus === 'APPROVED'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-red-50 text-red-700 border-red-200'
                                    }`}>
                                    <div className="flex items-center gap-1 font-black text-[10px] uppercase tracking-wider">
                                        {rowStatus === 'APPROVED' ? <IconCheck size={16} className="stroke-[3]" /> : <IconX size={16} className="stroke-[3]" />}
                                        {rowStatus}
                                    </div>
                                    <div
                                        className="text-[12px] font-bold leading-none"
                                        title={formData[`rec_${recIndex}_ActionAt`] ? new Date(formData[`rec_${recIndex}_ActionAt`]).toLocaleString() : undefined}
                                    >
                                        {formData[`rec_${recIndex}_ActionBy`]}
                                    </div>
                                </div>
                                {canApprove && canChangeRowDecision && (
                                    <ChangeRowDecisionButton recIndex={recIndex} rowStatus={rowStatus} handleActionRow={handleActionRow} />
                                )}
                            </div>
                        ) : (
                            (canApprove || authUser?.role === 'ADMIN') && formData[`rec_${recIndex}_Date`] ? (
                                <div className="flex flex-col gap-2 p-1 w-full max-w-[90px]">
                                    <Button
                                        size="sm"
                                        className="h-7 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase shadow-sm"
                                        onClick={() => handleActionRow(recIndex, 'approve')}
                                    >
                                        Approve
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 w-full border-red-200 text-red-600 hover:bg-red-50 font-bold text-[10px] uppercase shadow-sm"
                                        onClick={() => handleActionRow(recIndex, 'reject')}
                                    >
                                        Reject
                                    </Button>
                                </div>
                            ) : isSubmitter && canApprove && formData[`rec_${recIndex}_Date`] ? (
                                <div className="text-[10px] text-orange-600 font-bold text-center leading-tight">
                                    Self-Approval <br /> Restricted
                                </div>
                            ) : (
                                <div className="text-[10px] text-slate-400 font-medium italic">
                                    {!formData[`rec_${recIndex}_Date`] ? "Fill Date" : "Verify-Row"}
                                </div>
                            )
                        )}
                    </div>
                </td>
            </tr>

            {/* Remaining sub-rows for parameters */}
            {params.slice(1).map(p => (
                <tr key={p} className="hover:bg-slate-50">
                    <td className="border border-black p-0.5 text-center font-bold bg-gray-50"><AutoResizeTextarea data-fields={`rec_${recIndex}_Param_${p}`} className="text-center font-bold bg-transparent" value={formData[`rec_${recIndex}_Param_${p}`] !== undefined ? formData[`rec_${recIndex}_Param_${p}`] : p} onChange={(e) => handleInputChange(recIndex, `Param_${p}`, e.target.value)} disabled={isRetroLocked} /></td>
                    {p === 'Visual' ? (
                        <>
                            <td className="border border-black p-0.5 text-center text-[16px] bg-gray-50 font-bold">Total Qty</td>
                            <td className="border border-black py-0.5 px-0"><input data-fields={`rec_${recIndex}_Retro_${p}_TQ`} type="text" className="w-full text-center bg-transparent h-7 text-[16px]" value={formData[`rec_${recIndex}_Retro_${p}_TQ`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${p}_TQ`, e.target.value)} disabled={isRetroLocked} /></td>
                            <td className="border border-black p-0.5 text-center text-[16px] bg-gray-50 font-bold">NG Qty</td>
                            <td className="border border-black py-0.5 px-0"><input data-fields={`rec_${recIndex}_Retro_${p}_NG`} type="text" className="w-full text-center bg-transparent h-7 text-[16px]" value={formData[`rec_${recIndex}_Retro_${p}_NG`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${p}_NG`, e.target.value)} disabled={isRetroLocked} /></td>
                        </>
                    ) : p === 'Length' ? (
                        <>
                            <td colSpan="2" className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro_${p}_F`} className="text-center" value={formData[`rec_${recIndex}_Retro_${p}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${p}_F`, e.target.value)} disabled={isRetroLocked} /></td>
                            <td colSpan="2" className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Result_${p}_F`} className="text-center" value={formData[`rec_${recIndex}_Result_${p}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Result_${p}_F`, e.target.value)} disabled={isRetroLocked} /></td>
                        </>
                    ) : (
                        <>
                            <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro_${p}_F`} className="text-center" value={formData[`rec_${recIndex}_Retro_${p}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${p}_F`, e.target.value)} disabled={isRetroLocked} /></td>
                            <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro_${p}_R`} className="text-center" value={formData[`rec_${recIndex}_Retro_${p}_R`] || ""} onChange={(e) => handleInputChange(recIndex, `Retro_${p}_R`, e.target.value)} disabled={isRetroLocked} /></td>
                            <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Result_${p}_F`} className="text-center" value={formData[`rec_${recIndex}_Result_${p}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Result_${p}_F`, e.target.value)} disabled={isRetroLocked} /></td>
                            <td className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Result_${p}_R`} className="text-center" value={formData[`rec_${recIndex}_Result_${p}_R`] || ""} onChange={(e) => handleInputChange(recIndex, `Result_${p}_R`, e.target.value)} disabled={isRetroLocked} /></td>
                        </>
                    )}

                    {p === 'I/H' ? null : (
                        <td className="border border-black p-0.5 text-center align-middle">
                            <select data-fields={`rec_${recIndex}_Retro_Status_${p}`}
                                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                                value={formData[`rec_${recIndex}_Retro_Status_${p}`] || "OK"}
                                onChange={(e) => handleInputChange(recIndex, `Retro_Status_${p}`, e.target.value)}
                                disabled={isRetroLocked}
                            >
                                <option value="OK">OK</option>
                                <option value="Rework">Rework</option>
                                <option value="Scrap">Scrap</option>
                            </select>
                        </td>
                    )}

                    <td className="border border-black p-0.5 text-center font-bold bg-gray-50">
                        <div className="flex flex-col items-center leading-tight">
                            <span>{p}</span>
                            {p === 'I/H' && <span className="text-[16px] text-gray-500 font-normal">W/W</span>}
                        </div>
                    </td>
                    {p === 'Visual' ? (
                        <td colSpan="2" className="border border-black py-0.5 px-0">
                            <select data-fields={`rec_${recIndex}_Setup_${p}_OK`}
                                className="w-full text-center bg-transparent h-7 text-[16px]"
                                value={formData[`rec_${recIndex}_Setup_${p}_OK`] || ""}
                                onChange={(e) => handleInputChange(recIndex, `Setup_${p}_OK`, e.target.value)}
                                disabled={isLocked}
                            >
                                <option value="">-</option>
                                <option value="OK">OK</option>
                                <option value="N/A">N/A</option>
                            </select>
                        </td>
                    ) : (
                        <>
                            <td className="border border-black py-0.5 px-0">
                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Setup_${p}_F`} className="text-center" value={formData[`rec_${recIndex}_Setup_${p}_F`] || ""} onChange={(e) => handleInputChange(recIndex, `Setup_${p}_F`, e.target.value)} disabled={isLocked} />
                            </td>
                            <td className="border border-black py-0.5 px-0">
                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Setup_${p}_R`} className="text-center" value={formData[`rec_${recIndex}_Setup_${p}_R`] || ""} onChange={(e) => handleInputChange(recIndex, `Setup_${p}_R`, e.target.value)} disabled={isLocked} />
                            </td>
                        </>
                    )}

                    {/* Dimension Check mappings inside the sub-params rows */}
                    {p === 'Strength' && (
                        <>
                            <td rowSpan="2" className="border border-black p-0.5 align-top">
                                <DimCheckGate stage={stage(0)}>
                                <div className="flex flex-col text-[16px] p-0.5 h-full">
                                    <div className="font-semibold mb-1">Length:</div>
                                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5"><span className="mr-0.5">Std.-</span><input data-fields={`rec_${recIndex}_Cont_Len_Std1`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_Len_Std1`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Len_Std1', e.target.value)} disabled={isCheckLocked(0)} /></label>
                                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full"><span className="mr-0.5">Obs.-</span><input data-fields={`rec_${recIndex}_Cont_Len_Obs1`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_Len_Obs1`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Len_Obs1', e.target.value)} disabled={isCheckLocked(0)} /></label>
                                </div>
                                </DimCheckGate>
                            </td>
                            <td rowSpan="2" className="border border-black p-0.5 align-top">
                                <DimCheckGate stage={stage(1)}>
                                <div className="flex flex-col text-[16px] p-0.5 h-full">
                                    <div className="font-semibold mb-1">Length:</div>
                                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5"><span className="mr-0.5">Std.-</span><input data-fields={`rec_${recIndex}_Cont_Len_Std2`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_Len_Std2`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Len_Std2', e.target.value)} disabled={isCheckLocked(1)} /></label>
                                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full"><span className="mr-0.5">Obs.-</span><input data-fields={`rec_${recIndex}_Cont_Len_Obs2`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_Len_Obs2`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Len_Obs2', e.target.value)} disabled={isCheckLocked(1)} /></label>
                                </div>
                                </DimCheckGate>
                            </td>
                            <td rowSpan="2" className="border border-black p-0.5 align-top">
                                <DimCheckGate stage={stage(2)}>
                                <div className="flex flex-col text-[16px] p-0.5 h-full">
                                    <div className="font-semibold mb-1">Length:</div>
                                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5"><span className="mr-0.5">Std.-</span><input data-fields={`rec_${recIndex}_Cont_Len_Std3`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_Len_Std3`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Len_Std3', e.target.value)} disabled={isCheckLocked(2)} /></label>
                                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full"><span className="mr-0.5">Obs.-</span><input data-fields={`rec_${recIndex}_Cont_Len_Obs3`} className="flex-1 bg-transparent outline-none min-w-0" value={formData[`rec_${recIndex}_Cont_Len_Obs3`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Len_Obs3', e.target.value)} disabled={isCheckLocked(2)} /></label>
                                </div>
                                </DimCheckGate>
                            </td>
                        </>
                    )}
                    {p === 'Visual' && (
                        <td colSpan="3" className="border border-black p-0.5 align-top">
                            <div className="flex items-center text-[16px] p-0.5 w-full">
                                <span className="whitespace-nowrap mr-1">Detail if NG:</span>
                                <input data-fields={`rec_${recIndex}_Cont_NGDetail`} className="w-full min-w-0 bg-transparent outline-none text-black" value={formData[`rec_${recIndex}_Cont_NGDetail`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont_NGDetail', e.target.value)} disabled={isContainmentLocked} />
                            </div>
                        </td>
                    )}
                </tr>
            ))}
        </>
    );
};

const APPROVAL_TABS = ['pending', 'approved', 'rejected'];

const Daily5MRecording = () => {
    const [savedRevisionInfo, setSavedRevisionInfo] = useState(null);
    const [selectedDepartment, setSelectedDepartment] = useState(() => '');
    const [selectedSection, setSelectedSection] = useState(() => '');
    // Live preview for a not-yet-created record reflects whichever department/
    // section is currently selected on the page.
    const liveRevisionInfo = useRevisionInfo("daily-5m", { docNo: "FRM-WH-QA-241", revNo: "02", revDate: "27.01.2023" }, { departmentId: selectedDepartment, sectionId: selectedSection });
    // A saved record keeps whatever docNo/revNo/revDate was frozen into its session's
    // first row; only a brand-new (never-saved) record shows the live value.
    const revisionInfo = savedRevisionInfo?.docNo ? savedRevisionInfo : liveRevisionInfo;
    const [selectedDate, setSelectedDate] = useState(new Date().toLocaleDateString('en-CA'));
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const urlRecordId = searchParams.get('recordId');
    const viewMode = searchParams.get('mode') === 'view';
    const [logAction] = useLogActionMutation();
    const { data: departmentsData, isLoading: isLoadingDepts } = useGetAllDepartmentsQuery();
    const { data: sectionsData, isLoading: isLoadingSections } = useGetSectionsByDepartmentQuery(selectedDepartment, { skip: !selectedDepartment });
    const { data: linesData, isLoading: isLoadingLines } = useGetLinesBySectionQuery(selectedSection, { skip: !selectedSection });
    const sections = sectionsData?.data || [];
    const lines = linesData?.data || [];

    // Config State
    const [loadingConfig, setLoadingConfig] = useState(false);
    const [tableConfig, setTableConfig] = useState(null);
    const [rowCount, setRowCount] = useState(1);
    // One entry per row, kept in step with rowCount. `key` is a stable React key, so a row's own
    // component state moves with it when a row above is deleted. `origin` is the row's index in the
    // saved version this sheet was loaded from (null for rows added since); deletedOrigins collects
    // those indices for deleted rows until the next save sends them to the server.
    const rowKeySeq = React.useRef(0);
    const newRowMeta = (origin = null) => ({ key: `row-${rowKeySeq.current++}`, origin });
    const [rowMeta, setRowMeta] = useState(() => [newRowMeta()]);
    const [deletedOrigins, setDeletedOrigins] = useState([]);
    // True while a save request is in flight; rows can't be deleted then, since the save's
    // response resets the row bookkeeping above.
    const [isSavingRecord, setIsSavingRecord] = useState(false);
    const resetRows = (count, fromSaved) => {
        setRowCount(count);
        setRowMeta(Array.from({ length: count }, (_, i) => newRowMeta(fromSaved ? i : null)));
        setDeletedOrigins([]);
    };
    useEffect(() => {
        setRowMeta(prev => {
            if (prev.length === rowCount) return prev;
            if (prev.length > rowCount) return prev.slice(0, rowCount);
            return [...prev, ...Array.from({ length: rowCount - prev.length }, () => newRowMeta())];
        });
    }, [rowCount]);
    const [configError, setConfigError] = useState(null);
    const { data: activeConfigData } = useGetActiveConfigQuery();
    const skillLevels = activeConfigData?.data?.levels || [];
    const [submittedBy, setSubmittedBy] = useState(null);
    const [submittedById, setSubmittedById] = useState(null);

    // New workflow state
    const [showFormList, setShowFormList] = useState(true);
    const [todayRecords, setTodayRecords] = useState([]);
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
    const [addDialogType, setAddDialogType] = useState('standard');
    const [addDialogDate, setAddDialogDate] = useState(new Date().toLocaleDateString('en-CA'));
    const [currentRecordId, setCurrentRecordId] = useState(null);
    // Set by handleSaveRecord just before it writes ?recordId= to the URL, so the record-loading
    // effect doesn't re-fetch (and reset the form) for a record already on screen.
    const justSavedRecordIdRef = React.useRef(null);
    const [sessionId, setSessionId] = useState(null);
    const [recordStatus, setRecordStatus] = useState('PENDING');
    // Source department/section of a sheet opened through approval routing by a user outside
    // that department (see get5MRecordById) - it is missing from their own dept/section lists.
    const [routedSource, setRoutedSource] = useState(null);
    // Sheet of a department outside the user's assignment, opened read-only from the dashboard
    const [viewOnlyAccess, setViewOnlyAccess] = useState(false);
    const isReadOnly = viewMode || viewOnlyAccess;

    const [isSendingEmail, setIsSendingEmail] = useState(false);
    // "Are you sure?" popup of the Save / Mail buttons: null, { kind: 'save' } or { kind: 'mail' }
    const [confirmAction, setConfirmAction] = useState(null);
    // Cells the last Save/Mail check flagged (empty, or a wrong value), as { key: rec_N_Field, value }:
    // highlighted in red until the cell is changed from the flagged value
    const [flaggedCells, setFlaggedCells] = useState([]);

    // Auth state for permissions
    const authUser = useSelector(state => state.auth.user);
    const isAdmin = authUser?.isAdmin;
    // Same rule the server enforces (canActOnRow): a custom role's "admin" layout alone doesn't grant it
    const hasApprovalPermission = hasDaily5MApprovePermission(authUser);
    const canView5M = isAdmin || authUser?.customRole?.permissions?.includes('daily5m:read');
    const canEdit5M = isAdmin || authUser?.customRole?.permissions?.includes('daily5m:update');
    const canEditSubmitted5M = isAdmin || authUser?.customRole?.permissions?.includes('daily5m:edit_submitted');
    const isSessionLocked = recordStatus && String(recordStatus).toUpperCase() !== 'PENDING';
    const hasEditPermission = isAdmin || canEdit5M || canEditSubmitted5M;
    const canSelectPastDate = isAdmin || authUser?.customRole?.permissions?.includes('daily5m:select_past_date');
    const canEditApprovedDate = isAdmin || authUser?.customRole?.permissions?.includes('daily5m:edit_approved_date');
    // Matches who the layout editor and its save-with-revision endpoint accept.
    const canEditLayout5M = isAdmin || authUser?.role === 'ADMIN' || authUser?.role === 'SUPERADMIN'
        || authUser?.customRole?.permissions?.includes('daily5m:edit_layout')
        || authUser?.customRole?.permissions?.includes('revision:update');
    // Shadows the module-level todayStr so it is re-evaluated on every render: a page left
    // open past midnight must offer the date the server accepts.
    const todayStr = new Date().toLocaleDateString('en-CA');
    const dateMin = canSelectPastDate ? undefined : todayStr;

    // Segregation of Duties: User who filled/submitted the form CANNOT approve/reject it.
    // Even Admins are restricted from approving their own entries for audit integrity.
    const isSubmitter = authUser && submittedById && String(authUser.id || authUser._id) === String(submittedById);

    // Cross-department approval routing: if the source section (or its parent department, as a
    // fallback) has a configured approver dept/section/line, only users matching that routing (or
    // admins, as an emergency override for routing only — self-approval above still always
    // applies) may approve/reject its rows. Delegates to the same canActOnRow the server enforces
    // at save time (shared/daily5mRouting.js) so this button-visibility check can never drift from
    // what the server actually allows.
    const routedDepartment = routedSource?.department && String(routedSource.department.id) === String(selectedDepartment)
        ? routedSource.department
        : null;
    const routedSection = routedSource?.section && String(routedSource.section.id) === String(selectedSection)
        ? routedSource.section
        : null;
    const currentDepartmentObj = departmentsData?.data?.departments?.find(
        d => String(d._id || d.id) === String(selectedDepartment)
    ) || routedDepartment;
    const currentSectionObj = sections.find(
        s => String(s._id || s.id) === String(selectedSection)
    ) || routedSection;
    const matchesApprovalRouting = authUser
        ? canActOnRowShared(authUser, null, currentDepartmentObj, currentSectionObj).allowed
        : false;

    const canApprove = hasApprovalPermission && !isSubmitter && matchesApprovalRouting;
    // Changing an already approved/rejected row also needs daily5m:change_row_status (the server
    // re-checks it, plus routing and self-approval, at save time).
    const canChangeRowDecision = isAdmin || authUser?.role === 'ADMIN' || authUser?.role === 'SUPERADMIN'
        || authUser?.customRole?.permissions?.includes('daily5m:change_row_status');
    // Deleting rows needs admin or daily5m:delete_row; approved/rejected rows only admins can delete
    // (the server enforces both when the sheet is saved).
    const isFullAdmin = isAdmin || authUser?.role === 'ADMIN' || authUser?.role === 'SUPERADMIN';
    const canDeleteRows = isFullAdmin || authUser?.customRole?.permissions?.includes('daily5m:delete_row');

    // Pending / Approved / Rejected approval tabs (?tab=). 'records' is the recording view. The tab
    // stays in the URL while a sheet is open, so going back returns to it. Approvers get the sheets
    // they can act on; users who can read every department, or who are assigned to a department,
    // get a view-only list to follow the status of their sheets (the server scopes both).
    const authPermissions = authUser?.customRole?.permissions || [];
    const canViewApprovalTabs = isDaily5MQueueAdmin(authUser) || hasApprovalPermission
        || authPermissions.includes('daily5m:read') || authPermissions.includes('daily5m:dashboard_manage')
        || extractUserIdSet(authUser?.departmentId, authUser?.departments).size > 0;
    const requestedTab = searchParams.get('tab');
    const activeTab = canViewApprovalTabs && APPROVAL_TABS.includes(requestedTab) ? requestedTab : 'records';
    const listPath = activeTab === 'records' ? location.pathname : `${location.pathname}?tab=${activeTab}`;
    const [approvalCounts, setApprovalCounts] = useState(null);
    const [approvalRefreshKey, setApprovalRefreshKey] = useState(0);
    const selectTab = (tab) => {
        if (tab === activeTab) return;
        navigate(tab === 'records' ? location.pathname : `${location.pathname}?tab=${tab}`);
    };
    const openApprovalRecord = (record) => {
        navigate(`${location.pathname}?recordId=${record.id}&tab=${activeTab}`);
    };
    // Tab badges: refreshed on load and whenever the list comes back into view
    const refreshApprovalCounts = () => {
        if (!canViewApprovalTabs) return;
        axiosInstance.get('/api/daily-5m/approvals/queue?tab=pending&limit=1')
            .then(response => { if (response.data?.counts) setApprovalCounts(response.data.counts); })
            .catch(() => { });
    };

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [isManagePeopleOpen, setIsManagePeopleOpen] = useState(false);
    const [isAdminRemarkDialogOpen, setIsAdminRemarkDialogOpen] = useState(false);
    const [adminRemarkText, setAdminRemarkText] = useState('');
    const [pendingSaveParams, setPendingSaveParams] = useState(null);
    const [rejectTargetRow, setRejectTargetRow] = useState(null); // recIndex awaiting a rejection reason
    const [emailForPDF, setEmailForPDF] = useState("");
    const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
    const tableRef = React.useRef(null);

    // Sheet zoom (CSS `zoom` on a wrapper around the sheet, so scroll sizes stay correct).
    // Persisted per browser.
    const [sheetZoom, setSheetZoom] = useState(readStoredZoom);
    const handleZoomChange = (value) => {
        const next = clampZoom(value);
        setSheetZoom(next);
        try { localStorage.setItem(ZOOM_STORAGE_KEY, String(next)); } catch { /* storage unavailable */ }
    };
    const sheetZoomRef = React.useRef(null);
    // PDF / image export measures and clones tableRef, so run it at 100% regardless of the
    // on-screen zoom. Returns a function that restores the on-screen zoom afterwards.
    const resetSheetZoomForCapture = () => {
        const el = sheetZoomRef.current;
        if (!el) return () => { };
        const previous = el.style.zoom;
        el.style.zoom = "1";
        return () => { el.style.zoom = previous; };
    };

    const assignableDepartments = React.useMemo(() => {
        const allDepts = departmentsData?.data?.departments || [];
        const rawAssigned = Array.isArray(authUser?.departments) ? [...authUser.departments] : [];
        if (authUser?.departmentId) rawAssigned.push(authUser.departmentId);

        const assignedIds = rawAssigned.map(id => String(id?.id ?? id?._id ?? id)).filter(id => id && id !== "null" && id !== "undefined");

        if (!authUser || isAdmin || assignedIds.length === 0) return allDepts;

        return allDepts.filter(dept =>
            assignedIds.includes(String(dept.id || dept._id))
        );
    }, [departmentsData, authUser, isAdmin]);

    const assignableSections = React.useMemo(() => {
        const allSections = sections || [];
        const rawAssigned = Array.isArray(authUser?.sections) ? [...authUser.sections] : [];
        if (authUser?.sectionId) rawAssigned.push(authUser.sectionId);

        const assignedIds = rawAssigned.map(id => String(id?.id ?? id?._id ?? id)).filter(id => id && id !== "null" && id !== "undefined");

        if (!authUser || isAdmin || assignedIds.length === 0) return allSections;

        return allSections.filter(sec =>
            assignedIds.includes(String(sec.id || sec._id))
        );
    }, [sections, authUser, isAdmin]);

    const isRestricted = !isAdmin && authUser && (
        (authUser.departments && authUser.departments.length > 0) ||
        authUser.departmentId ||
        (authUser.sections && authUser.sections.length > 0) ||
        authUser.sectionId
    );

    const selectedDeptName = assignableDepartments.find(d => String(d._id || d.id) === String(selectedDepartment))?.name || routedDepartment?.name || (isLoadingDepts ? "Loading..." : "Department");
    const section = sections.find(s => String(s._id || s.id) === String(selectedSection)) || routedSection;
    const selectedSectionName = section ? `${section.name}${section.category ? ` (${section.category})` : ''}` : (isLoadingSections ? "Loading..." : "Section");

    // Auto-select department and section if only one is available for restricted users
    useEffect(() => {
        if (isRestricted) {
            if (assignableDepartments.length === 1 && !selectedDepartment) {
                const targetId = String(assignableDepartments[0]._id || assignableDepartments[0].id);
                setSelectedDepartment(targetId);
            }
            if (selectedDepartment && assignableSections.length === 1 && !selectedSection) {
                const targetId = String(assignableSections[0]._id || assignableSections[0].id);
                setSelectedSection(targetId);
            }
        }
    }, [isRestricted, assignableDepartments, assignableSections, selectedDepartment, selectedSection]);

    // Approval queue and tab badges reload whenever the list is in view again (a sheet that was
    // just approved moves from Pending to Approved).
    useEffect(() => {
        if (!showFormList || !canViewApprovalTabs) return;
        refreshApprovalCounts();
        setApprovalRefreshKey(key => key + 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showFormList, canViewApprovalTabs]);

    // Back on the list after a routed (cross-department) sheet: the source department isn't one
    // this user can list records for, so return the filters to their own scope.
    useEffect(() => {
        if (showFormList && routedSource) {
            setRoutedSource(null);
            setViewOnlyAccess(false);
            setSelectedDepartment('');
            setSelectedSection('');
        }
    }, [showFormList, routedSource]);

    useEffect(() => {
        if (selectedDepartment) {
            fetchConfig(selectedDepartment);

            // Only reset section if:
            // 1. We're not loading from a URL/deep link
            // 2. AND the user IS NOT restricted to a single section (to avoid fighting the auto-selection)
            const isSectionPreDetermined = isRestricted && assignableSections.length === 1;

            if (!urlRecordId && !location.state?.recordId && !location.state?.playUser && !isSectionPreDetermined) {
                setSelectedSection('');
            }
        } else {
            setTableConfig(null);
            setConfigError(null);
        }
        // Layout config is department-wide, so a record change (e.g. ?recordId= written after a save)
        // must not re-fetch it — that toggled loadingConfig and remounted the full-screen sheet.
        // The record ids are only read above to decide the section reset.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedDepartment, isRestricted, assignableSections.length]);

    useEffect(() => {
        // Record was just saved from the open sheet — it's already loaded, nothing to fetch.
        if (urlRecordId && justSavedRecordIdRef.current === String(urlRecordId)) {
            justSavedRecordIdRef.current = null;
            return;
        }
        justSavedRecordIdRef.current = null;
        // Priority 1: Check for recordId in URL search params
        if (urlRecordId) {
            fetchRecordById(urlRecordId).then((loaded) => {
                if (loaded) setShowFormList(false);
            });
        }
        // Priority 2: If we have a recordId in location state (navigated from dashboard)
        else if (location.state?.recordId) {
            fetchRecordById(location.state.recordId);
            setShowFormList(false);
        } else if (selectedDepartment && selectedSection && selectedDate) {
            // Priority 3: Fetch all records for today to show in the list
            fetchTodayRecords(selectedDepartment, selectedSection, selectedDate);
            setShowFormList(true);
            logAction({ action: "VIEW_DAILY_5M_PAGE", details: { departmentId: selectedDepartment, sectionId: selectedSection, date: selectedDate } }).catch(() => { });
        }
    }, [selectedDepartment, selectedSection, selectedDate, location.state?.recordId, urlRecordId]);

    const fetchConfig = async (deptId) => {
        try {
            setLoadingConfig(true);
            setConfigError(null);
            const response = await axiosInstance.get(`/api/daily-5m/${deptId}`);

            if (response.data.success) {
                const config = response.data.data.config;
                setTableConfig(config);
            } else {
                setConfigError("Failed to load configuration.");
            }
        } catch (error) {
            console.error("Error fetching 5M config:", error);
            setConfigError("Failed to load configuration. Please try again.");
        } finally {
            setLoadingConfig(false);
        }
    };

    // Layout is edited in the dedicated Daily 5M Layout & Revision editor (layout + Revision
    // Table record saved together). Layouts are department-wide, so only the department is passed.
    // The editor is mounted in each area (/cms, /portal) so non-admin layout editors can reach it;
    // /admin is admin-only, so the Revision Table copy is the admin entry point.
    const openLayoutEditor = () => {
        const params = new URLSearchParams();
        if (selectedDepartment) params.set('departmentId', String(selectedDepartment));
        else params.set('global', '1');
        const editorPath = location.pathname.startsWith('/portal') ? '/portal/daily-5m-recording/layout'
            : location.pathname.startsWith('/cms') ? '/cms/daily-5m-recording/layout'
                : '/admin/revision-table/daily-5m/layout';
        navigate(`${editorPath}?${params.toString()}`, {
            state: { from: `${location.pathname}${location.search}` },
        });
    };

    const generatePDFBlob = async () => {
        if (!tableRef.current) return null;
        setIsGeneratingPDF(true); // Ensure state is set immediately
        const restoreSheetZoom = resetSheetZoomForCapture();
        try {
            const margin = 40;
            const logoHeight = 50;
            const logoWidth = 150;

            // 1. Get actual dimensions of the content
            const tableWidth = tableRef.current.scrollWidth;
            const tableHeight = tableRef.current.scrollHeight;

            // 2. Preload Logo for robustness
            const logoUrl = brandLogoUrl;
            const logoImg = await new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = () => resolve(null);
                img.src = logoUrl;
            });

            // 3. Capture the table as image
            const tableDataUrl = await toPng(tableRef.current, {
                width: tableWidth,
                height: tableHeight,
                style: {
                    transform: 'none',
                    margin: '0',
                },
                backgroundColor: '#ffffff',
                pixelRatio: 1.5, // Slightly lower for faster generation of large tables
            });

            // 4. Calculate PDF page size: table + margins + logo (if it exists)
            const pdfWidth = tableWidth + (margin * 2);
            const pdfHeight = tableHeight + (logoImg ? logoHeight + margin : 0) + (margin * 2);

            const pdf = new jsPDF({
                orientation: pdfWidth > pdfHeight ? 'landscape' : 'portrait',
                unit: 'px',
                format: [pdfWidth, pdfHeight]
            });

            // 5. Add Logo if loaded
            let currentY = margin;
            if (logoImg) {
                pdf.addImage(logoImg, 'PNG', (pdfWidth - logoWidth) / 2, currentY, logoWidth, logoHeight);
                currentY += logoHeight + margin;
            }

            // 6. Add Main Table Data
            pdf.addImage(tableDataUrl, 'PNG', margin, currentY, tableWidth, tableHeight);

            return pdf;
        } catch (error) {
            console.error("PDF Generation error:", error);
            toast.error("Failed to generate PDF. Layout issues detected.");
            return null;
        } finally {
            restoreSheetZoom();
            setIsGeneratingPDF(false);
        }
    };

    const handleDownloadPDF = async () => {
        const pdf = await generatePDFBlob();
        if (pdf) {
            pdf.save(`Daily_5M_${selectedDeptName.replace(/\s+/g, '_')}_${selectedDate}.pdf`);
            setIsPrintDialogOpen(false);
            toast.success("PDF downloaded successfully");
            logAction({ action: "DOWNLOAD_DAILY_5M_PDF", details: { departmentName: selectedDeptName, date: selectedDate } }).catch(() => { });
        }
    };

    const handleDownloadHighResImage = async () => {
        if (!tableRef.current) return;
        const loadingToast = toast.info("Generating high-resolution image for PPT...", { duration: 0 });
        setIsGeneratingPDF(true);
        const restoreSheetZoom = resetSheetZoomForCapture();

        try {
            // 1. Get actual dimensions
            const tableWidth = tableRef.current.scrollWidth;
            const tableHeight = tableRef.current.scrollHeight;

            // 2. Capture as PNG with high pixelRatio (4x for extreme clarity in PPT)
            const dataUrl = await toPng(tableRef.current, {
                width: tableWidth,
                height: tableHeight,
                style: {
                    transform: 'none',
                    margin: '0',
                },
                backgroundColor: '#ffffff',
                pixelRatio: 4,
                quality: 1,
            });

            // 3. Trigger Download
            const link = document.createElement('a');
            link.download = `Daily_5M_${selectedDeptName.replace(/\s+/g, '_')}_${selectedDate}.png`;
            link.href = dataUrl;
            link.click();

            toast.success("High-res image downloaded! You can now insert this into PPT.");
            setIsPrintDialogOpen(false);
            logAction({ action: "DOWNLOAD_DAILY_5M_IMAGE", details: { departmentName: selectedDeptName, date: selectedDate } }).catch(() => { });
        } catch (error) {
            console.error("Image export error:", error);
            toast.error("Failed to generate high-res image.");
        } finally {
            restoreSheetZoom();
            toast.dismiss(loadingToast);
            setIsGeneratingPDF(false);
        }
    };

    const handleEmailPDF = async () => {
        if (!emailForPDF || !emailForPDF.includes('@')) {
            toast.error("Please enter a valid email address");
            return;
        }

        const loadingToast = toast.info("Preparing PDF and sending email...", { duration: 0 });
        try {
            const pdf = await generatePDFBlob();
            if (pdf) {
                const pdfBase64 = pdf.output('datauristring');
                setIsGeneratingPDF(true);
                await axiosInstance.post('/api/daily-5m/pdf/send', {
                    email: emailForPDF,
                    pdfBase64,
                    departmentName: selectedDeptName,
                    date: selectedDate
                });
                toast.success("Email sent successfully!");
                toast.dismiss(loadingToast);
                setIsPrintDialogOpen(false);
                setEmailForPDF("");
            }
        } catch (error) {
            console.error("Email error:", error);
            toast.error("Failed to send email");
            toast.dismiss(loadingToast);
        } finally {
            setIsGeneratingPDF(false);
        }
    };

    const _oldGetClassName = (header) => {


        let classes = "border border-black py-0.5 px-0 text-center ";
        if (header.className) classes += header.className;
        if (header.width) classes += ` ${header.width}`;
        return classes;
    };

    // Data Entry State
    const [formData, setFormData] = useState({});
    const [initialFormData, setInitialFormData] = useState({}); // Tracking which rows were already filled on load
    const [formType, setFormType] = useState('standard'); // 'standard' or 'crimping'

    // Play Mode state for automated workflows
    const [isPlayMode, setIsPlayMode] = useState(false);
    const [playUserData, setPlayUserData] = useState(null);
    const [isAutoCreating, setIsAutoCreating] = useState(false);

    // Load data if viewing/editing an existing record from dashboard
    useEffect(() => {
        if (location.state?.recordData) {
            const data = location.state.recordData;
            // Set department and date from the record to align UI
            if (data.departmentId) setSelectedDepartment(data.departmentId);
            if (data.date) {
                // Ensure format is YYYY-MM-DD
                const formattedDate = new Date(data.date).toLocaleDateString('en-CA');
                setSelectedDate(formattedDate);
            }

            if (data.recordData) {
                setFormData(data.recordData);
                setInitialFormData(data.recordData);
                updateRowCountFromData(data.recordData);
            }
            if (data.formType) {
                setFormType(data.formType);
            }
        }
    }, [location.state]);

    const fetchTodayRecords = async (deptId, sectionId, queryDate) => {
        // A routed approver can open the source department's sheet but not list its records.
        if (routedSource) return;
        try {
            // Use the same get5MRecords endpoint but with groupBySession=true
            const response = await axiosInstance.get(`/api/daily-5m/records/${deptId}?sectionId=${sectionId}&startDate=${queryDate}&endDate=${queryDate}&groupBySession=true`);
            if (response.data.success) {
                setTodayRecords(response.data.data);
            }
        } catch (error) {
            console.error("Error fetching today's records:", error);
        }
    };

    const handleAddForm = (typeOverride = null) => {
        // Guard against React click events being passed as the first argument
        const normalizedType = typeof typeOverride === 'string' ? typeOverride : null;
        const activeType = normalizedType || addDialogType;
        if (!activeType) {
            toast.error("Please select a form type");
            return;
        }

        // Only users allowed to backdate can pick the session date; everyone else gets today
        const sessionDate = (canSelectPastDate && addDialogDate) ? addDialogDate : todayStr;

        // Initialize the session locally only. Nothing is written to the database
        // here — a record is only persisted once the user actually saves data
        // (see handleSaveRecord), so simply opening and abandoning a sheet no
        // longer leaves behind a blank stub record.
        // Data Pre-filling for Play Mode
        let initialRecordData = {};
            if (isPlayMode && playUserData) {
                const user = playUserData;
                const recIndex = 0;

                // Use passed date if available, otherwise default to the session date
                const targetDate = user.date || sessionDate;
                initialRecordData[`rec_${recIndex}_Date`] = targetDate;

                if (user.shift || user.logShift) {
                    initialRecordData[`rec_${recIndex}_Shift`] = user.shift || user.logShift;
                }

                // Set Skill Level (Automated Fetch)
                const level = user.currentLevel || "L1";
                if (activeType === 'crimping') {
                    initialRecordData[`rec_${recIndex}_CSL`] = level;
                } else {
                    initialRecordData[`rec_${recIndex}_CurSkill`] = level;
                }

                // Robust line matching (case-insensitive, trimmed) to get metadata like Line Leader
                const userLName = (user.lineName || user.subSectionName || "").trim().toLowerCase();
                const matchedLine = lines.find(l =>
                    (l.name && l.name.trim().toLowerCase() === userLName) ||
                    (l.id === user.lineId) || (l._id === user.lineId)
                );

                if (activeType === 'crimping') {
                    // For Crimping: 
                    // Column 3 (StationMC) expects "SubSectionName (LineName)"
                    const lineDisp = (user.subSectionName && user.lineName)
                        ? `${user.subSectionName} (${user.lineName})`
                        : (user.subSectionName || user.lineName || "");

                    initialRecordData[`rec_${recIndex}_StationMC`] = lineDisp;

                    // Column 7 (Process) expects "MachineName" (which corresponds to stationName in user profile)
                    initialRecordData[`rec_${recIndex}_Process`] = user.stationName || "";
                    initialRecordData[`rec_${recIndex}_OperatorName`] = user.fullName || "";
                    initialRecordData[`rec_${recIndex}_OperatorId`] = user.empId || "";
                } else {
                    // For Standard/SRC:
                    // Set Line Leader (Automated Fetch from Line Name)
                    if (matchedLine) {
                        initialRecordData[`rec_${recIndex}_Line`] = matchedLine.name;
                        const leader = cleanLeaderName(matchedLine.lineLeader || "");
                        initialRecordData[`rec_${recIndex}_FP_Leader`] = leader;
                        initialRecordData[`rec_${recIndex}_FP_1`] = leader;
                    } else {
                        // Fallback to raw names from user profile
                        initialRecordData[`rec_${recIndex}_Line`] = user.lineName || user.subSectionName || "";
                    }

                    initialRecordData[`rec_${recIndex}_Process`] = user.stationName || "";
                    initialRecordData[`rec_${recIndex}_OpName`] = user.fullName || "";
                    initialRecordData[`rec_${recIndex}_OpCode`] = user.empId || "";
                }
            }

            // PRODUCTION-LEVEL AUTOFILL: Set the Process Owner for the first row (index 0) 
            // as soon as the session is created. This ensures the initiator is marked as the owner by default.
            const ownerField = activeType === 'crimping' ? 'Process_Owner' : 'Owner_Sign';
            if (authUser?.fullName) {
                initialRecordData[`rec_0_${ownerField}`] = authUser.fullName;
            }

            setFormData(initialRecordData);
            setInitialFormData({});
            setFormType(activeType);
            setSelectedDate(sessionDate);
            setSubmittedBy(null);
            setSubmittedById(null);
            setCurrentRecordId(null);
            setSessionId(null);
            setRecordStatus('PENDING');
            setSavedRevisionInfo(null);

            // A new sheet starts with one row; more are added with "Add New Row"
            resetRows(1, false);

            // Clear any stale recordId from the URL so the fetch-by-id effect
            // doesn't overwrite this fresh, not-yet-saved session.
            if (urlRecordId) {
                navigate(location.pathname, { replace: true });
            }

            setShowFormList(false);
            setIsAddDialogOpen(false);
            toast.success(`${activeType.toUpperCase()} form session started`);

            // Clear Play Mode after successful pre-fill
        setIsPlayMode(false);
        setPlayUserData(null);
        setIsAutoCreating(false);
    };

    // Handle "Play Mode" from All Users page
    useEffect(() => {
        if (location.state?.playUser) {
            const user = location.state.playUser;
            setIsPlayMode(true);
            setPlayUserData(user);

            // Auto-select department and section
            if (user.departmentId) setSelectedDepartment(String(user.departmentId));
            if (user.sectionId) setSelectedSection(String(user.sectionId));

            // Clear state so we don't re-trigger on refresh
            window.history.replaceState({}, document.title);
        }
    }, [location.state]);

    // Auto-open form if in Play Mode and single form type
    useEffect(() => {
        // Wait for sections to be loaded
        if (selectedSection && sections && sections.length > 0) {
            const section = sections.find(s => String(s._id || s.id) === String(selectedSection));
            if (!section) return;

            if (isPlayMode && showFormList && !isAutoCreating) {
                // In Play Mode, we want to be as automated as possible.
                const daily5mFormType = section?.daily5mFormType || "";
                const allowedTypes = daily5mFormType.split(",").map(t => t.trim()).filter(Boolean);
                const sName = (section?.name || "").toLowerCase();

                // Determine the auto-type based on config or keywords (matching visibility rules)
                let autoType = "";
                if (allowedTypes.length > 0) {
                    autoType = allowedTypes[0];
                } else if (sName.includes("crimping") || sName.includes("cutting")) {
                    autoType = "crimping";
                } else if (sName.includes("src")) {
                    autoType = "src";
                } else {
                    autoType = "standard";
                }

                if (autoType) {
                    setIsAutoCreating(true);
                    setAddDialogType(autoType);
                    // Direct call instead of timeout
                    handleAddForm(autoType);
                }
            } else if (!isPlayMode && showFormList) {
                // Standard non-play mode behavior: auto-select single type IF explicitly configured
                const daily5mFormType = section?.daily5mFormType || "";
                const types = daily5mFormType.split(",").map(t => t.trim()).filter(Boolean);
                if (types.length === 1) {
                    setAddDialogType(types[0]);
                }
            }
        }
    }, [isPlayMode, selectedSection, sections, showFormList, isAutoCreating]);

    // Auto-set the dialog form type when the dialog or section changes
    useEffect(() => {
        if (isAddDialogOpen && selectedSection) {
            const currentSection = sections.find(s => (s._id || s.id) === selectedSection);
            if (currentSection?.daily5mFormType) {
                const types = currentSection.daily5mFormType.split(",");
                if (types.length === 1) {
                    setAddDialogType(types[0]);
                } else {
                    // Reset if multiple options exist, so user must choose
                    setAddDialogType("");
                }
            }
        }
    }, [isAddDialogOpen, selectedSection, sections]);

    const fetchRecordById = async (id) => {
        try {
            const response = await axiosInstance.get(`/api/daily-5m/record/${id}`);
            if (response.data.success && response.data.data) {
                const record = response.data.data;
                const recordData = record.recordData || {};
                const deptId = record.departmentId;
                const sectId = record.sectionId;

                setRoutedSource(response.data.routedAccess || null);
                setViewOnlyAccess(!!response.data.viewOnly);
                setSelectedDepartment(deptId);
                setSelectedSection(sectId);
                setSelectedDate(record.date ? new Date(record.date).toLocaleDateString('en-CA') : new Date().toLocaleDateString('en-CA'));
                setFormData(recordData);
                setInitialFormData(recordData);
                setSubmittedBy(record.submittedByName || (record.submittedBy ? `Former user #${record.submittedBy}` : "—"));
                setSubmittedById(record.submittedBy);
                setCurrentRecordId(record.id);
                setSessionId(record.sessionId);
                setRecordStatus(record.status || 'PENDING');
                setSavedRevisionInfo({ docNo: record.docNo, revNo: record.revNo, revDate: record.revDate });
                if (record.formType) {
                    setFormType(record.formType);
                }
                setShowFormList(false);

                // Determine rowCount from existing data keys
                updateRowCountFromData(recordData);
                return true;
            }
            toast.error("Unable to load the requested 5M sheet.");
        } catch (error) {
            console.error("Error fetching record by ID:", error);
            toast.error(error.response?.data?.message || "Unable to load the requested 5M sheet.");
        }
        // Drop the unusable recordId (URL or navigation state) and fall back to the list view.
        navigate(listPath, { replace: true });
        setShowFormList(true);
        return false;
    };

    // A loaded sheet shows rows up to its last row with any value (at least one row).
    const updateRowCountFromData = (recordData) => {
        let maxIndex = 0;
        Object.entries(recordData || {}).forEach(([key, value]) => {
            const match = key.match(/^rec_(\d+)_/);
            if (!match || value === '' || value === null || value === undefined) return;
            maxIndex = Math.max(maxIndex, parseInt(match[1], 10));
        });
        resetRows(maxIndex + 1, true);
    };

    const handleAddRow = () => {
        if (rowCount >= DAILY_5M_MAX_ROWS) return;
        setRowCount(rowCount + 1);
        setRowMeta(prev => [...prev, newRowMeta()]);
    };

    // Dimension Check locks: read from the saved version (initialFormData) only, so typing a check
    // never locks it; a check locks once the server stamps it on Save (or Mail).
    // 1-2 locked checks lock those checks; 3 lock the whole row.
    const legacyDimLock = isLegacyDimLockStatus(recordStatus);
    const getDimLockedCount = (recIndex) => getRowDimCheckLockedCount(initialFormData, recIndex, formType, { legacyLock: legacyDimLock });
    const isRowDimLocked = (recIndex) => getDimLockedCount(recIndex) >= DIM_CHECK_COUNT;

    // What one row shows: per check whether it is locked for this user, blurred (not reached yet) or
    // marked as saved-locked; and whether the whole row is locked for this user. Admins may change a
    // saved-locked check or row (with a remark), never a check that is not reached yet. No blur or
    // badges in review mode or while exporting, so printed and exported sheets stay clean.
    const getDimView = (recIndex, isReview) => {
        const state = getRowDimensionCheckState(formData, recIndex, formType, {
            savedLockedCount: getDimLockedCount(recIndex),
            lockedData: initialFormData,
        });
        const showGate = !isReview && !isGeneratingPDF;
        return {
            ...state,
            lockedForUser: state.isFinalized && !isFullAdmin,
            stages: state.stages.map(s => ({
                ...s,
                lockedForUser: (s.savedLocked && !isFullAdmin) || !s.openByPrefix,
                blurred: s.blurred && showGate,
                showSavedBadge: s.savedLocked && !state.isFinalized && showGate,
            })),
        };
    };

    // A pending row can be deleted by admins and daily5m:delete_row holders; an approved or
    // rejected one, or one with a saved (locked) Dimension Check, only by admins. The last
    // remaining row can't be deleted.
    const canDeleteRowAt = (recIndex) => {
        if (!canDeleteRows || !hasEditPermission || rowCount <= 1 || isSavingRecord) return false;
        if (getDimLockedCount(recIndex) > 0 && !isFullAdmin) return false;
        const status = formData[rowKey(recIndex, 'RowStatus')];
        const decided = status === ROW_STATUS.APPROVED || isRejectedStatus(status);
        return !decided || isFullAdmin;
    };

    // Removes the row on screen and moves the rows below it up. A saved row is only removed for
    // good when the sheet is saved (the server re-checks permissions then).
    const handleDeleteRow = (recIndex) => {
        if (!canDeleteRowAt(recIndex)) return;
        const rowNo = recIndex + 1;
        const status = formData[rowKey(recIndex, 'RowStatus')];
        const decided = status === ROW_STATUS.APPROVED || isRejectedStatus(status);
        const prefix = `rec_${recIndex}_`;
        const hasData = Object.entries(formData).some(([key, value]) =>
            key.startsWith(prefix) && value !== '' && value !== null && value !== undefined);
        const message = decided
            ? `Row ${rowNo} is already ${isRejectedStatus(status) ? 'rejected' : 'approved'}. Delete it permanently?`
            : `Delete Row ${rowNo}? The rows below it move up.`;
        if ((hasData || decided) && !window.confirm(message)) return;

        const origin = rowMeta[recIndex]?.origin;
        setFormData(prev => removeRowsFromRecordData(prev, [recIndex]));
        setInitialFormData(prev => removeRowsFromRecordData(prev, [recIndex]));
        if (origin !== null && origin !== undefined) setDeletedOrigins(prev => [...prev, origin]);
        setRowMeta(prev => prev.filter((_, i) => i !== recIndex));
        setRowCount(prev => Math.max(1, prev - 1));
        setRejectTargetRow(null);
        toast.success(sessionId
            ? `Row ${rowNo} removed. Save the sheet to apply the change.`
            : `Row ${rowNo} removed.`);
    };

    const getOwnerField = (type) => type === 'crimping' ? 'Process_Owner' : 'Owner_Sign';

    const handleInputChange = (recIndex, field, value) => {
        setFormData(prev => {
            // Saved Dimension Checks, and the whole row once all three are saved, only change for admins
            const lockedCount = getDimLockedCount(recIndex);
            if (lockedCount >= DIM_CHECK_COUNT && !isFullAdmin) return prev;
            const checkIndex = getStageIndexForField(formType, field);
            if (checkIndex >= 0 && checkIndex < lockedCount && !isFullAdmin) return prev;
            // A Dimension Check stays closed until the checks before it are complete
            if (checkIndex > countCompletedDimChecks(prev, recIndex, formType)) return prev;

            const newFormData = {
                ...prev,
                [`rec_${recIndex}_${field}`]: value
            };

            // PRODUCTION-LEVEL AUTOFILL: Automatically fetch and set the logged-in user's name
            // as the Process Owner for the row if it's currently empty.
            // This triggers as soon as the user starts filling ANY field in that row.
            const ownerField = getOwnerField(formType);
            if (!newFormData[`rec_${recIndex}_${ownerField}`] && authUser?.fullName) {
                newFormData[`rec_${recIndex}_${ownerField}`] = authUser.fullName;
            }

            // Auto-populate 'N/A' in Support Person Name if OJT is 'No'
            if (field === 'OJT' && value === 'No') {
                newFormData[`rec_${recIndex}_Cont1_Shift`] = 'N/A';
            }

            return newFormData;
        });
    };

    // Options:
    //  - onAbort(reason): this save ended without persisting (validation, cancelled remark, request error);
    //  - onSuccess(saved): saved, after the sheet shows the saved version;
    //  - onRemarkNeeded(): the admin remark dialog opened (the save continues or aborts from there);
    //  - quiet: no toasts of its own (the caller reports the outcome through the callbacks).
    const handleSaveRecord = async (currentData = null, options = {}) => {
        const fail = (reason) => {
            if (!options.quiet) toast.error(reason, { duration: 7000 });
            options.onAbort?.(reason);
        };
        if (!selectedDepartment) {
            fail("Please select a department");
            return;
        }

        // Intercept: admin editing a submitted or approved session must provide a remark
        const isAdminUser = isAdmin || authUser?.role === 'ADMIN' || authUser?.role === 'SUPERADMIN';
        const lockedStatuses = ['APPROVED', 'SUBMITTED'];
        const isEvent = currentData && (currentData.nativeEvent || currentData.target);
        const dataToSave = (currentData && !isEvent) ? currentData : formData;
        // Changing the date of an approved row needs a remark from anyone (enforced by the server too)
        const approvedDateChanged = [...Array(rowCount)].some((_, i) => {
            const prevDate = initialFormData[`rec_${i}_Date`] || "";
            const wasApproved = initialFormData[`rec_${i}_RowStatus`] === 'APPROVED' || (!!prevDate && String(recordStatus).toUpperCase() === 'APPROVED');
            return wasApproved && (dataToSave[`rec_${i}_Date`] || "") !== prevDate;
        });
        // Dimension Checks must be filled in order (the server checks this too)
        const dimSequenceError = findDimCheckSequenceError(dataToSave, initialFormData, formType);
        if (dimSequenceError) {
            fail(dimSequenceError.message);
            return;
        }
        // Changing a row locked after its 3rd Dimension Check needs an admin remark
        const lockedRowChanged = findChangedLockedRows(dataToSave, initialFormData, formType, { legacyLock: legacyDimLock }).length > 0;
        if (((isAdminUser && lockedStatuses.includes(String(recordStatus).toUpperCase())) || approvedDateChanged || lockedRowChanged) && !options.adminRemarks) {
            setPendingSaveParams({ currentData, options });
            setAdminRemarkText('');
            setIsAdminRemarkDialogOpen(true);
            options.onRemarkNeeded?.();
            return;
        }

        // A completely blank sheet is never saved
        const hasActiveRows = [...Array(rowCount)].some((_, i) => !!(
            dataToSave[`rec_${i}_Line`] ||
            dataToSave[`rec_${i}_StationMC`] ||
            dataToSave[`rec_${i}_OpName`] ||
            dataToSave[`rec_${i}_OperatorName`]
        ));
        if (!hasActiveRows) {
            fail("The form is empty. Please fill at least one row before saving.");
            return;
        }

        try {
            const payload = {
                departmentId: selectedDepartment,
                sectionId: selectedSection,
                date: selectedDate,
                shift: dataToSave['rec_0_Shift'] || "",
                line: dataToSave['rec_0_Line'] || dataToSave['rec_0_StationMC'] || "",
                formType: formType,
                recordData: dataToSave,
                sessionId: sessionId,
                adminRemarks: options.adminRemarks || null,
                // The version this sheet was loaded from: the server refuses (409) to apply row
                // deletions to a newer version saved by someone else in the meantime.
                baseRecordId: sessionId ? currentRecordId : null,
                deletedRowIndices: sessionId ? deletedOrigins : [],
                // Every save locks the complete Dimension Checks of active rows
                finalizeDimChecks: true
            };

            setIsSavingRecord(true);
            const response = await axiosInstance.post('/api/daily-5m/record/create', payload).finally(() => setIsSavingRecord(false));
            // The server decides the session date (it follows row 0's date), so list under what was saved
            let listDate = selectedDate;
            if (response.data.success && response.data.data) {
                const saved = response.data.data;
                if (saved.date) {
                    listDate = new Date(saved.date).toLocaleDateString('en-CA');
                    setSelectedDate(listDate);
                }
                setCurrentRecordId(saved.id);
                setSessionId(saved.sessionId);
                // The rows on screen are now the saved version, including lock stamps the server added
                if (saved.recordData && typeof saved.recordData === 'object') {
                    setFormData(saved.recordData);
                    setInitialFormData(saved.recordData);
                }
                if (saved.status) setRecordStatus(saved.status);
                setDeletedOrigins([]);
                setRowMeta(prev => prev.map((meta, i) => ({ ...meta, origin: i })));
                setSavedRevisionInfo({ docNo: saved.docNo, revNo: saved.revNo, revDate: saved.revDate });
                if (String(urlRecordId) !== String(saved.id)) justSavedRecordIdRef.current = String(saved.id);
                // Stay on the saved sheet (its URL now carries the saved record id)
                navigate(`${location.pathname}?recordId=${saved.id}${activeTab !== "records" ? `&tab=${activeTab}` : ""}`, { replace: true });
            }

            if (!options.quiet) {
                toast.success("Daily 5M sheet saved successfully");
                setFlaggedCells([]);
                // Checks only lock on a row the server counts as filled in
                const unlockable = findUnlockableCheckRows(dataToSave, initialFormData, formType, rowCount, { legacyLock: legacyDimLock });
                if (unlockable.length > 0) {
                    toast.warning(`Row ${unlockable.join(', ')}: fill Date, Line, Station or Operator so the Dimension Check can be locked.`, { duration: 7000 });
                }
            }
            fetchTodayRecords(selectedDepartment, selectedSection, listDate);
            options.onSuccess?.(response.data?.data);
        } catch (error) {
            console.error("Save error:", error);
            fail(error.response?.data?.message || "Failed to save record");
        }
    };

    const cellText = (value) => (value === undefined || value === null) ? '' : String(value).trim();

    // Every column except Containment Action must be filled, plus Produced / NG Qty once the 1st
    // Dimension Check is started (whole numbers, NG not more than Produced). When something is wrong:
    // one toast per row naming the section and columns, the cells highlighted in red, and the first
    // one scrolled into view (and focused when it is a field). Returns false when something is wrong.
    const checkMandatoryColumns = (data) => {
        const errors = validateMandatoryRows(data, formType, rowCount);
        flagCells(errors, data);
        if (errors.length === 0) return true;
        formatMandatoryErrors(errors).forEach(message => toast.error(message, { duration: 10000 }));
        toast.info("The columns to fix are highlighted in red on the sheet.", { duration: 10000 });
        return false;
    };

    // Marks the cells of validateMandatoryRows / findSaveBlockers errors in red (cleared when no
    // errors) and scrolls to the first one, focusing it when it is a field.
    const flagCells = (errors, data) => {
        const keys = [...new Set(errors.flatMap(e => e.fields.flatMap(f =>
            [f.field, ...(f.extraFields || [])].map(name => rowKey(e.rowIndex, name)))))];
        setFlaggedCells(keys.map(key => ({ key, value: cellText(data[key]) })));
        if (keys.length === 0) return;
        requestAnimationFrame(() => {
            const cell = document.querySelector(`[data-fields~="${keys[0]}"]`);
            if (!cell) return;
            cell.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
            const focusable = cell.matches('input, select, textarea') ? cell : cell.querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])');
            focusable?.focus({ preventScroll: true });
        });
    };
    // Screen-only cell marks, as CSS on the cells' data-fields:
    //  - red: flagged by the last Save/Mail check and not changed since, so a mark goes away as soon
    //    as the cell is corrected;
    //  - amber dashed: Produced / NG Qty still empty on a row whose 1st Dimension Check is started.
    const cellMarksCss = React.useMemo(() => {
        const selectorOf = (keys) => keys.map(key => `[data-fields~="${key}"]`).join(',\n');
        const red = flaggedCells.filter(c => cellText(formData[c.key]) === c.value).map(c => c.key);
        const qty = VISUAL_QTY_FIELDS[formType] || VISUAL_QTY_FIELDS.standard;
        const amber = [];
        for (let i = 0; i < rowCount; i++) {
            if (!isVisualQtyRequired(formData, i, formType)) continue;
            for (const name of [qty.produced, qty.ng]) {
                const key = rowKey(i, name);
                if (cellText(formData[key]) === '' && !red.includes(key)) amber.push(key);
            }
        }
        const rules = [];
        if (red.length > 0) rules.push(`${selectorOf(red)} { outline: 2px solid #dc2626 !important; outline-offset: -2px; background-color: #fee2e2 !important; }`);
        if (amber.length > 0) rules.push(`${selectorOf(amber)} { outline: 2px dashed #f59e0b !important; outline-offset: -2px; background-color: #fffbeb !important; }`);
        return rules.length > 0 ? `@media screen { ${rules.join('\n')} }` : '';
    }, [flaggedCells, formData, formType, rowCount]);

    // Unsaved changes: anything on screen that differs from the saved version (values compared as
    // trimmed text, a missing value equal to an empty one), or a row deleted but not saved yet.
    const isDirty = React.useMemo(() => {
        if (deletedOrigins.length > 0) return true;
        const norm = (v) => (v === undefined || v === null) ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v).trim());
        for (const key of new Set([...Object.keys(formData), ...Object.keys(initialFormData)])) {
            if (norm(formData[key]) !== norm(initialFormData[key])) return true;
        }
        return false;
    }, [formData, initialFormData, deletedOrigins]);
    // Mail only sends a sheet as it is saved
    const canMail = !!currentRecordId && !isDirty && !isSavingRecord && !isSendingEmail && hasEditPermission;

    // "Save" button: checks the sheet, then asks "Are you sure?" before saving
    const handleSaveClick = () => {
        if (!selectedDepartment) {
            toast.error("Please select a department");
            return;
        }
        const hasActiveRows = [...Array(rowCount)].some((_, i) => !!(
            formData[`rec_${i}_Line`] || formData[`rec_${i}_StationMC`] ||
            formData[`rec_${i}_OpName`] || formData[`rec_${i}_OperatorName`]
        ));
        if (!hasActiveRows) {
            toast.error("The form is empty. Please fill at least one row before saving.");
            return;
        }
        if (!checkMandatoryColumns(formData)) return;
        const dimSequenceError = findDimCheckSequenceError(formData, initialFormData, formType);
        if (dimSequenceError) {
            toast.error(dimSequenceError.message, { duration: 7000 });
            return;
        }
        setConfirmAction({ kind: 'save' });
    };

    // "Mail" button: enabled only on a saved sheet without unsaved changes
    const handleMailClick = () => {
        if (!canMail) {
            toast.error("Save the sheet first, then mail it.");
            return;
        }
        if (!checkMandatoryColumns(initialFormData)) return;
        setConfirmAction({ kind: 'mail' });
    };

    const handleConfirmAction = () => {
        const kind = confirmAction?.kind;
        setConfirmAction(null);
        if (kind === 'save') handleSaveRecord(null);
        else if (kind === 'mail') handleSendEmailNotification();
    };

    const handleSendEmailNotification = async () => {
        if (!currentRecordId) return;
        setIsSendingEmail(true);
        try {
            const response = await axiosInstance.post(`/api/daily-5m/record/${currentRecordId}/send-email`);
            if (response.data.success) {
                toast.success("Mail sent successfully");
                // Return to list view
                navigate(listPath, { replace: true });
                setShowFormList(true);
                fetchTodayRecords(selectedDepartment, selectedSection, selectedDate);
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to send mail");
        } finally {
            setIsSendingEmail(false);
        }
    };

    const handleActionRow = (recIndex, action) => {
        if (!canApprove) {
            toast.error("You do not have permission to perform this action.");
            return;
        }

        const date = formData[`rec_${recIndex}_Date`];
        if (!date) {
            toast.error("Please fill the date for this row before approving/rejecting.");
            return;
        }

        if (isSavingRecord) {
            toast.info("Please wait until the current save finishes.");
            return;
        }

        // A rejection needs a reason first; RejectReasonDialog calls applyRowAction on confirm. Check
        // before asking for the reason, so nobody types one only to be blocked afterwards.
        if (action === 'reject') {
            if (findRowActionBlockers(recIndex, ROW_STATUS.REJECTED)) return;
            setRejectTargetRow(recIndex);
            return;
        }
        applyRowAction(recIndex, ROW_STATUS.APPROVED);
    };

    // The sheet as it would be saved with this row decision
    const withRowDecision = (data, recIndex, status, reason = null) => {
        const updatedData = {
            ...data,
            [rowKey(recIndex, 'RowStatus')]: status,
            [rowKey(recIndex, 'ActionBy')]: authUser.fullName,
            [rowKey(recIndex, 'ActionById')]: authUser.empId,
            [rowKey(recIndex, 'ActionAt')]: new Date().toISOString(),
            [rowKey(recIndex, 'Approved_By')]: authUser.fullName
        };
        if (status === ROW_STATUS.REJECTED) updatedData[rowKey(recIndex, 'RejectReason')] = normalizeRejectReason(reason);
        else delete updatedData[rowKey(recIndex, 'RejectReason')];
        return updatedData;
    };

    // The server's mandatory check for this decision, run before anything is sent: an approved row
    // must be complete, and rows with unsaved edits must be complete. Shows one toast and marks the
    // cells in red; returns true when the decision is blocked.
    const findRowActionBlockers = (recIndex, status) => {
        const updatedData = withRowDecision(formData, recIndex, status);
        const blockers = findSaveBlockers(updatedData, initialFormData, formType, rowCount);
        flagCells(blockers, updatedData);
        if (blockers.length === 0) return false;
        toast.error(formatBlockers(blockers, { action: status === ROW_STATUS.APPROVED ? 'approved' : 'rejected', targetRow: recIndex }), { duration: 10000 });
        return true;
    };

    const applyRowAction = (recIndex, status, reason = null) => {
        if (findRowActionBlockers(recIndex, status)) return;
        const rowNo = recIndex + 1;
        const done = status === ROW_STATUS.APPROVED ? 'approved' : 'rejected';
        const previousData = formData;
        const updatedData = withRowDecision(formData, recIndex, status, reason);

        // One toast for the whole action: loading, then approved/rejected or why not
        const toastId = toast.loading(`${status === ROW_STATUS.APPROVED ? 'Approving' : 'Rejecting'} row ${rowNo}…`);
        setFormData(updatedData);

        // Save in the background; if it fails or is cancelled, put the row back as it was
        handleSaveRecord(updatedData, {
            skipNavigate: true,
            quiet: true,
            onRemarkNeeded: () => toast.loading(`Row ${rowNo}: waiting for the admin remark…`, { id: toastId }),
            onSuccess: () => toast.success(`Row ${rowNo} ${done}`, { id: toastId }),
            onAbort: (why) => {
                setFormData(previousData);
                toast.error(`Row ${rowNo} was not ${done}: ${why || 'the change was not saved.'}`, { id: toastId, duration: 10000 });
            }
        });
    };

    const handleConfirmReject = (reason) => {
        const recIndex = rejectTargetRow;
        setRejectTargetRow(null);
        if (recIndex !== null) applyRowAction(recIndex, ROW_STATUS.REJECTED, reason);
    };

    // Helper to process text (existing)
    const renderRecordingTable = (isReview = false) => {
        const activeConfig = tableConfig?.[formType] || (formType === 'crimping' ? DEFAULT_CRIMPING_CONFIG : null);
        if (!activeConfig) return null;

        // Shared with the layout editor's preview (components/Daily5MLayoutParts.jsx).
        const renderChangeTypeTable = () => (
            <Daily5MChangeTypeTable config={activeConfig.changeTypeTable} processText={processText} />
        );

        // Non-crimping layouts also get the injected "Approve or Reject" column
        const totalColumns = countSheetColumns(activeConfig.headers, formType);

        const renderRejectReasonRow = (recIndex) => {
            if (!isRejectedStatus(formData[rowKey(recIndex, 'RowStatus')])) return null;
            return (
                <RejectReasonRow
                    colSpan={totalColumns}
                    rowNo={recIndex + 1}
                    reason={normalizeRejectReason(formData[rowKey(recIndex, 'RejectReason')]) || null}
                    actionBy={formData[rowKey(recIndex, 'ActionBy')]}
                    actionAt={formData[rowKey(recIndex, 'ActionAt')]}
                />
            );
        };

        return (
            <div className="w-full bg-white p-4">
                {/* Main Table Container */}
                <div className="border-2 border-black block min-w-full print:overflow-visible">
                    <table className="w-max print:w-full min-w-full border-collapse text-[16px] sm:text-xs">
                        <thead>
                            <Daily5MHeaderRows headers={activeConfig.headers} formType={formType} processText={processText} />
                        </thead>
                        <tbody>
                            {[...Array(rowCount)].map((_, recIndex) =>
                                <React.Fragment key={rowMeta[recIndex]?.key ?? `row-index-${recIndex}`}>
                                {formType === 'crimping' ? (
                                    <CrimpingRecord
                                        recIndex={recIndex}
                                        formData={formData}
                                        initialFormData={initialFormData}
                                        handleInputChange={handleInputChange}
                                        departmentId={selectedDepartment}
                                        sectionId={selectedSection}
                                        canApprove={canApprove && !isReview}
                                        canChangeRowDecision={canChangeRowDecision}
                                        authUser={authUser}
                                        dim={getDimView(recIndex, isReview)}
                                        isLocked={(isRowDimLocked(recIndex) && !isFullAdmin) || isReview || !hasEditPermission || (formData[`rec_${recIndex}_RowStatus`] === 'APPROVED' && !isAdmin) || ((!!formData[`rec_${recIndex}_RowStatus`] || checkIsRowFilled(initialFormData, recIndex)) && !canEditSubmitted5M)}
                                        isSubmitter={isSubmitter}
                                        handleActionRow={handleActionRow}
                                        skillLevels={skillLevels}
                                        canEditSubmitted5M={canEditSubmitted5M}
                                        hasEditPermission={hasEditPermission}
                                        isReview={isReview}
                                        selectedDate={selectedDate}
                                        recordStatus={recordStatus}
                                        canEditApprovedDate={canEditApprovedDate}
                                        dateMin={dateMin}
                                        dateMax={todayStr}
                                        onDeleteRow={!isReview && canDeleteRowAt(recIndex) ? handleDeleteRow : null}
                                    />
                                ) : (
                                        (() => {
                                            const rowStatus = formData[`rec_${recIndex}_RowStatus`];
                                            const isRowInitiallyFilled = checkIsRowFilled(initialFormData, recIndex);
                                            // A row locked after its 3rd Dimension Check is read-only for everyone but admins
                                            const dim = getDimView(recIndex, isReview);
                                            const dimLocked = dim.lockedForUser;
                                            const isLocked = dimLocked || isReview || !hasEditPermission || (rowStatus === 'APPROVED' && !isAdmin) || ((!!rowStatus || isRowInitiallyFilled) && !canEditSubmitted5M);
                                            // The Date of an approved row is governed by its own permission, independent of the row lock
                                            const isDateApproved = rowStatus === 'APPROVED' || (recordStatus === 'APPROVED' && !!initialFormData[`rec_${recIndex}_Date`]);
                                            const isDateLocked = dimLocked || isReview || !hasEditPermission || (isDateApproved ? !canEditApprovedDate : isLocked);
                                            const isRetroLocked = dimLocked || isReview || !hasEditPermission || (rowStatus === 'APPROVED' && !isAdmin) || (rowStatus && !canEditSubmitted5M);
                                            // Containment Action fields stay editable after the row is approved
                                            const isContainmentLocked = dimLocked || isReview || !hasEditPermission;
                                            // 2nd/3rd Dimension Check open once the check before it is complete
                                            const isCheckLocked = (n) => isContainmentLocked || dim.stages[n].lockedForUser;
                                            return (
                                                <>
                                                    {/* Row 1 of Record */}
                                                    <tr className="hover:bg-slate-50">
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0 text-center w-10 min-w-[36px] max-w-[48px]"><RowNumberCell recIndex={recIndex} dim={dim} onDeleteRow={!isReview && canDeleteRowAt(recIndex) ? handleDeleteRow : null} /></td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0"><input data-fields={`rec_${recIndex}_Date`} type="date" disabled={isDateLocked} className="w-full text-center bg-transparent h-7 text-[16px]" placeholder="Date" value={formData[`rec_${recIndex}_Date`] || ""} onChange={(e) => handleInputChange(recIndex, 'Date', e.target.value)} min={dateMin} max={todayStr} /></td>
                                                        <td data-fields={`rec_${recIndex}_Line`} rowSpan="3" className="border border-black py-0.5 px-0 text-center align-middle">
                                                            <Daily5MLineSelect
                                                                recIndex={recIndex}
                                                                lines={lines}
                                                                formData={formData}
                                                                handleInputChange={handleInputChange}
                                                                isLocked={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <select data-fields={`rec_${recIndex}_Shift`}
                                                                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                                                                value={formData[`rec_${recIndex}_Shift`] || ""}
                                                                onChange={(e) => handleInputChange(recIndex, 'Shift', e.target.value)}
                                                                disabled={isLocked}
                                                            >
                                                                <option value="">-</option>
                                                                <option value="A">A</option>
                                                                <option value="B">B</option>
                                                                <option value="G">G</option>
                                                                <option value="C">C</option>
                                                            </select>
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <select data-fields={`rec_${recIndex}_Type`}
                                                                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                                                                value={formData[`rec_${recIndex}_Type`] || ""}
                                                                onChange={(e) => handleInputChange(recIndex, 'Type', e.target.value)}
                                                                disabled={isLocked}
                                                            >
                                                                <option value="">Select Type</option>
                                                                <option value="Planned">Planned</option>
                                                                <option value="Un-Planned">Un-Planned</option>
                                                            </select>
                                                        </td>
                                                        <td data-fields={`rec_${recIndex}_Process`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <ProcessSelect
                                                                recIndex={recIndex}
                                                                selectedLineName={formData[`rec_${recIndex}_Line`]}
                                                                allLines={lines}
                                                                formData={formData}
                                                                savedData={initialFormData}
                                                                onInputChange={handleInputChange}
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td data-fields={`rec_${recIndex}_Problem`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <ProblemSelect
                                                                recIndex={recIndex}
                                                                value={formData[`rec_${recIndex}_Problem`] || ""}
                                                                onChange={handleInputChange}
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black p-0.5 text-center font-mono text-[16px]">
                                                            {formData[`rec_${recIndex}_OpCode`] || ""}
                                                        </td>
                                                        <td data-fields={`rec_${recIndex}_OpName`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <UserAutocomplete
                                                                departmentId={selectedDepartment}
                                                                value={formData[`rec_${recIndex}_OpName`] || ""}
                                                                onChange={({ fullName, empId, currentLevel }) => {
                                                                    handleInputChange(recIndex, 'OpName', fullName);
                                                                    handleInputChange(recIndex, 'OpCode', empId);
                                                                    handleInputChange(recIndex, 'CurSkill', currentLevel || "");
                                                                }}
                                                                placeholder="Op Name"
                                                                compact={true}
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_CurSkill`} className="text-center" placeholder="Cur Skill" value={formData[`rec_${recIndex}_CurSkill`] || ""} onChange={(e) => handleInputChange(recIndex, 'CurSkill', e.target.value)} disabled={isLocked} /></td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0 text-center">
                                                            <input data-fields={`rec_${recIndex}_ReqSkill`}
                                                                type="text"
                                                                className="w-full text-center bg-transparent outline-none h-7 text-[16px]"
                                                                value={formData[`rec_${recIndex}_ReqSkill`] || ""}
                                                                placeholder="Auto"
                                                                disabled
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0"><AutoResizeTextarea data-fields={`rec_${recIndex}_Deputed`} className="text-center" placeholder="Deputed" value={formData[`rec_${recIndex}_Deputed`] || ""} onChange={(e) => handleInputChange(recIndex, 'Deputed', e.target.value)} disabled={isLocked} /></td>
                                                        <td data-fields={`rec_${recIndex}_DeputedCode`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <UserAutocomplete
                                                                value={formData[`rec_${recIndex}_DeputedCode`] || ""}
                                                                onChange={({ fullName, empId, departmentId, deptName, lineName, subSectionName, currentLevel }) => {
                                                                    handleInputChange(recIndex, 'DeputedCode', empId);
                                                                    handleInputChange(recIndex, 'Deputed', fullName);
                                                                    handleInputChange(recIndex, 'DeputedDeptId', departmentId);
                                                                    handleInputChange(recIndex, 'DeputedDeptName', deptName);
                                                                    handleInputChange(recIndex, 'DeputedLineName', lineName);
                                                                    handleInputChange(recIndex, 'DeputedSubSectionName', subSectionName);
                                                                    handleInputChange(recIndex, 'From', formatHierarchyOption(subSectionName, lineName));
                                                                    handleInputChange(recIndex, 'ActSkill', currentLevel || "L1");
                                                                }}
                                                                placeholder="Op Code"
                                                                compact={true}
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <select data-fields={`rec_${recIndex}_ActSkill`}
                                                                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                                                                value={formData[`rec_${recIndex}_ActSkill`] || ""}
                                                                onChange={(e) => handleInputChange(recIndex, 'ActSkill', e.target.value)}
                                                                disabled={isLocked}
                                                            >
                                                                <option value="">Act Skill</option>
                                                                <option value="Under Monitoring">Under Monitoring</option>
                                                                {skillLevels.map((level, idx) => (
                                                                    <option key={level.id || level._id || idx} value={level.name}>{level.name}</option>
                                                                ))}
                                                            </select></td>
                                                        <td data-fields={`rec_${recIndex}_From`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <div className="flex flex-col gap-1 items-center justify-center h-full">
                                                                {formData[`rec_${recIndex}_DeputedDeptName`] && (
                                                                    <span className="text-[16px] text-gray-500 font-bold uppercase">{formData[`rec_${recIndex}_DeputedDeptName`]}</span>
                                                                )}
                                                                <LineSelect
                                                                    recIndex={recIndex}
                                                                    formData={formData}
                                                                    onInputChange={handleInputChange}
                                                                    disabled={isLocked}
                                                                />
                                                            </div>
                                                        </td>
                                                        <td data-fields={`rec_${recIndex}_Plan`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <DaysInput
                                                                value={formData[`rec_${recIndex}_Plan`] || ""}
                                                                onChange={(e) => handleInputChange(recIndex, 'Plan', e.target.value)}
                                                                baseDate={formData[`rec_${recIndex}_Date`] || selectedDate}
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <select data-fields={`rec_${recIndex}_OJT`}
                                                                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                                                                value={formData[`rec_${recIndex}_OJT`] || ""}
                                                                onChange={(e) => handleInputChange(recIndex, 'OJT', e.target.value)}
                                                                disabled={isLocked}
                                                            >
                                                                <option value="">Select</option>
                                                                <option value="Yes">Yes</option>
                                                                <option value="No">No</option>
                                                            </select>
                                                        </td>

                                                        {/* Retro Row 1 */}
                                                        <td className="border border-black p-0.5 text-center font-semibold"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro1_Visual`} className="text-center font-semibold bg-transparent" value={formData[`rec_${recIndex}_Retro1_Visual`] !== undefined ? formData[`rec_${recIndex}_Retro1_Visual`] : "Visual"} onChange={(e) => handleInputChange(recIndex, 'Retro1_Visual', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td colSpan="2" className="border border-black py-0.5 px-0 text-center"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro1_VisualSOP`} className="text-center bg-transparent w-full" value={formData[`rec_${recIndex}_Retro1_VisualSOP`] !== undefined ? formData[`rec_${recIndex}_Retro1_VisualSOP`] : "Visual as per SOP"} onChange={(e) => handleInputChange(recIndex, 'Retro1_VisualSOP', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td colSpan="2" className="border border-black p-0.5 text-center text-gray-400"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro1_NA`} className="text-center text-gray-400 bg-transparent w-full" placeholder={"NA"} value={formData[`rec_${recIndex}_Retro1_NA`] !== undefined ? formData[`rec_${recIndex}_Retro1_NA`] : ""} onChange={(e) => handleInputChange(recIndex, 'Retro1_NA', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td rowSpan="3" className="border border-black p-0.5 text-center align-middle">
                                                            <div className="flex flex-col h-full items-center justify-center gap-1">
                                                                <select data-fields={`rec_${recIndex}_Retro_Status`}
                                                                    className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]"
                                                                    value={formData[`rec_${recIndex}_Retro_Status`] !== undefined ? formData[`rec_${recIndex}_Retro_Status`] : "OK"}
                                                                    onChange={(e) => handleInputChange(recIndex, 'Retro_Status', e.target.value)}
                                                                    disabled={isRetroLocked}
                                                                >
                                                                    <option value="OK">OK</option>
                                                                    <option value="Rework">Rework</option>
                                                                    <option value="Scrap">Scrap</option>
                                                                </select>
                                                                <div className="w-full h-px bg-black/10" />
                                                            </div>
                                                        </td>

                                                        {/* FP Row 1 */}
                                                        <td data-fields={`rec_${recIndex}_FP_Leader`} rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <LeaderSelect
                                                                recIndex={recIndex}
                                                                value={formData[`rec_${recIndex}_FP_Leader`] || ""}
                                                                onChange={handleInputChange}
                                                                selectedLineName={formData[`rec_${recIndex}_Line`]}
                                                                lines={lines}
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0 w-16 min-w-[60px] max-w-[110px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_PartNo`} className="text-center" value={formData[`rec_${recIndex}_FP_PartNo`] || ""} onChange={(e) => handleInputChange(recIndex, 'FP_PartNo', e.target.value)} disabled={isLocked} /></td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0 w-14 min-w-[50px] max-w-[95px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_LotNo`} className="text-center" value={formData[`rec_${recIndex}_FP_LotNo`] || ""} onChange={(e) => handleInputChange(recIndex, 'FP_LotNo', e.target.value)} disabled={isLocked} /></td>
                                                        <td rowSpan="3" className="border border-black p-0.5 h-full p-0 w-12 min-w-[46px] max-w-[70px]">
                                                            <div className="flex flex-col h-full text-[8px] min-h-[60px]">
                                                                <div className="flex-1 flex items-center justify-center border-b border-black"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_SrNo_1`} className="text-center min-w-0 bg-transparent text-blue-600" value={formData[`rec_${recIndex}_FP_SrNo_1`] !== undefined ? formData[`rec_${recIndex}_FP_SrNo_1`] : ""} onChange={(e) => handleInputChange(recIndex, 'FP_SrNo_1', e.target.value)} disabled={isLocked} /></div>
                                                                <div className="flex-1 flex items-center justify-center border-b border-black"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_SrNo_2`} className="text-center min-w-0 bg-transparent text-blue-600" value={formData[`rec_${recIndex}_FP_SrNo_2`] !== undefined ? formData[`rec_${recIndex}_FP_SrNo_2`] : ""} onChange={(e) => handleInputChange(recIndex, 'FP_SrNo_2', e.target.value)} disabled={isLocked} /></div>
                                                                <div className="flex-1 flex items-center justify-center border-b border-black"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_SrNo_3`} className="text-center min-w-0 bg-transparent text-blue-600" value={formData[`rec_${recIndex}_FP_SrNo_3`] !== undefined ? formData[`rec_${recIndex}_FP_SrNo_3`] : ""} onChange={(e) => handleInputChange(recIndex, 'FP_SrNo_3', e.target.value)} disabled={isLocked} /></div>
                                                                <div className="flex-1 flex items-center justify-center border-b border-black"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_SrNo_4`} className="text-center min-w-0 bg-transparent text-blue-600" value={formData[`rec_${recIndex}_FP_SrNo_4`] !== undefined ? formData[`rec_${recIndex}_FP_SrNo_4`] : ""} onChange={(e) => handleInputChange(recIndex, 'FP_SrNo_4', e.target.value)} disabled={isLocked} /></div>
                                                                <div className="flex-1 flex items-center justify-center"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP_SrNo_5`} className="text-center min-w-0 bg-transparent text-blue-600" value={formData[`rec_${recIndex}_FP_SrNo_5`] !== undefined ? formData[`rec_${recIndex}_FP_SrNo_5`] : ""} onChange={(e) => handleInputChange(recIndex, 'FP_SrNo_5', e.target.value)} disabled={isLocked} /></div>
                                                            </div>
                                                        </td>
                                                        <td className="border border-black py-0.5 px-0 text-center"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP1_VisualSOP`} className="text-center bg-transparent w-full text-[16px]" value={formData[`rec_${recIndex}_FP1_VisualSOP`] !== undefined ? formData[`rec_${recIndex}_FP1_VisualSOP`] : "Visual(As per SOP)"} onChange={(e) => handleInputChange(recIndex, 'FP1_VisualSOP', e.target.value)} disabled={isLocked} /></td>
                                                        {[1, 2, 3, 4, 5].map(num => (
                                                            <td key={`FP1_Chk${num}`} className="border border-black p-0.5 min-w-[60px]">
                                                                <select data-fields={`rec_${recIndex}_FP1_Chk${num}`} className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]" value={formData[`rec_${recIndex}_FP1_Chk${num}`] || ""} onChange={(e) => handleInputChange(recIndex, `FP1_Chk${num}`, e.target.value)} disabled={isLocked}>
                                                                    <option value="">-</option>
                                                                    <option value="OK">OK</option>
                                                                    <option value="N/A">N/A</option>
                                                                </select>
                                                            </td>
                                                        ))}
                                                        <td data-fields={`rec_${recIndex}_Result_1`} rowSpan="3" className="border border-black p-0.5 text-[16px]">
                                                            <AssignmentSelect
                                                                departmentId={selectedDepartment}
                                                                role="QA_SHIFT_INCHARGE"
                                                                value={formData[`rec_${recIndex}_Result_1`] || ""}
                                                                onChange={(val) => handleInputChange(recIndex, 'Result_1', val)}
                                                                placeholder="QA Shift IC"
                                                                className='text-[16px]'
                                                                disabled={isLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <div className="flex flex-col text-[16px] items-center justify-center p-1 font-semibold min-h-[40px]">
                                                                NG Detail if<br />any: <input data-fields={`rec_${recIndex}_Result_2`} className="w-6 text-center border-none ml-1 bg-transparent" value={formData[`rec_${recIndex}_Result_2`] !== undefined ? formData[`rec_${recIndex}_Result_2`] : "0"} onChange={(e) => handleInputChange(recIndex, 'Result_2', e.target.value)} disabled={isLocked} />
                                                            </div>
                                                        </td>

                                                        {/* Cont Row 1 */}
                                                        <td data-fields={`rec_${recIndex}_Cont1_Shift`} rowSpan="2" className="border border-black py-0.5 px-0">
                                                            <UserAutocomplete
                                                                value={formData[`rec_${recIndex}_Cont1_Shift`] || ""}
                                                                onChange={({ fullName }) => handleInputChange(recIndex, 'Cont1_Shift', fullName)}
                                                                placeholder="Support Person"
                                                                compact={true}
                                                                disabled={isContainmentLocked}
                                                            />
                                                        </td>
                                                        <td rowSpan="2" className="border border-black py-0.5 px-0 w-12 min-w-[42px] max-w-[65px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_Cont1_Day_1`} className="text-center text-blue-600 font-semibold" value={formData[`rec_${recIndex}_Cont1_Day_1`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont1_Day_1', e.target.value)} disabled={isContainmentLocked} /></td>
                                                        <td rowSpan="2" className="border border-black py-0.5 px-0 w-12 min-w-[42px] max-w-[65px]"><AutoResizeTextarea data-fields={`rec_${recIndex}_Cont1_Day_2`} className="text-center text-blue-600 font-semibold" value={formData[`rec_${recIndex}_Cont1_Day_2`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont1_Day_2', e.target.value)} disabled={isContainmentLocked} /></td>

                                                        <td rowSpan="2" className="border border-black p-0.5 align-top">
                                                            <DimCheckGate stage={dim.stages[0]}>
                                                            <div className="flex flex-col text-[16px] p-0.5 text-blue-600">
                                                                <div className="font-semibold mb-1 text-center border-b border-gray-300 pb-0.5 border-dashed text-black">Dim.</div>
                                                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Cont_Dim_1`} className="text-center leading-tight whitespace-pre-wrap mt-0.5 bg-transparent" value={formData[`rec_${recIndex}_Cont_Dim_1`] !== undefined ? formData[`rec_${recIndex}_Cont_Dim_1`] : ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Dim_1', e.target.value)} disabled={isCheckLocked(0)} />
                                                            </div>
                                                            </DimCheckGate>
                                                        </td>
                                                        <td rowSpan="2" className="border border-black p-0.5 align-top">
                                                            <DimCheckGate stage={dim.stages[1]}>
                                                            <div className="flex flex-col text-[16px] p-0.5 text-blue-600">
                                                                <div className="font-semibold mb-1 text-center border-b border-gray-300 pb-0.5 border-dashed text-black">Dim.</div>
                                                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Cont_Dim_2`} className="text-center leading-tight whitespace-pre-wrap mt-0.5 bg-transparent" value={formData[`rec_${recIndex}_Cont_Dim_2`] !== undefined ? formData[`rec_${recIndex}_Cont_Dim_2`] : ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Dim_2', e.target.value)} disabled={isCheckLocked(1)} />
                                                            </div>
                                                            </DimCheckGate>
                                                        </td>
                                                        <td rowSpan="2" className="border border-black p-0.5 align-top">
                                                            <DimCheckGate stage={dim.stages[2]}>
                                                            <div className="flex flex-col text-[16px] p-0.5 text-blue-600">
                                                                <div className="font-semibold mb-1 text-center border-b border-gray-300 pb-0.5 border-dashed text-black">Dim.</div>
                                                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Cont_Dim_3`} className="text-center leading-tight whitespace-pre-wrap mt-0.5 bg-transparent" value={formData[`rec_${recIndex}_Cont_Dim_3`] !== undefined ? formData[`rec_${recIndex}_Cont_Dim_3`] : ""} onChange={(e) => handleInputChange(recIndex, 'Cont_Dim_3', e.target.value)} disabled={isCheckLocked(2)} />
                                                            </div>
                                                            </DimCheckGate>
                                                        </td>

                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <div className="flex flex-col h-full relative min-h-[40px] items-center justify-end pb-1 w-20 min-w-[70px] max-w-[130px]">
                                                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Cont1_Remarks`} className="text-center text-blue-600 bg-transparent" value={formData[`rec_${recIndex}_Cont1_Remarks`] || "0"} onChange={(e) => handleInputChange(recIndex, 'Cont1_Remarks', e.target.value)} disabled={isContainmentLocked} />
                                                            </div>
                                                        </td>

                                                        {/* Process Owner/Incharge Selection */}
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <div className="flex flex-col gap-1">
                                                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Owner_Sign`}
                                                                    className="text-center font-bold text-blue-700"
                                        
                                                                    value={formData[`rec_${recIndex}_Owner_Sign`] || ""}
                                                                    onChange={(e) => handleInputChange(recIndex, 'Owner_Sign', e.target.value)}
                                                                    placeholder="Incharge"
                                                                    disabled={isLocked}
                                                                />
                                                            </div>
                                                        </td>

                                                        {/* QA Approver Selection */}
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0">
                                                            <div className="flex flex-col gap-1">
                                                                <AutoResizeTextarea data-fields={`rec_${recIndex}_Approved_By`}
                                                                    className="text-center font-bold text-blue-700"
                                                                    value={formData[`rec_${recIndex}_Approved_By`] || ""}
                                                                    onChange={(e) => handleInputChange(recIndex, 'Approved_By', e.target.value)}
                                                                    placeholder="Approved By"
                                                                    disabled={isLocked}
                                                                />
                                                            </div>
                                                        </td>

                                                        {/* Approve or Reject Action Column */}
                                                        <td rowSpan="3" className="border border-black py-0.5 px-0 align-middle text-center bg-slate-50/20">
                                                            <div className="flex flex-col items-center justify-center min-h-[100px]">
                                                                {rowStatus ? (
                                                                    <div className="flex flex-col items-center w-full max-w-[85px]">
                                                                        <div className={`p-1.5 rounded flex flex-col items-center gap-0.5 border shadow-sm ${rowStatus === 'APPROVED'
                                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                            : 'bg-red-50 text-red-700 border-red-200'
                                                                            }`}>
                                                                            <div className="flex items-center gap-1 font-black text-[9px] uppercase tracking-wider">
                                                                                {rowStatus === 'APPROVED' ? <IconCheck size={14} className="stroke-[3]" /> : <IconX size={14} className="stroke-[3]" />}
                                                                                {rowStatus}
                                                                            </div>
                                                                            <div
                                                                                className="text-[11px] font-bold leading-none"
                                                                                title={formData[`rec_${recIndex}_ActionAt`] ? new Date(formData[`rec_${recIndex}_ActionAt`]).toLocaleString() : undefined}
                                                                            >
                                                                                {formData[`rec_${recIndex}_ActionBy`]}
                                                                            </div>
                                                                        </div>
                                                                        {canApprove && canChangeRowDecision && !isReview && (
                                                                            <ChangeRowDecisionButton recIndex={recIndex} rowStatus={rowStatus} handleActionRow={handleActionRow} />
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    canApprove && !isReview && formData[`rec_${recIndex}_Date`] ? (
                                                                        <div className="flex flex-col gap-1.5 p-1 w-full max-w-[80px]">
                                                                            <Button
                                                                                size="sm"
                                                                                className="h-7 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-tight shadow-sm"
                                                                                onClick={() => handleActionRow(recIndex, 'approve')}
                                                                            >
                                                                                Approve
                                                                            </Button>
                                                                            <Button
                                                                                size="sm"
                                                                                variant="outline"
                                                                                className="h-7 w-full text-red-600 border-red-200 hover:bg-red-50 font-bold text-[10px] uppercase tracking-tight shadow-sm bg-white"
                                                                                onClick={() => handleActionRow(recIndex, 'reject')}
                                                                            >
                                                                                Reject
                                                                            </Button>
                                                                        </div>
                                                                    ) : isSubmitter && hasApprovalPermission && formData[`rec_${recIndex}_Date`] ? (
                                                                        <div className="text-[9px] text-orange-600 font-bold text-center leading-tight">
                                                                            Self-Approval <br /> Restricted
                                                                        </div>
                                                                    ) : (
                                                                        <div className="text-[9px] text-slate-400 font-medium italic">
                                                                            {!formData[`rec_${recIndex}_Date`] ? "Fill Date" : "Verify-Row"}
                                                                        </div>
                                                                    )
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>

                                                    {/* Row 2 of Record */}
                                                    <tr className="hover:bg-slate-50">
                                                        {/* Retro Row 2 */}
                                                        <td className="border border-black py-0.5 px-0 text-center font-semibold"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro2_Dim`} className="text-center font-semibold bg-transparent" value={formData[`rec_${recIndex}_Retro2_Dim`] !== undefined ? formData[`rec_${recIndex}_Retro2_Dim`] : "Dimension"} onChange={(e) => handleInputChange(recIndex, 'Retro2_Dim', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td colSpan="2" className="border border-black p-0.5 text-center text-[16px] leading-tight"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro2_Desc`} className="text-center text-[16px] bg-transparent w-full" value={formData[`rec_${recIndex}_Retro2_Desc`] !== undefined ? formData[`rec_${recIndex}_Retro2_Desc`] : "Dim as per Dim board\n(if change at F/A process)"} onChange={(e) => handleInputChange(recIndex, 'Retro2_Desc', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td colSpan="2" className="border border-black p-0.5 text-center text-gray-400"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro2_NA`} className="text-center text-gray-400 bg-transparent w-full text-blue-600" placeholder={"NA"} value={formData[`rec_${recIndex}_Retro2_NA`] !== undefined ? formData[`rec_${recIndex}_Retro2_NA`] : ""} onChange={(e) => handleInputChange(recIndex, 'Retro2_NA', e.target.value)} disabled={isRetroLocked} /></td>

                                                        {/* FP Row 2 */}
                                                        <td rowSpan="2" className="border border-black p-0.5 text-center text-[8px] leading-tight"><AutoResizeTextarea data-fields={`rec_${recIndex}_FP2_Desc`} className="text-center text-[16px] bg-transparent w-full" value={formData[`rec_${recIndex}_FP2_Desc`] !== undefined ? formData[`rec_${recIndex}_FP2_Desc`] : "Dim as per Dim board(If F/A)"} onChange={(e) => handleInputChange(recIndex, 'FP2_Desc', e.target.value)} disabled={isLocked} /></td>
                                                        {[1, 2, 3, 4, 5].map(num => (
                                                            <td rowSpan="2" key={`FP2_Chk${num}`} className="border border-black p-0.5 min-w-[60px]">
                                                                <select data-fields={`rec_${recIndex}_FP2_Chk${num}`} className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[16px]" value={formData[`rec_${recIndex}_FP2_Chk${num}`] || ""} onChange={(e) => handleInputChange(recIndex, `FP2_Chk${num}`, e.target.value)} disabled={isLocked}>
                                                                    <option value="">-</option>
                                                                    <option value="OK">OK</option>
                                                                    <option value="N/A">N/A</option>
                                                                </select>
                                                            </td>
                                                        ))}
                                                    </tr>

                                                    {/* Row 3 of Record */}
                                                    <tr className="hover:bg-slate-50">
                                                        {/* Retro Row 3 */}
                                                        <td className="border border-black py-0.5 px-0 text-center font-semibold"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro3_Visual`} className="text-center font-semibold bg-transparent" value={formData[`rec_${recIndex}_Retro3_Visual`] !== undefined ? formData[`rec_${recIndex}_Retro3_Visual`] : "Visual"} onChange={(e) => handleInputChange(recIndex, 'Retro3_Visual', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td className="border border-black p-0.5 text-center text-[16px]">Total Qty</td>
                                                        <td className="border border-black p-0.5 text-center text-blue-600"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro3_TQ`} className="text-center bg-transparent w-full text-blue-600" placeholder={"NA"} value={formData[`rec_${recIndex}_Retro3_TQ`] !== undefined ? formData[`rec_${recIndex}_Retro3_TQ`] : ""} onChange={(e) => handleInputChange(recIndex, 'Retro3_TQ', e.target.value)} disabled={isRetroLocked} /></td>
                                                        <td className="border border-black p-0.5 text-center text-[16px]">NG Qty</td>
                                                        <td className="border border-black p-0.5 text-center text-blue-600"><AutoResizeTextarea data-fields={`rec_${recIndex}_Retro3_NG`} className="text-center bg-transparent w-full text-blue-600" placeholder={"NA"} value={formData[`rec_${recIndex}_Retro3_NG`] !== undefined ? formData[`rec_${recIndex}_Retro3_NG`] : ""} onChange={(e) => handleInputChange(recIndex, 'Retro3_NG', e.target.value)} disabled={isRetroLocked} /></td>

                                                        {/* Cont Row 3 */}
                                                        <td colSpan="6" className="border border-black py-0.5 px-0">
                                                            <div className="flex flex-row items-center justify-end text-[16px] w-full pr-2 text-right">
                                                                <span className="mr-1 text-gray-700">Detail if NG:</span>
                                                                <input data-fields={`rec_${recIndex}_Cont3_NGDetail`} className="bg-transparent outline-none flex-1 text-blue-600 max-w-[50px] text-center mb-0 border-b border-black" value={formData[`rec_${recIndex}_Cont3_NGDetail`] || ""} onChange={(e) => handleInputChange(recIndex, 'Cont3_NGDetail', e.target.value)} disabled={isContainmentLocked} />
                                                            </div>
                                                        </td>
                                                    </tr>
                                                </>
                                            );
                                        })()
                                )}
                                {renderRejectReasonRow(recIndex)}
                                </React.Fragment>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Footer Table: 5M Change Type */}
                {renderChangeTypeTable()}

                {/* Revision Info Footer */}
                <div className="mt-6 flex justify-between items-center px-1 pt-1 border-t border-black font-bold text-[16px] italic">
                    <span>{revisionInfo.docNo}</span>
                    <span>Rev. No:{revisionInfo.revNo}</span>
                    <span>Rev Date:{revisionInfo.revDate}</span>
                </div>
                <div className="h-[3px] bg-blue-700 w-full mt-0.5" />

                {/* Add Row Button - Hidden in Print and Review, and for users who can't edit */}
                {!isReview && hasEditPermission && (
                    <div className="mt-4 flex justify-center print:hidden">
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex items-center gap-2 border-dashed border-2 hover:border-solid"
                            onClick={handleAddRow}
                            disabled={rowCount >= DAILY_5M_MAX_ROWS}
                            title={rowCount >= DAILY_5M_MAX_ROWS ? `A sheet can have at most ${DAILY_5M_MAX_ROWS} rows` : undefined}
                        >
                            <IconPlus className="w-4 h-4" />
                            {rowCount >= DAILY_5M_MAX_ROWS ? `Row limit reached (${DAILY_5M_MAX_ROWS})` : 'Add New Row'}
                        </Button>
                    </div>
                )}
            </div>
        );
    };

    const processText = (text) => {
        if (!text) return "";
        return text.replace("{DeptName}", selectedDeptName);
    };

    // Helper to check if a row in a specific data set has significant data (Line, OpName, or Station)
    const checkIsRowFilled = (data, index) => {
        if (!data) return false;
        // Primary fields that signify a row is "active" or "filled"
        return !!(data[`rec_${index}_Line`] || data[`rec_${index}_OpName`] || data[`rec_${index}_StationMC`] || data[`rec_${index}_OperatorName`]);
    };

    const handleBackToList = () => {
        if (location.state?.fromDashboard) {
            navigate(location.pathname.startsWith('/portal') ? '/portal/daily-5m-dashboard' : '/cms');
        } else {
            navigate(listPath);
            setShowFormList(true);
        }
    };

    // An open recording sheet renders full-screen (portaled below), like the 16-Day sheet.
    // A background config refetch (tableConfig already present) keeps the sheet mounted rather than
    // unmounting and re-portaling it to the end of <body>, where it would cover any open dialog.
    const isFullScreenSheet = Boolean(selectedDepartment && selectedSection && !(loadingConfig && !tableConfig) && !configError && tableConfig && !showFormList);

    // Escape closes the full-screen sheet — but not while a dialog/popover/dropdown is open
    // (Escape is closing that instead) or while the user is typing in a cell.
    useEffect(() => {
        if (!isFullScreenSheet) return;
        const onKeyDown = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            const target = e.target;
            if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName)) return;
            if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]')) return;
            handleBackToList();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isFullScreenSheet, location.pathname, location.state]);

    // Stop the page underneath from scrolling while the full-screen sheet is open.
    useEffect(() => {
        if (!isFullScreenSheet) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, [isFullScreenSheet]);

    // Visible width of the full-screen scroll container, so the header's controls stay in
    // view while its bar stretches to the full (horizontally scrollable) sheet width.
    const [fullScreenScrollEl, setFullScreenScrollEl] = useState(null);
    const [fullScreenViewportWidth, setFullScreenViewportWidth] = useState(0);
    useEffect(() => {
        if (!fullScreenScrollEl) return;
        const update = () => setFullScreenViewportWidth(fullScreenScrollEl.clientWidth);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(fullScreenScrollEl);
        return () => observer.disconnect();
    }, [fullScreenScrollEl]);

    const formTypeLabel = formType === 'standard' ? 'Assembly' : formType === 'src' ? 'SRC' : 'Cutting & Crimping';
    const zoomPercent = Math.round(sheetZoom * 100);
    const zoomControl = (
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-1.5 h-9 shadow-sm print:hidden">
            <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => handleZoomChange(sheetZoom - ZOOM_STEP)}
                disabled={sheetZoom <= ZOOM_MIN}
                aria-label="Zoom out"
            >
                <IconMinus className="h-4 w-4" />
            </Button>
            <input
                type="range"
                min={ZOOM_MIN}
                max={ZOOM_MAX}
                step={ZOOM_STEP}
                value={sheetZoom}
                onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                className="w-28 cursor-pointer accent-blue-600"
                aria-label="Sheet zoom"
            />
            <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => handleZoomChange(sheetZoom + ZOOM_STEP)}
                disabled={sheetZoom >= ZOOM_MAX}
                aria-label="Zoom in"
            >
                <IconPlus className="h-4 w-4" />
            </Button>
            <button
                type="button"
                onClick={() => handleZoomChange(ZOOM_DEFAULT)}
                title={`Reset zoom to ${Math.round(ZOOM_DEFAULT * 100)}%`}
                className={`min-w-[3.25rem] rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums transition-colors ${zoomPercent === Math.round(ZOOM_DEFAULT * 100) ? 'text-slate-500 hover:bg-slate-100' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
            >
                {zoomPercent}%
            </button>
        </div>
    );

    // Common Render: Header Section
    return (
        <div className="space-y-6 w-full mx-auto pb-10 px-0 sm:px-2">
            <div className="flex justify-between items-center print:hidden">
                <div className="flex flex-col">
                    <h1 className="text-2xl font-bold tracking-tight">Daily 5M Recording</h1>
                    {submittedBy && (
                        <p className="text-sm text-slate-500 font-medium mt-1">
                            Submitted By: <span className="text-blue-600 font-bold">{submittedBy}</span>
                        </p>
                    )}
                </div>
                <div className="flex gap-2">
                    {canEditLayout5M && (
                        <Button
                            variant="outline"
                            disabled={!selectedDepartment || loadingConfig}
                            onClick={openLayoutEditor}
                        >
                            <IconSettings className="w-5 h-5 mr-2" />
                            Edit Layout & Revision
                        </Button>
                    )}

                    <Button
                        variant="outline"
                        disabled={!selectedDepartment}
                        onClick={() => setIsManagePeopleOpen(true)}
                    >
                        <IconPlus className="w-5 h-5 mr-2" />
                        Manage People
                    </Button>

                    <AssignmentManagementDialog
                        open={isManagePeopleOpen}
                        onOpenChange={setIsManagePeopleOpen}
                        departmentId={selectedDepartment}
                        departmentName={selectedDeptName}
                    />

                    {!isReadOnly && (
                        <div className="flex gap-2">
                            <Button
                                onClick={handleSaveClick}
                                disabled={!selectedDepartment || loadingConfig || !hasEditPermission || isSavingRecord}
                                variant="outline"
                                className="border-blue-200 text-blue-700 hover:bg-blue-50"
                            >
                                <IconClipboardList className="w-5 h-5 mr-2" />
                                Save
                            </Button>
                            <Button
                                onClick={handleMailClick}
                                disabled={!selectedDepartment || loadingConfig || !canMail}
                                title={canMail ? undefined : "Save the sheet first"}
                                className="bg-blue-600 hover:bg-blue-700"
                            >
                                <IconMail className="w-5 h-5 mr-2" />
                                Mail
                            </Button>
                        </div>
                    )}
                    <Button onClick={() => setIsPrintDialogOpen(true)} variant="outline" disabled={!tableConfig}>
                        <IconPrinter className="w-5 h-5 mr-2" />
                        Print Sheet
                    </Button>

                    <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen} className="sm:max-w-[425px]">
                        <DialogContent className="">
                            <DialogHeader>
                                <DialogTitle>Print or Email Sheet</DialogTitle>
                            </DialogHeader>
                            <div className="grid gap-4 py-4">
                                <div className="space-y-2">
                                    <Label htmlFor="email">Email Address</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        placeholder="Enter email address"
                                        value={emailForPDF}
                                        onChange={(e) => setEmailForPDF(e.target.value)}
                                    />
                                </div>
                                <div className="flex flex-col gap-2 pt-4">
                                    <Button
                                        onClick={handleEmailPDF}
                                        disabled={isGeneratingPDF || !emailForPDF}
                                        className="w-full"
                                    >
                                        {isGeneratingPDF ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : null}
                                        Send as PDF
                                    </Button>
                                    <div className="flex items-center gap-2">
                                        <div className="h-[1px] flex-1 bg-gray-200"></div>
                                        <span className="text-xs text-gray-400">OR</span>
                                        <div className="h-[1px] flex-1 bg-gray-200"></div>
                                    </div>
                                    <Button
                                        variant="outline"
                                        onClick={handleDownloadPDF}
                                        disabled={isGeneratingPDF}
                                        className="w-full"
                                    >
                                        {isGeneratingPDF ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : null}
                                        Save as PDF
                                    </Button>

                                    <Button
                                        onClick={handleDownloadHighResImage}
                                        disabled={isGeneratingPDF}
                                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold"
                                    >
                                        {isGeneratingPDF ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : null}
                                        <IconPhoto className="w-4 h-4 mr-2" />
                                        Save as High-Res Image (for PPT)
                                    </Button>

                                    <Button
                                        variant="ghost"
                                        onClick={() => {
                                            setIsPrintDialogOpen(false);
                                            setTimeout(() => {
                                                window.print();
                                            }, 150);
                                        }}
                                        className="w-full"
                                    >
                                        Standard Browser Print
                                    </Button>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>

                    {/* Red marks on the cells the last Save/Mail check flagged; amber on Visual Check Qty to fill */}
                    {cellMarksCss && !isGeneratingPDF && <style>{cellMarksCss}</style>}
                    {/* "Are you sure?" popup of the Save and Mail buttons */}
                    <Dialog open={!!confirmAction} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
                        <DialogContent className="sm:max-w-[440px]">
                            <DialogHeader>
                                <DialogTitle>{confirmAction?.kind === 'mail' ? 'Send Daily 5M mail?' : 'Save Daily 5M?'}</DialogTitle>
                            </DialogHeader>
                            <p className="text-sm text-slate-600 py-2">
                                {confirmAction?.kind === 'mail'
                                    ? 'Are you sure you want to send this Daily 5M sheet by mail to the configured supervisors and HODs?'
                                    : 'Are you sure you want to save this Daily 5M sheet?'}
                            </p>
                            <DialogFooter className="gap-2">
                                <Button variant="ghost" onClick={() => setConfirmAction(null)}>Cancel</Button>
                                <Button
                                    onClick={handleConfirmAction}
                                    className={confirmAction?.kind === 'mail' ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-blue-600 hover:bg-blue-700"}
                                >
                                    {confirmAction?.kind === 'mail'
                                        ? <><IconMail className="w-4 h-4 mr-2" /> Yes, Send Mail</>
                                        : <><IconClipboardCheck className="w-4 h-4 mr-2" /> Yes, Save</>}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* Recording / approval-queue tabs. Above the department filters, so an
                approver doesn't have to pick a department of their own to see sheets routed to them. */}
            {canViewApprovalTabs && (
                <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border-2 shadow-sm w-fit print:hidden" role="tablist">
                    {[
                        { key: 'records', label: 'Recording', icon: IconClipboardList },
                        { key: 'pending', label: 'Pending', icon: IconClock, badge: 'bg-amber-100 text-amber-800' },
                        { key: 'approved', label: 'Approved', icon: IconCheck, badge: 'bg-emerald-100 text-emerald-800' },
                        { key: 'rejected', label: 'Rejected', icon: IconX, badge: 'bg-red-100 text-red-800' },
                    ].map(({ key, label, icon: Icon, badge }) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === key}
                            onClick={() => selectTab(key)}
                            className={`flex items-center gap-2 px-4 h-9 rounded-lg text-sm font-semibold transition-colors ${activeTab === key ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                        >
                            <Icon size={16} />
                            {label}
                            {badge && approvalCounts && (
                                <span className={`min-w-[22px] px-1.5 rounded-full text-[11px] font-bold ${activeTab === key ? 'bg-white/25 text-white' : badge}`}>
                                    {approvalCounts[key] ?? 0}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            )}

            {activeTab !== 'records' ? (
                <Daily5MApprovalQueue
                    tab={activeTab}
                    refreshKey={approvalRefreshKey}
                    onOpenRecord={openApprovalRecord}
                    onCounts={setApprovalCounts}
                />
            ) : (<>
            {/* Content Area Switching */}
            <div className="bg-white p-4 rounded-xl border-2 shadow-sm flex flex-wrap items-end gap-6 print:hidden">
                <div className="space-y-2 flex-1 min-w-[200px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">1. Department</Label>
                    <Select value={selectedDepartment} onValueChange={setSelectedDepartment} disabled={isRestricted && assignableDepartments.length === 1}>
                        <SelectTrigger className={isRestricted && assignableDepartments.length === 1 ? "bg-slate-50 cursor-not-allowed h-11" : "h-11"}>
                            <SelectValue placeholder="Select Department" />
                        </SelectTrigger>
                        <SelectContent>
                            {assignableDepartments.map((dept) => (
                                <SelectItem key={String(dept._id || dept.id)} value={String(dept._id || dept.id)}>
                                    {dept.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className={`space-y-2 flex-1 min-w-[200px] transition-all duration-300 ${!selectedDepartment ? 'opacity-40 grayscale pointer-events-none' : 'opacity-100'}`}>
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">2. Section</Label>
                    <Select value={selectedSection} onValueChange={setSelectedSection} disabled={!selectedDepartment || (isRestricted && assignableSections.length === 1)}>
                        <SelectTrigger className={isRestricted && assignableSections.length === 1 ? "bg-slate-50 cursor-not-allowed h-11" : "h-11"}>
                            <SelectValue placeholder="Select Section" />
                        </SelectTrigger>
                        <SelectContent>
                            {assignableSections.map((sec) => (
                                <SelectItem key={String(sec._id || sec.id)} value={String(sec._id || sec.id)}>
                                    {sec.name} {sec.category ? `(${sec.category})` : ''}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-2 flex-1 min-w-[200px]">
                    <Label className="text-xs uppercase font-bold text-slate-500 ml-1">3. Date</Label>
                    <div className="relative">
                        <Input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="h-11 pl-10"
                            max={todayStr}
                        />
                        <IconClipboardList className="absolute left-3 top-3 text-slate-400" size={20} />
                    </div>
                </div>
            </div>

            {!selectedDepartment || !selectedSection ? (
                /* Placeholder Screen */
                <div className="flex flex-col items-center justify-center p-20 bg-white rounded-xl border-2 border-dashed border-slate-200">
                    <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4">
                        <IconFilter className="text-blue-500" size={32} />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Ready to record?</h3>
                    <p className="text-slate-500 mt-2 text-center max-w-sm">
                        Please select a department and section from the filters above to view and create recording sessions.
                    </p>
                </div>
            ) : loadingConfig ? (
                /* State 2: Loading */
                <div className="flex justify-center p-10"><Loader2 className="animate-spin w-10 h-10" /></div>
            ) : (configError || !tableConfig) ? (
                /* State 3: Error */
                <div className="flex flex-col items-center justify-center p-10 space-y-4">
                    <div className="text-red-500 font-semibold">{configError || "Configuration not found."}</div>
                    <Button onClick={() => fetchConfig(selectedDepartment)}>Retry</Button>
                </div>
            ) : showFormList ? (
                /* State 4: Form Selection List */
                <div className="space-y-6">
                    <div className="flex justify-between items-center bg-white p-4 rounded-lg border">
                        <h2 className="text-lg font-semibold text-slate-700">Records for {selectedDeptName} - {selectedSectionName}</h2>
                        <Button onClick={() => setIsAddDialogOpen(true)} className="bg-blue-600 hover:bg-blue-700" disabled={!hasEditPermission}>
                            <IconPlus className="mr-2" /> Add New Form
                        </Button>
                    </div>

                    <div className="bg-white rounded-xl border-2 shadow-sm overflow-hidden">
                        <Table>
                            <TableHeader className="bg-slate-50">
                                <TableRow>
                                    <TableHead className="w-20 font-bold p-4">ID</TableHead>
                                    <TableHead className="font-bold p-4">Form Type</TableHead>
                                    <TableHead className="font-bold p-4">Line</TableHead>
                                    <TableHead className="font-bold p-4">Shift</TableHead>
                                    <TableHead className="font-bold p-4">Created Time</TableHead>
                                    <TableHead className="font-bold p-4">Submitted By</TableHead>
                                    <TableHead className="font-bold p-4 text-center">Status</TableHead>
                                    <TableHead className="font-bold p-4 min-w-[200px]">Rejected Reason</TableHead>
                                    <TableHead className="text-right font-bold p-4">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {todayRecords.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={9} className="h-64 text-center">
                                            <div className="flex flex-col items-center justify-center space-y-3 opacity-60">
                                                <IconClipboardList size={48} className="text-slate-300" />
                                                <div className="font-medium text-lg">No sessions found for this date</div>
                                                <Button onClick={() => setIsAddDialogOpen(true)} variant="outline" size="sm" disabled={!hasEditPermission}>Create First Form</Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    todayRecords.map((record) => (
                                        <TableRow
                                            key={record.id}
                                            className="hover:bg-slate-50 transition-colors cursor-pointer group"
                                            onClick={() => navigate(`${location.pathname}?recordId=${record.id}`)}
                                        >
                                            <TableCell className="font-mono font-bold text-slate-500 p-4">
                                                #{record.id}
                                            </TableCell>
                                            <TableCell className="p-4">
                                                <Badge
                                                    variant="secondary"
                                                    className={`uppercase text-[16px] px-3 py-1 font-bold ${record.formType === 'crimping' ? 'bg-orange-100 text-orange-700 border-orange-200' :
                                                        record.formType === 'src' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                                                            'bg-blue-100 text-blue-700 border-blue-200'
                                                        }`}
                                                >
                                                    {record.formType === 'standard' ? 'Assembly' : record.formType === 'src' ? 'SRC' : 'Cutting & Crimping'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="font-semibold p-4">
                                                {record.line || 'N/A'}
                                            </TableCell>
                                            <TableCell className="p-4">
                                                {record.shift ? (
                                                    <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600">
                                                        {record.shift}
                                                    </span>
                                                ) : 'N/A'}
                                            </TableCell>
                                            <TableCell className="p-4 text-slate-500 font-medium">
                                                {new Date(record.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </TableCell>
                                            <TableCell className="p-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-[16px] font-bold">
                                                        {record.submittedByName?.charAt(0)}
                                                    </div>
                                                    <span className="font-semibold">{record.submittedByName}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="p-4 text-center">
                                                <Badge
                                                    className={`uppercase font-bold px-3 py-1 text-xs shadow-sm ${record.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100' :
                                                        record.status === 'DECLINED' ? 'bg-red-100 text-red-700 border-red-200 hover:bg-red-100' :
                                                            'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                        }`}
                                                >
                                                    {record.status || 'PENDING'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="p-4 max-w-[240px]">
                                                <RejectedReasonsCell rejectedRows={record.rejectedRows} />
                                            </TableCell>
                                            <TableCell className="text-right p-4">
                                                <Button size="sm" variant="ghost" className="text-blue-600 font-bold group-hover:bg-blue-50">
                                                    Open <IconExternalLink size={16} className="ml-2" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen} className="sm:max-w-[425px]">
                        <DialogContent className="">
                            <DialogHeader>
                                <DialogTitle>Create New Recording Session</DialogTitle>
                            </DialogHeader>
                            <div className="grid gap-6 py-4">
                                <div className="space-y-2">
                                    <Label>Form Type</Label>
                                    <div className="grid gap-4">
                                        {(() => {
                                            const section = sections?.find(s => String(s._id || s.id) === String(selectedSection));
                                            const daily5mFormType = section?.daily5mFormType || "";
                                            const allowedTypes = daily5mFormType.split(",").map(t => t.trim()).filter(Boolean);
                                            const sName = (section?.name || "").toLowerCase();

                                            // Strict Logic:
                                            // 1. If Admin: Show everything
                                            // 2. If no section selected: Show everything
                                            // 3. If section has explicit daily5mFormType: Use those
                                            // 4. If section has NO daily5mFormType: Fallback to keyword matching in name
                                            const checkStandard = allowedTypes.includes('standard') || (allowedTypes.length === 0 && !sName.includes("crimping") && !sName.includes("cutting") && !sName.includes("src"));
                                            const checkCrimping = allowedTypes.includes('crimping') || (allowedTypes.length === 0 && (sName.includes("crimping") || sName.includes("cutting")));
                                            const checkSRC = allowedTypes.includes('src') || (allowedTypes.length === 0 && sName.includes("src"));

                                            const visibleCount = [checkStandard, checkCrimping, checkSRC].filter(Boolean).length;

                                            return (
                                                <div className={`grid gap-4 ${visibleCount === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}>
                                                    {/* Assembly Card */}
                                                    {checkStandard && (
                                                        <div
                                                            className={`relative group p-4 rounded-xl border-2 transition-all duration-300 cursor-pointer overflow-hidden ${addDialogType === 'standard'
                                                                ? 'border-blue-500 bg-blue-50/50 ring-4 ring-blue-500/10'
                                                                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                                                }`}
                                                            onClick={() => setAddDialogType('standard')}
                                                        >
                                                            <div className="flex flex-col items-center text-center space-y-2">
                                                                <div className={`p-2 rounded-lg transition-colors ${addDialogType === 'standard' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-500'}`}>
                                                                    <IconLayout2 size={24} />
                                                                </div>
                                                                <div>
                                                                    <div className={`font-bold transition-colors ${addDialogType === 'standard' ? 'text-blue-700' : 'text-slate-700'}`}>Assembly</div>
                                                                    <p className="text-xs text-slate-500 mt-0.5">Regular 5M Sheet</p>
                                                                </div>
                                                            </div>
                                                            {addDialogType === 'standard' && (
                                                                <div className="absolute top-2 right-2">
                                                                    <div className="bg-blue-500 text-white rounded-full p-0.5 shadow-sm">
                                                                        <IconCheck size={12} strokeWidth={3} />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Crimping Card */}
                                                    {checkCrimping && (
                                                        <div
                                                            className={`relative group p-4 rounded-xl border-2 transition-all duration-300 cursor-pointer overflow-hidden ${addDialogType === 'crimping'
                                                                ? 'border-orange-500 bg-orange-50/50 ring-4 ring-orange-500/10'
                                                                : 'border-slate-200 hover:border-orange-300 hover:bg-slate-50'
                                                                }`}
                                                            onClick={() => setAddDialogType('crimping')}
                                                        >
                                                            <div className="flex flex-col items-center text-center space-y-2">
                                                                <div className={`p-2 rounded-lg transition-colors ${addDialogType === 'crimping' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-400 group-hover:bg-orange-100 group-hover:text-orange-500'}`}>
                                                                    <IconScissors size={24} />
                                                                </div>
                                                                <div>
                                                                    <div className={`font-bold transition-colors ${addDialogType === 'crimping' ? 'text-orange-700' : 'text-slate-700'}`}>Cutting & Crimping</div>
                                                                    <p className="text-xs text-slate-500 mt-0.5">Crimping Machine Fix</p>
                                                                </div>
                                                            </div>
                                                            {addDialogType === 'crimping' && (
                                                                <div className="absolute top-2 right-2">
                                                                    <div className="bg-orange-500 text-white rounded-full p-0.5 shadow-sm">
                                                                        <IconCheck size={12} strokeWidth={3} />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* SRC Card */}
                                                    {checkSRC && (
                                                        <div
                                                            className={`relative group p-4 rounded-xl border-2 transition-all duration-300 cursor-pointer overflow-hidden ${addDialogType === 'src'
                                                                ? 'border-emerald-500 bg-emerald-50/50 ring-4 ring-emerald-500/10'
                                                                : 'border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                                                                }`}
                                                            onClick={() => setAddDialogType('src')}
                                                        >
                                                            <div className="flex flex-col items-center text-center space-y-2">
                                                                <div className={`p-2 rounded-lg transition-colors ${addDialogType === 'src' ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400 group-hover:bg-emerald-100 group-hover:text-emerald-500'}`}>
                                                                    <IconCpu size={24} />
                                                                </div>
                                                                <div>
                                                                    <div className={`font-bold transition-colors ${addDialogType === 'src' ? 'text-emerald-700' : 'text-slate-700'}`}>SRC</div>
                                                                    <p className="text-xs text-slate-500 mt-0.5">SRC Machine Fix</p>
                                                                </div>
                                                            </div>
                                                            {addDialogType === 'src' && (
                                                                <div className="absolute top-2 right-2">
                                                                    <div className="bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
                                                                        <IconCheck size={12} strokeWidth={3} />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="create-date">Session Date</Label>
                                    <Input
                                        id="create-date"
                                        type="date"
                                        value={canSelectPastDate ? addDialogDate : todayStr}
                                        onChange={(e) => setAddDialogDate(e.target.value)}
                                        disabled={!canSelectPastDate}
                                        className={canSelectPastDate ? "" : "bg-slate-50"}
                                        min={dateMin}
                                        max={todayStr}
                                    />
                                </div>
                            </div>
                            <DialogFooter>
                                <Button variant="ghost" onClick={() => setIsAddDialogOpen(false)}>Cancel</Button>
                                <Button onClick={handleAddForm} disabled={isAutoCreating}>
                                    {isAutoCreating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <IconPlus className="mr-2 h-4 w-4" />}
                                    Create Session
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            ) : null /* State 5: an open recording sheet — rendered full-screen, portaled below */}
            </>)}

            {/* Full-screen recording sheet — portaled to <body> so it escapes the layout's stacking
                contexts and covers the sidebar and top navbar; Radix dialogs (print, save/mail
                confirmation, admin remark) portal in after it and still sit on top. */}
            {isFullScreenSheet && createPortal(
                <div ref={setFullScreenScrollEl} className="sheet-fullscreen-portal print-visible fixed inset-0 z-50 bg-slate-100 overflow-auto w-screen h-screen animate-in fade-in duration-200 print:static print:w-auto print:h-auto print:overflow-visible print:bg-white">
                    {/* Grows to the widest sheet so the header bar spans the whole horizontal scroll */}
                    <div className="min-w-full w-max min-h-full flex flex-col">
                        <div className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm print:hidden">
                            <div
                                className="sticky left-0"
                                style={{ width: fullScreenViewportWidth || '100vw' }}
                            >
                                {/* Row 1: navigation + recording identity | shortcut hint */}
                                <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                                    <div className="flex items-center gap-4 min-w-0">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="gap-1.5 shrink-0 -ml-2 text-slate-600 hover:text-blue-600 hover:bg-blue-50"
                                            onClick={handleBackToList}
                                        >
                                            <IconArrowLeft size={16} />
                                            {location.state?.fromDashboard ? "Back to Dashboard" : "Back to List"}
                                        </Button>
                                        <div className="h-9 w-px bg-slate-200 shrink-0" />
                                        <div className="flex flex-col gap-1 min-w-0">
                                            <span className="text-sm font-bold text-slate-800 leading-none truncate">
                                                Daily 5M Recording — {selectedDate}
                                            </span>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant="outline" className="uppercase bg-blue-50 text-blue-700 border-blue-200 text-[10px] font-bold px-1.5 py-0">
                                                    {formTypeLabel}
                                                </Badge>
                                                <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200 text-[10px] font-semibold px-1.5 py-0 max-w-[320px] truncate">
                                                    {selectedDeptName} / {selectedSectionName}
                                                </Badge>
                                                {currentRecordId && (
                                                    <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200 text-[10px] font-mono px-1.5 py-0">
                                                        #{currentRecordId}
                                                    </Badge>
                                                )}
                                                <Badge variant="outline" className={cn(
                                                    "uppercase text-[10px] font-bold px-1.5 py-0",
                                                    recordStatus === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                                        recordStatus === 'DECLINED' ? 'bg-red-50 text-red-700 border-red-200' :
                                                            'bg-slate-50 text-slate-600 border-slate-200'
                                                )}>
                                                    {recordStatus || 'PENDING'}
                                                </Badge>
                                                {isReadOnly && (
                                                    <Badge
                                                        variant="outline"
                                                        className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-bold px-1.5 py-0"
                                                        title={viewOnlyAccess ? "This sheet belongs to a department you are not assigned to" : undefined}
                                                    >
                                                        View Only
                                                    </Badge>
                                                )}
                                                {submittedBy && (
                                                    <span className="text-[11px] text-slate-500 font-medium">
                                                        Submitted by <span className="text-blue-600 font-bold">{submittedBy}</span>
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-400 font-medium whitespace-nowrap">
                                        Press <kbd className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-500">Esc</kbd> to close
                                    </div>
                                </div>

                                {/* Row 2: action toolbar — every page-level action lives here in full-screen:
                                    save / submit (or switch to edit) | zoom | export / send / print | layout / people */}
                                <div className="border-t border-slate-200/80 bg-slate-50/80 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                                    {/* Left: save / submit — in view mode (e.g. opened from the dashboard) offer to switch to edit */}
                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                        {isReadOnly ? (
                                            hasEditPermission && !viewOnlyAccess && (
                                                <Button
                                                    onClick={() => {
                                                        const next = new URLSearchParams(searchParams);
                                                        next.delete('mode');
                                                        setSearchParams(next, { state: location.state });
                                                    }}
                                                    className="h-9 bg-blue-600 hover:bg-blue-700"
                                                >
                                                    <IconSettings className="w-4 h-4 mr-2" />
                                                    Switch to Edit
                                                </Button>
                                            )
                                        ) : (
                                            <>
                                                <Button
                                                    onClick={handleSaveClick}
                                                    disabled={loadingConfig || !hasEditPermission || isSavingRecord}
                                                    variant="outline"
                                                    className="h-9 border-blue-200 text-blue-700 hover:bg-blue-50"
                                                >
                                                    <IconClipboardList className="w-4 h-4 mr-2" />
                                                    Save
                                                </Button>
                                                <Button
                                                    onClick={handleMailClick}
                                                    disabled={loadingConfig || !canMail}
                                                    title={canMail ? undefined : "Save the sheet first"}
                                                    className="h-9 bg-blue-600 hover:bg-blue-700"
                                                >
                                                    <IconMail className="w-4 h-4 mr-2" />
                                                    Mail
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                    {/* Middle: sheet zoom */}
                                    <div className="mx-auto">{zoomControl}</div>
                                    {/* Right: export / send / print, then layout & people set apart */}
                                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                                        <Button
                                            variant="outline"
                                            onClick={handleDownloadPDF}
                                            disabled={isGeneratingPDF}
                                            className="h-9 border-green-600 text-green-700 hover:bg-green-50"
                                        >
                                            {isGeneratingPDF ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <IconDownload className="w-4 h-4 mr-2" />}
                                            Export PDF
                                        </Button>
                                        <Button
                                            variant="outline"
                                            onClick={handleDownloadHighResImage}
                                            disabled={isGeneratingPDF}
                                            className="h-9"
                                        >
                                            <IconPhoto className="w-4 h-4 mr-2" />
                                            Export Image
                                        </Button>
                                        {/* Sending needs an email address, so this opens the send / print dialog */}
                                        <Button variant="outline" onClick={() => setIsPrintDialogOpen(true)} className="h-9 border-blue-200 text-blue-700 hover:bg-blue-50">
                                            <IconMail className="w-4 h-4 mr-2" /> Send PDF
                                        </Button>
                                        <Button variant="outline" onClick={() => window.print()} className="h-9">
                                            <IconPrinter className="w-4 h-4 mr-2" /> Print
                                        </Button>
                                        {!viewOnlyAccess && (
                                            <>
                                                <div className="h-7 w-px bg-slate-200 mx-1" />
                                                {canEditLayout5M && (
                                                    <Button
                                                        variant="outline"
                                                        onClick={openLayoutEditor}
                                                        disabled={loadingConfig}
                                                        className="h-9"
                                                    >
                                                        <IconSettings className="w-4 h-4 mr-2" />
                                                        Edit Layout & Revision
                                                    </Button>
                                                )}
                                                <Button variant="outline" onClick={() => setIsManagePeopleOpen(true)} className="h-9">
                                                    <IconPlus className="w-4 h-4 mr-2" />
                                                    Manage People
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 sm:p-6 pb-20 print:p-0">
                            <Card className="w-max min-w-full print:shadow-none print:border-none">
                                <CardContent className="p-0 sm:p-4 print:p-0">
                                    {/* On-screen zoom wraps (not on) the PDF-capture element; exports reset it to 100% */}
                                    <div ref={sheetZoomRef} className="print:![zoom:1]" style={{ zoom: sheetZoom }}>
                                        {/* Table Container for PDF Capture */}
                                        <div ref={tableRef} data-pdf-content="true" className="w-full">
                                            {renderRecordingTable(isReadOnly)}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Admin Remark Dialog — required when editing an approved session */}
            <Dialog open={isAdminRemarkDialogOpen} onOpenChange={(open) => {
                if (!open) { pendingSaveParams?.options?.onAbort?.('admin remark cancelled.'); setIsAdminRemarkDialogOpen(false); setPendingSaveParams(null); setAdminRemarkText(''); }
            }}>
                <DialogContent className="sm:max-w-[480px]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-amber-700">
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-100 text-amber-600 text-sm font-bold">!</span>
                            Editing Approved or Locked Rows
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <p className="text-sm text-slate-600">
                            This sheet or row has already been <span className="font-semibold text-green-700">Approved</span>, submitted, or locked after its 3rd Dimension Check. Please provide a remark explaining what you changed and why. This will be logged for audit purposes.
                        </p>
                        <div className="space-y-2">
                            <Label htmlFor="admin-remark-input" className="text-sm font-semibold text-slate-700">
                                Remark <span className="text-red-500">*</span>
                            </Label>
                            <Textarea
                                id="admin-remark-input"
                                placeholder="e.g. Corrected operator name in row 3 — entry was misspelled during original recording."
                                value={adminRemarkText}
                                onChange={(e) => setAdminRemarkText(e.target.value)}
                                rows={4}
                                maxLength={500}
                                className="resize-none text-sm"
                            />
                            <p className={`text-xs text-right ${adminRemarkText.length > 450 ? 'text-amber-600 font-medium' : 'text-slate-400'}`}>
                                {adminRemarkText.length}/500
                            </p>
                        </div>
                        {adminRemarkText.trim().length > 0 && adminRemarkText.trim().length < 10 && (
                            <p className="text-xs text-red-500">Remark must be at least 10 characters.</p>
                        )}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="ghost"
                            onClick={() => { pendingSaveParams?.options?.onAbort?.('admin remark cancelled.'); setIsAdminRemarkDialogOpen(false); setPendingSaveParams(null); setAdminRemarkText(''); }}
                        >
                            Cancel
                        </Button>
                        <Button
                            disabled={adminRemarkText.trim().length < 10}
                            className="bg-amber-600 hover:bg-amber-700 text-white"
                            onClick={() => {
                                if (!pendingSaveParams) return;
                                const { currentData, options } = pendingSaveParams;
                                setIsAdminRemarkDialogOpen(false);
                                setPendingSaveParams(null);
                                handleSaveRecord(currentData, { ...options, adminRemarks: adminRemarkText.trim() });
                                setAdminRemarkText('');
                            }}
                        >
                            Save with Remark
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <RejectReasonDialog
                rowIndex={rejectTargetRow}
                onConfirm={handleConfirmReject}
                onCancel={() => setRejectTargetRow(null)}
            />
        </div>
    );
};

export default Daily5MRecording;
