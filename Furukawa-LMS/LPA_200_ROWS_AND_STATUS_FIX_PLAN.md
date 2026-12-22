# LPA Observation PDCA Sheet – 200-Row Lazy Load & Status Calculation Fix Plan

> **Status:** Pending Review & Approval (No source code modified yet)

---

## 1. Requirements & Analysis

1. **Preserve Both Pages' Data (Assembly & C&C):**
   - Keep all sheets and data visible on both **Assembly** and **C&C** pages in the LPA Page.
2. **Load Only 200 Rows Initially on Sheet Open, Load Remaining on "Done Rows Hidden" Click:**
   - Currently, opening `Assembly - LPA Observation (PDCA)` fetches and renders all 825+ rows (including `Done` rows and their images) at once, causing slow load times.
   - **New behavior:**
     - Show the sheet on the LPA Page immediately.
     - When the user opens the **LPA Observation PDCA Sheet** (`PDCASheet.jsx`), load **only 200 rows** initially (`excludeDone=true&limit=200`, prioritizing active/non-Done rows) along with `totalRows` and `doneCount` metadata.
     - When the user clicks the **Done Rows Hidden** toggle on the navbar (`showDoneRows` -> `true`), load the remaining rows (`pdcaApi.getSheet(topic.id)` without `limit` / `excludeDone`) and display them smoothly.
     - **Data Safety on Save:** If the user saves while only the initial 200 rows are loaded, merge the edited rows by `rowId` with the full server rows before saving so no unloaded `Done` rows are ever overwritten or lost.
3. **Fix Status Column Calculations on LPA Page Table (`LpaObservationPdcaView.jsx`):**
   - In the screenshot, the `Status` column shows `In-progress` with a missing/clipped count badge and inflated/mismatched totals (`Done 808`, `Delay 4`, `Not-Started 1` vs `825 total rows`).
   - Fix both:
     - **Layout/Visibility:** Ensure the `In-progress`, `Done`, `Delay`, and `Not-Started` badges in `LpaObservationPdcaView.jsx` never clip their count numbers (widen/wrap the Status column cleanly).
     - **Calculation Accuracy:** Align `getPDCASheetStatusSummary` / `LpaObservationPdcaView.jsx` so active row filtering (`isActivePDCARow`) and status classification (`In-progress`, `Done`, `Delay`, `Not-Started`) match the sheet's actual rows without double-counting or stale `localStorage` overrides.

---

## 2. Files Requiring Changes

| File | Purpose |
|---|---|
| [pdca.controllers.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/controllers/pdca/pdca.controllers.js) & [pdca.model.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/server/models/pdca/pdca.model.js) | Support optional `limit` and `excludeDone` query parameters on `GET /api/v1/pdca/:id/sheet` to return up to 200 non-Done rows + `totalRows` / `doneCount` metadata on initial open, while returning the full sheet when omitted. |
| [pdcaApi.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/services/api/pdcaApi.js) | Allow `pdcaApi.getSheet(id, params)` to pass `limit` and `excludeDone` query parameters. |
| [PDCASheet.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/components/pdca/PDCASheet.jsx) | Load only 200 rows (`limit: 200, excludeDone: true`) on initial open; fetch all remaining rows when the user clicks **Done Rows Hidden** (`showDoneRows` toggled on); safely merge rows before saving if all rows haven't been loaded yet. |
| [LpaObservationPdcaView.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/lpa/shared/LpaObservationPdcaView.jsx) & [pdcaConstants.js](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/pdca/data/pdcaConstants.js) | Fix Status column badge layout (prevent clipping of `In-progress` count) and ensure Status counts accurately reflect the sheet's active rows. |

---

## 3. Detailed Implementation Steps

1. **Backend 200-Row Slice Support (`pdca.controllers.js`, `pdca.model.js`):**
   - In `getPDCASheet`, read `limit` and `excludeDone` from `req.query`.
   - When `excludeDone === 'true'` and `limit > 0`, filter out `Done` rows (preserving each row's original `sNo` / `rowId`), slice to `limit` (200), and include `{ totalRows, doneCount, isPartial: true }` in the response.
   - When `excludeDone` / `limit` are omitted (e.g., when clicking **Done Rows Hidden**), return the full sheet as usual.
2. **Frontend 200-Row Initial Open & Lazy Done-Row Load (`pdcaApi.js`, `PDCASheet.jsx`):**
   - On mount of `PDCASheet` (when `!showDoneRows`), call `pdcaApi.getSheet(topic.id, { limit: 200, excludeDone: true })`.
   - Store `serverDoneCount` so the navbar button accurately displays `Done Rows Hidden (<serverDoneCount>)`.
   - When the user clicks **Done Rows Hidden** (`setShowDoneRows(true)`), trigger `pdcaApi.getSheet(topic.id)` (full load) if `hasLoadedFullSheetRef.current` is `false`, showing a non-blocking `"Loading remaining rows..."` indicator while hydrating.
   - In `saveSheet`, if `!hasLoadedFullSheetRef.current`, fetch the full sheet first and merge edited rows by `rowId` so unloaded `Done` rows are preserved.
3. **Fix Status Column Calculation & Display (`LpaObservationPdcaView.jsx`, `pdcaConstants.js`):**
   - Ensure `LpaObservationPdcaView.jsx` gives the `Status` column enough width (`min-w-[210px]`) and uses consistent status counting so `In-progress`, `Done`, `Delay`, and `Not-Started` counts all display accurately without clipping or stale `localStorage` mismatches.

---

## 4. Verification Plan
1. Open **LPA Page** → verify both **Assembly** and **C&C** pages display all sheets and accurate **Status** counts (all 4 badges visible and matching the sheet's rows).
2. Click **Open** on **Assembly - LPA Observation (PDCA)** → verify only 200 non-Done rows load initially and the sheet opens smoothly.
3. Click **Done Rows Hidden** on the navbar → verify the remaining `Done` rows load and display properly.
4. Run `npm run build` in `admin` and `node --check` on modified server files.
