# PDCA Sheet – One-Click Back Button Fix Plan (Updated)

> **Status:** Pending Review & Approval (No source code modified yet)

---

## 1. Root Cause Analysis

Even after removing `requireConfirmationReasonBeforeContinuing()` from `handleBack`, clicking **Back** on the PDCA Sheet navbar can still require multiple clicks because of:

1. **Aggressive `useEffect([rows, headerInfo])` Dirty Tracking (`PDCASheet.jsx` lines 1775–1815):**
   - Any non-user state update to `rows` or `headerInfo` (such as metadata hydration, row normalization, or `startTransition` commits) triggers `isDirtyRef.current = true` and `userHasEditedRef.current = true` synchronously, causing `hasUnsavedChanges()` to return `true` when the user never edited anything.
2. **Duplicate `fme-cms-sheet-closed` Messages & History Stacking (`PDCASheetPage.jsx` & `FmeDashboardPage.jsx`):**
   - `PDCASheetPage.jsx` posts `fme-cms-sheet-closed` inside `onBack` **and** again inside its `useEffect` unmount cleanup, while `FmeDashboardPage.jsx` navigates with `{ replace: false }`.
3. **Event Propagation / Focus Interception on Navbar Back Button (`PDCASheet.jsx` line 6553):**
   - If an active cell editor (`onBlur`) or sticky container triggers a re-render on `mousedown` before `click` completes, the first click on **Back** can be consumed by blurring the active input instead of executing `handleBack`.

---

## 2. Files Requiring Changes

| File | Purpose |
|---|---|
| [PDCASheet.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/components/pdca/PDCASheet.jsx) | Prevent `useEffect([rows, headerInfo])` from marking the sheet dirty during hydration/initialization; use `onMouseDown={(e) => e.preventDefault()}` + `onClick` on the **Back** button so active cell `onBlur` never swallows the first click; guarantee immediate one-click `onBack?.()` when the user hasn't made real edits. |
| [PDCASheetPage.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/pdca/pages/PDCASheetPage.jsx) | Avoid duplicate `fme-cms-sheet-closed` messages (let unmount cleanup or `onBack` send it once) and navigate back to `returnTo || '/'` with `{ replace: true }`. |
| [FmeDashboardPage.jsx](file:///d:/FME%20Portal/Furukawa-LMS/Furukawa-LMS-main/admin/src/pages/cms/FmeDashboardPage.jsx) | Handle `fme-cms-sheet-closed` cleanly with `{ replace: true }` so the parent CMS route returns to `/cms/pdca` in one step without history loops. |

---

## 3. Detailed Implementation Steps

1. **Prevent Blur-Swallowed First Click on Navbar Back Button (`PDCASheet.jsx`):**
   - Add `onMouseDown={(e) => e.preventDefault()}` on the navbar **Back** button so clicking **Back** while a table input is focused never triggers a layout-shifting `onBlur` re-render before `onClick={handleBack}` fires.
2. **Fix False-Positive Dirty State (`PDCASheet.jsx`):**
   - While `isHydratingSheet` is true (or during initial snapshot setup), do not allow `useEffect([rows, headerInfo])` to set `userHasEditedRef.current = true` / `isDirtyRef.current = true`.
   - In `handleBack`, if `!hasUnsavedChanges()`, immediately release editing locks and invoke `onBack?.()` in one click.
3. **Deduplicate Parent/Iframe Close Synchronization (`PDCASheetPage.jsx` & `FmeDashboardPage.jsx`):**
   - Ensure `fme-cms-sheet-closed` is posted cleanly once and `FmeDashboardPage.jsx` navigates to `/cms/${page}` with `{ replace: true }`.

---

## 4. Verification Plan
1. Open **PDCA Page → any PDCA Sheet** (including while an input is focused or right after opening), click **Back** once, and verify it returns to the PDCA list on the **first click**.
2. Run `npm run build` in `admin` to verify zero build errors.
