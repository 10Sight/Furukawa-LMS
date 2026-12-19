import axiosBaseQuery from "@/services/requests/axiosBaseQuery.js";
import { createApi } from "@reduxjs/toolkit/query/react";

// Units (plants). Everything except getUnitOptions is SuperAdmin-only on the server.
export const unitApi = createApi({
    reducerPath: "unitApi",
    baseQuery: axiosBaseQuery,
    tagTypes: ["Unit", "UnitOptions"],
    // Unit data changes rarely; keep it cached for 5 minutes once nothing uses it.
    keepUnusedDataFor: 300,
    endpoints: (builder) => ({
        getUnits: builder.query({
            query: () => ({ url: "/api/units", method: "GET" }),
            providesTags: ["Unit"],
        }),
        getUnitOptions: builder.query({
            query: () => ({ url: "/api/units/options", method: "GET" }),
            providesTags: ["UnitOptions"],
        }),
        getUnit: builder.query({
            query: (id) => ({ url: `/api/units/${id}`, method: "GET" }),
            providesTags: (result, error, id) => [{ type: "Unit", id }],
        }),
        createUnit: builder.mutation({
            query: (data) => ({ url: "/api/units", method: "POST", data }),
            invalidatesTags: ["Unit", "UnitOptions"],
        }),
        updateUnit: builder.mutation({
            query: ({ id, ...data }) => ({ url: `/api/units/${id}`, method: "PATCH", data }),
            invalidatesTags: ["Unit", "UnitOptions"],
        }),
        setUnitStatus: builder.mutation({
            query: ({ id, isActive }) => ({ url: `/api/units/${id}/status`, method: "PATCH", data: { isActive } }),
            invalidatesTags: ["Unit", "UnitOptions"],
        }),
        deleteUnit: builder.mutation({
            query: (id) => ({ url: `/api/units/${id}`, method: "DELETE" }),
            invalidatesTags: ["Unit", "UnitOptions"],
        }),
        previewDepartmentMove: builder.mutation({
            query: ({ unitId, departmentId }) => ({ url: `/api/units/${unitId}/departments/${departmentId}/move?dryRun=true`, method: "POST" }),
        }),
        moveDepartment: builder.mutation({
            query: ({ unitId, departmentId }) => ({ url: `/api/units/${unitId}/departments/${departmentId}/move`, method: "POST" }),
            invalidatesTags: ["Unit"],
        }),
        transferUser: builder.mutation({
            query: ({ unitId, userId }) => ({ url: `/api/units/${unitId}/users/${userId}`, method: "PATCH" }),
            invalidatesTags: ["Unit"],
        }),
    }),
});

export const {
    useGetUnitsQuery,
    useGetUnitOptionsQuery,
    useGetUnitQuery,
    useCreateUnitMutation,
    useUpdateUnitMutation,
    useSetUnitStatusMutation,
    useDeleteUnitMutation,
    usePreviewDepartmentMoveMutation,
    useMoveDepartmentMutation,
    useTransferUserMutation,
} = unitApi;
