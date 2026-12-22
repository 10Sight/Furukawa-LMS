# LPA Observation PDCA Sheet – Immediate Display & Deferred Loading Plan

> **Status:** Pending Review & Approval (No source code modified yet)

---

## 1. Problem Analysis

Currently, when a user opens the **LPA Page** (`LpaPage.jsx`), the **LPA Observation Sheet** (rendered via `LpaObservationPdcaView.jsx` / `LpaAssemblyPdcaPage.jsx` / `LpaCcPdcaPage.jsx`) experiences noticeable load delay because:

1. **Heavy Data Fetch on LPA Page Mount:**
   - [LpaPage.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/LpaPage.jsx) immediately calls `loadBackendPdcaSheets()` -> `pdcaApi.getRecords({ plant, lpaOnly: true, omitImages: true, limit: 50 })`.
   - The backend [pdca.model.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/models/pdca/pdca.model.js) (`formatRecord`) parses full `sheetData` JSON (all rows) for every matching PDCA record and sends those row arrays over the network, even though the LPA Page only displays the sheet list table.
2. **Skeleton / Empty State Delay:**
   - In [LpaObservationPdcaView.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/shared/LpaObservationPdcaView.jsx), when `visiblePdcaSheets` is empty while `isPdcaLoading` is `true`, a loading skeleton is shown instead of showing the **LPA Observation Sheet** immediately.
   - For every visible sheet, `LpaObservationPdcaView` synchronously runs `resolvePDCASheetRows` and `getPDCASheetStatusSummary` across all rows on every render.
3. **Eager Sheet Data Handling on Open:**
   - When the user opens a sheet via `handleOpenSpecificPdcaSheet`, [PDCASheet.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/components/pdca/PDCASheet.jsx) already hydrates from `pdcaApi.getSheet(topic.id)` on mount, so pre-loading all `sheet.rows` on the LPA Page list view is unnecessary.

---

## 2. Files Requiring Changes

| File | Purpose |
|---|---|
| [LpaPage.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/LpaPage.jsx) | Show the LPA Observation PDCA sheet entry immediately on page open; request lightweight metadata-only list (`summaryOnly: true` / `omitSheetData: true`) without heavy `sheet.rows`; open `PDCASheet` immediately on click without waiting for row data. |
| [LpaObservationPdcaView.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/shared/LpaObservationPdcaView.jsx) | Remove blocking skeleton delay when default/cached sheet can be shown immediately; read pre-computed lightweight summary counts (`statusSummary`, `activeCount`, `totalRows`) when `sheet.rows` is not yet loaded. |
| [PDCASheet.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/components/pdca/PDCASheet.jsx) | Render the sheet UI immediately on open with lightweight placeholder/cached rows, then fetch and hydrate full sheet data (`pdcaApi.getSheet(topic.id)`) in the background after opening (showing a non-blocking status indicator in the header while hydrating). |
| [pdca.controller.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/controllers/pdca/pdca.controller.js) & [pdca.model.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/models/pdca/pdca.model.js) | Add backward-compatible `summaryOnly=true` support on `getRecords` so LPA Page list requests return only sheet metadata + lightweight row/status counts instead of full `sheet.rows` payloads. |

---

## 3. Detailed Implementation Steps

### 3.1 Immediate Sheet Display on LPA Page (`LpaPage.jsx` & `LpaObservationPdcaView.jsx`)
1. **Instant Initial Sheet List:**
   - Ensure `allPdcaSheets` always has the unit/section's cached list or default **LPA Observation Sheet** metadata immediately available on mount (never blocked by `isPdcaLoading`).
   - Do **not** load full `sheet.rows` on LPA Page mount.
2. **Lightweight List Refresh:**
   - Update `loadBackendPdcaSheets()` in `LpaPage.jsx` to pass `summaryOnly: true` (alongside `lpaOnly: true, omitImages: true`), fetching only metadata (`id`, `topic`, `date`, `plant`, `department`, `section`, `createdBy`, `createdAt`) and pre-computed `rowSummary` (`totalRows`, `activeCount`, `statusSummary`).
   - Update `LpaObservationPdcaView.jsx` to use `sh.rowSummary` directly when `sh.sheet?.rows` is omitted, avoiding heavy `resolvePDCASheetRows` / `getPDCASheetStatusSummary` work on the LPA Page.

### 3.2 Load Data After Opening the Sheet (`LpaPage.jsx` & `PDCASheet.jsx`)
1. **Instant Open in `handleOpenSpecificPdcaSheet`:**
   - When the user clicks the sheet title or **Open**, immediately call `setCustomPdcaTopic(...)` and `setIsPdcaSheetOpen(true)` using localStorage cache (`lpa_pdca_saved_<id>`) if present, or a lightweight blank template (`sheetData` with `rows` placeholder), so `PDCASheet` renders **immediately** with zero network wait.
2. **Deferred Hydration Inside `PDCASheet.jsx`:**
   - On mount of `PDCASheet`, show a non-blocking `"Loading data..."` badge in the toolbar while `pdcaApi.getSheet(topic.id)` fetches the full rows, images, and `headerInfo` in the background.
   - Once `pdcaApi.getSheet(topic.id)` resolves, hydrate `headerInfo` and `rows` using `startTransition` (and update `localStorage` cache if within size limits), preserving any edits if the user has already started typing.

### 3.3 Backend Lightweight Summary Option (`pdca.controller.js` / `pdca.model.js`)
- When `req.query.summaryOnly === 'true'` in `getRecords`:
  - Compute lightweight `rowSummary` (`totalRows`, `activeCount`, `statusSummary`) on the server from `sheetData` (or skip returning `sheet.rows`), returning `sheet: { headerInfo, rows: [] }` and `rowSummary` so the response payload is tiny and fast.
  - All other callers (without `summaryOnly=true`) continue to receive the exact existing response format with zero behavioral changes.

---

## 4. Restrictions & Preservation
- Do **not** modify any existing LPA Check Sheet (`AssemblySheet`, `CcSheet`), permissions, approval/mail workflows, date filters, or PDCA business rules.
- Preserve `localStorage` caching, `RecycleBinModal`, `CreateLpaModal`, and `LpaGraphPage` behavior.

---

## 5. Verification Plan
1. Open the **LPA Page** and verify the **LPA Observation Sheet** row renders immediately with no loading delay.
2. Verify Network tab on LPA Page mount shows no full `sheet.rows` payload being downloaded for the list.
3. Click **Open** on the **LPA Observation Sheet** and verify the sheet UI opens immediately, then populates with backend rows/images via `pdcaApi.getSheet(topic.id)`.
4. Run `npm run build` in `admin` to verify zero build/syntax errors.
