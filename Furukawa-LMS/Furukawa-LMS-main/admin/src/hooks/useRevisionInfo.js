import { useState, useEffect, useRef } from 'react';
import axiosInstance from "@/services/requests/axiosInstance.js";

// Fetches the live docNo/revNo/issueDate/revDate for a form from the Revision Table
// (revision_records, keyed by sheetKey), optionally scoped to a department
// and/or section — resolves to the most specific match (department+section ->
// department-only -> global default). Falls back to whatever the caller
// passes in — the form's own previously-hardcoded values — while loading or
// if nothing is unreachable, so nothing ever renders blank or broken.
export default function useRevisionInfo(sheetKey, fallback, { departmentId, sectionId } = {}) {
    const [info, setInfo] = useState(fallback);
    // Callers usually pass the fallback inline, so it's read through a ref rather than
    // listed as an effect dependency (which would refetch on every render).
    const fallbackRef = useRef(fallback);
    fallbackRef.current = fallback;

    useEffect(() => {
        let active = true;
        const params = {};
        if (departmentId) params.departmentId = departmentId;
        if (sectionId) params.sectionId = sectionId;

        axiosInstance.get(`/api/revision-records/sheet/${sheetKey}`, { params })
            .then((res) => {
                if (!active || !res.data?.success) return;
                const record = res.data.data || {};
                // Only override fields the Revision Table actually has a value for —
                // an unset (null) field there must never blank out a good fallback.
                // Merged onto the fallback, not the previous result, so switching to a
                // department whose record lacks a field never keeps the last department's value.
                setInfo({
                    ...fallbackRef.current,
                    ...(record.docNo ? { docNo: record.docNo } : {}),
                    ...(record.revNo ? { revNo: record.revNo } : {}),
                    ...(record.issueDate ? { issueDate: record.issueDate } : {}),
                    ...(record.revDate ? { revDate: record.revDate } : {}),
                });
            })
            .catch(() => { /* keep fallback */ });
        return () => { active = false; };
    }, [sheetKey, departmentId, sectionId]);

    return info;
}
