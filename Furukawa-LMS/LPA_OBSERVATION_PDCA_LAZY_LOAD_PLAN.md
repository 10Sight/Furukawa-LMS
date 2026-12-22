# LPA Observation PDCA – Lazy-Loading Implementation Plan

> **Status:** Pending Review & Approval (No source code modified yet)

---

## 1. Root Cause Analysis

Currently, opening the LPA module and the **LPA Observation PDCA** tab is slow because:
1. **Eager Fetch on `LpaPage` Mount:** In [LpaPage.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/LpaPage.jsx) (lines 216–218), `loadBackendPdcaSheets()` runs on mount (even before the user visits the `pdca` tab or opens any sheet) and calls `pdcaApi.getRecords({ plant: currentUnit, lpaOnly: true, omitImages: true, limit: 50 })`.
2. **Heavy `sheetData` Parsing on List Endpoint:** In [pdca.model.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/models/pdca/pdca.model.js) (`PDCAModel.findAll`, lines 403–485), even when `omitImages: true` is passed, the backend queries `pdca_sheets.sheetData` for all matching records, JSON-parses every sheet's rows, strips images, and returns all row arrays in the list payload.
3. **Preloaded Rows vs. On-Open Loading:** [LpaObservationPdcaView.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/shared/LpaObservationPdcaView.jsx) displays the sheet list from `visiblePdcaSheets`, while `handleOpenSpecificPdcaSheet` in `LpaPage.jsx` expects `sheetItem.sheet` to already be populated instead of opening the sheet first and loading its full data afterward.

---

## 2. Files Requiring Changes

| File | Purpose |
|---|---|
| [pdca.model.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/models/pdca/pdca.model.js) | Add `metadataOnly` option to `PDCAModel.findAll` so list queries return sheet metadata without querying, parsing, or returning `pdca_sheets.sheetData` rows. |
| [pdca.controller.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/controllers/pdca/pdca.controller.js) (or the PDCA controller handling `GET /api/pdca`) | Pass `req.query.metadataOnly === 'true'` through to `PDCAModel.findAll`. |
| [LpaPage.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/LpaPage.jsx) | 1. Fetch only lightweight metadata (`metadataOnly: true`) for the **LPA Observation PDCA** list (and only when needed for the PDCA tab / deep link, not preloading sheet row data).<br>2. In `handleOpenSpecificPdcaSheet(sheetItem)`, open the sheet UI immediately and load the full sheet data (`pdcaApi.getSheet(sheetItem.id)` / `pdcaApi.getRecord(sheetItem.id)`) **after** opening the sheet. |
| [LpaObservationPdcaView.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/shared/LpaObservationPdcaView.jsx) | Render the **LPA Observation Sheet** list rows cleanly using lightweight metadata (without requiring preloaded `sheetData`), and show a clean fallback/summary when `sheetData` has not been loaded yet. |

---

## 3. Detailed Implementation Steps

### 3.1 Backend: Lightweight Metadata Mode (`metadataOnly`)
- In `PDCAModel.findAll({ plant, scope, search, lpaOnly = false, omitImages = false, metadataOnly = false, page = 1, limit = 100 })`:
  - When `metadataOnly === true`:
    - Skip the `LEFT JOIN pdca_sheets` / `SELECT pdcaRecordId, sheetData` query entirely.
    - Return only record metadata (`id`, `recordId`, `topic`, `description`, `plant`, `department`, `section`, `scope`, `date`, `createdBy`, `createdById`, `createdAt`, `updatedAt`, `lpaSource`, etc.) with `sheetData: null` (and in the local JSON store fallback, omit `sheetData` as well).
- In the PDCA controller's `getRecords` handler:
  - Forward `metadataOnly: req.query.metadataOnly === 'true'` to `PDCAModel.findAll`.
- **No database schema changes** are required, and existing `omitImages` / full `findAll` callers remain untouched.

### 3.2 Frontend List (`LpaPage.jsx` & `LpaObservationPdcaView.jsx`)
- **Do not preload sheet data:**
  - Update `loadBackendPdcaSheets()` in `LpaPage.jsx` to pass `metadataOnly: true` instead of loading `sheetData` rows, and only trigger it when `activeSubTab === 'pdca'` (or when a `viewPdcaSheetId` URL param is present), rather than on every initial `LpaPage` mount.
- **Show the sheet properly in the table:**
  - In `LpaObservationPdcaView.jsx`, keep the exact table columns (`S.NO.`, `Worksheet`, `Unit`, `department`, `Observations`, `Status`, `Actions`).
  - If `sh.sheet?.rows` or `localStorage` cache is not yet loaded, display the sheet row properly with a lightweight placeholder (e.g., `"Click Open to load observations"` / `0` counts or cached summary if available) rather than blocking or fetching `sheetData` upfront.

### 3.3 On-Open Data Loading (`LpaPage.jsx`)
- When the user clicks **Open** (or the sheet title) on an **LPA Observation PDCA** sheet:
  1. `handleOpenSpecificPdcaSheet(sheetItem)` **immediately** opens the sheet (`setCustomPdcaTopic(...)` + `setIsPdcaSheetOpen(true)`) using the lightweight metadata (and any cached `localStorage` snapshot if present, or an empty/template shell).
  2. Immediately **after** opening (`isPdcaSheetOpen === true`), trigger an async fetch via `pdcaApi.getSheet(sheetItem.id)` (or `pdcaApi.getRecord(sheetItem.id)`) with a non-blocking loading banner/indicator while the sheet's rows & images load.
  3. Once the response arrives, update `customPdcaTopic` with the fetched `sheet` data (and update `initialSnapshotRef.current` + `localStorage` cache) so the opened `PDCASheet` displays the full data seamlessly.
  4. Guard against stale responses if the user clicks **Back** or opens a different sheet before the request finishes.

---

## 4. Preservation of Existing Functionality & Rules

- No changes to LPA audit sheets, scoring, templates, or uploads.
- No changes to PDCA permissions (`canAccessPdcaTab`, `canCreatePdca`, `canEditPdcaSheet`, `canDeletePdcaSheet`).
- No changes to Create PDCA, Delete PDCA, Save PDCA (`handleSavePDCA`), Send Mail, or `PDCASheet` edit-lock/revision rules.
- No changes to non-LPA PDCA pages.

---

## 5. Verification Plan

1. Open **LPA Page** → confirm no heavy `pdca_sheets` `sheetData` payload is fetched on initial load.
2. Switch to **LPA Observation PDCA** → confirm the **LPA Observation Sheet** list renders immediately with proper columns and **Open** button.
3. Click **Open** on an **LPA Observation Sheet** → confirm the sheet opens immediately and loads its rows/data right after opening.
4. Verify editing, saving, and navigating back still work without regressions, and run `npm run build` in `admin`.
