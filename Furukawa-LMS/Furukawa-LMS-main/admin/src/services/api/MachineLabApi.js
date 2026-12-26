import axiosBaseQuery from "@/services/requests/axiosBaseQuery.js";
import { createApi } from "@reduxjs/toolkit/query/react";

const BASE = "/api/requisition/machine-lab";
const SHEET_PATHS = {
    "General Test Requisition": "general-tests",
    "Event Test Requisition": "event-tests",
};

// Ids are used in page addresses and <select> values, which are text
const toFolder = (folder) => ({ ...folder, id: String(folder.id) });
const toMachine = (machine) => ({ ...machine, id: String(machine.id), folderId: String(machine.folderId) });

/** QA-LAB Machine Lab: folders, machines and their time slot bookings. */
export const machineLabApi = createApi({
    reducerPath: "machineLabApi",
    baseQuery: axiosBaseQuery,
    tagTypes: ["Folder", "Machine", "Booking"],
    endpoints: (builder) => ({
        getMachineFolders: builder.query({
            query: () => ({ url: `${BASE}/folders`, method: "GET" }),
            transformResponse: (response) => response.data.map(toFolder),
            providesTags: ["Folder"],
        }),
        createMachineFolder: builder.mutation({
            query: (data) => ({ url: `${BASE}/folders`, method: "POST", data }),
            transformResponse: (response) => toFolder(response.data),
            invalidatesTags: ["Folder"],
        }),
        updateMachineFolder: builder.mutation({
            query: ({ id, ...data }) => ({ url: `${BASE}/folders/${id}`, method: "PUT", data }),
            transformResponse: (response) => toFolder(response.data),
            invalidatesTags: ["Folder", "Machine"],
        }),
        deleteMachineFolder: builder.mutation({
            query: (id) => ({ url: `${BASE}/folders/${id}`, method: "DELETE" }),
            invalidatesTags: ["Folder"],
        }),
        // Machines of every unit the user may see
        getLabMachines: builder.query({
            query: () => ({ url: `${BASE}/machines`, method: "GET" }),
            transformResponse: (response) => response.data.map(toMachine),
            providesTags: ["Machine"],
        }),
        createLabMachine: builder.mutation({
            query: (data) => ({ url: `${BASE}/machines`, method: "POST", data }),
            transformResponse: (response) => toMachine(response.data),
            invalidatesTags: ["Machine"],
        }),
        updateLabMachine: builder.mutation({
            query: ({ id, ...data }) => ({ url: `${BASE}/machines/${id}`, method: "PUT", data }),
            transformResponse: (response) => toMachine(response.data),
            invalidatesTags: ["Machine"],
        }),
        deleteLabMachine: builder.mutation({
            query: (id) => ({ url: `${BASE}/machines/${id}`, method: "DELETE" }),
            invalidatesTags: ["Machine"],
        }),
        getMachineAvailability: builder.query({
            query: ({ machineId, from, to }) => ({
                url: `${BASE}/machines/${machineId}/availability`,
                method: "GET",
                params: { from, to },
            }),
            transformResponse: (response) => response.data,
            providesTags: ["Booking"],
        }),
        getMachineLog: builder.query({
            query: ({ machineId, ...params }) => ({ url: `${BASE}/machines/${machineId}/log`, method: "GET", params }),
            transformResponse: (response) => response.data,
            providesTags: ["Booking"],
        }),
        getRequisitionBookings: builder.query({
            query: ({ requisitionId, requisitionType }) => ({
                url: `${BASE}/bookings`,
                method: "GET",
                params: { requisitionId, requisitionType },
            }),
            transformResponse: (response) => response.data,
            providesTags: ["Booking"],
        }),
        bookMachine: builder.mutation({
            query: ({ machineId, ...data }) => ({ url: `${BASE}/machines/${machineId}/bookings`, method: "POST", data }),
            transformResponse: (response) => response.data,
            // Also after an error, because it can mean that someone else booked the slot
            invalidatesTags: ["Booking"],
        }),
        cancelMachineBookings: builder.mutation({
            query: ({ machineId, ...data }) => ({ url: `${BASE}/machines/${machineId}/bookings/cancel`, method: "POST", data }),
            transformResponse: (response) => response.data,
            invalidatesTags: ["Booking"],
        }),
        setBookingCompleted: builder.mutation({
            query: ({ id, completed }) => ({ url: `${BASE}/bookings/${id}/${completed ? "complete" : "reopen"}`, method: "PATCH" }),
            invalidatesTags: ["Booking"],
        }),
        // Keeps a booked machine in the sheet, also when the sheet is closed without Submit
        addRowMachine: builder.mutation({
            query: ({ requisitionId, requisitionType, sNo, machineName }) => ({
                url: `/api/requisition/${SHEET_PATHS[requisitionType]}/${encodeURIComponent(requisitionId)}/rows/${sNo}/machine`,
                method: "PATCH",
                data: { machineName },
            }),
        }),
    }),
});

export const {
    useGetMachineFoldersQuery,
    useCreateMachineFolderMutation,
    useUpdateMachineFolderMutation,
    useDeleteMachineFolderMutation,
    useGetLabMachinesQuery,
    useCreateLabMachineMutation,
    useUpdateLabMachineMutation,
    useDeleteLabMachineMutation,
    useGetMachineAvailabilityQuery,
    useGetMachineLogQuery,
    useGetRequisitionBookingsQuery,
    useBookMachineMutation,
    useCancelMachineBookingsMutation,
    useSetBookingCompletedMutation,
    useAddRowMachineMutation,
} = machineLabApi;
