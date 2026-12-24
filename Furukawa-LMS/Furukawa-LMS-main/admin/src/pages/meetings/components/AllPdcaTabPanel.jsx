import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/common/ui/card.jsx";
import { IconClipboardList } from "@tabler/icons-react";

// The "All PDCA" tab of a department in Daily Meeting. Placeholder for now: the consolidated
// PDCA content goes in the CardContent below. DailyMeeting also passes departmentId and
// isPreview (true for admins) for that content to use.
// The tab's switch only controls visibility; any data loaded here must be served by an
// endpoint that checks the user's permission itself.
export default function AllPdcaTabPanel({ departmentName }) {
    return (
        <Card className="border-slate-200/70 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-100 bg-white">
                <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-lg font-bold text-slate-800">All PDCA</CardTitle>
                    {departmentName && (
                        <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">{departmentName}</span>
                    )}
                </div>
                <CardDescription>Consolidated PDCA tracking and action items for this department.</CardDescription>
            </CardHeader>
            <CardContent className="bg-white">
                <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="p-4 bg-slate-50 rounded-full mb-3">
                        <IconClipboardList className="w-8 h-8 text-slate-400" />
                    </div>
                    <h4 className="text-sm font-semibold text-slate-700">Content coming soon</h4>
                    <p className="text-xs text-slate-500 max-w-xs mt-1">
                        The All PDCA workspace is enabled for this department.
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
