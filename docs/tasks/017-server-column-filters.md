# Task 017 (Frontend): make the column-header filters filter ALL records (server-side), restore بحث شامل

## Why

The column-header filters added on Nov 26 (`ColumnValueFilter`, `TextColumnFilter`, `ColumnFilterButton`, `FilterPopover`)
filter only the **20 rows already loaded on the current page** (`pageItems` / `localFilters` / `filteredItems` in Projects,
Companies, خامات الشركات, خامات المشاريع, العقود and the lookup pages). So a filter hides matching rows on other pages, while the
page count, totals, counters and print still describe everything — misleading. The same change also removed **بحث شامل**
(`showSearch={false}`) from Companies, خامات الشركات, خامات المشاريع and المشاريع. And lint now reports 1 error + 28 warnings.

**Keep the header-filter UI** (it's a good idea) but make every filter a **URL filter sent to the server**, like the existing
toolbar filters. The backend supports them after backend task 015 (`docs/tasks/015-server-column-filters-backend.md` in the
backend repo — read its tables for the exact parameter names and rules). Read `README.md` and tasks 004–016 for the list block.

## Requirements

### 1. Remove page-only filtering

- Delete the client-side filtering (`pageItems`, `localFilters`, `filteredItems`, `filteredQuery`, `updateLocalFilter`,
  `getXFilterValue`, the "filter page key" state) from every page. Lists show exactly the server's rows.

### 2. Header filters → URL → server

- Extend `useListState` for **multi-value** URL filters (repeated params, e.g. `?status=A&status=B`) and **range** pairs
  (`…Min/…Max`, `…From/…To`). Changing any filter resets to page 1; unknown ids/enum values are dropped after their options load
  (existing behaviour). A filter key never lives in two places (header and toolbar show the same state).
- Three header filter kinds (reuse/adjust the existing components; one shared implementation for all pages):
  - **Value checklist** for id/enum columns — options come from the **options endpoints / meta** (`/api/projects/options`,
    `/api/contracts/meta`, …), **never from the loaded rows**; search inside the popover (Arabic-normalized); "تحديد الكل" /
    "مسح"; shows the selected count on the header.
  - **Range** for number and date columns — من / إلى inputs (DecimalField / DateField), validation من ≤ إلى.
  - **Text contains** for text columns.
  - **Has attachments** for the المرفقات column: الكل · يوجد · لا يوجد.
- Header shows an active indicator when its filter is set; a toolbar **"مسح كل التصفيات"** button clears all filters (and
  search) at once when any is active.
- Map each header to the backend parameter from task 015 (per-page table there). Lookup pages' name filter = the normal `search`.

### 3. Restore بحث شامل

- Bring back the search box on Companies, خامات الشركات, خامات المشاريع and المشاريع (remove `showSearch={false}` usage; keep
  the prop only if another page really needs it).

### 4. Everything follows the filters

- Totals, counters (they already come from the server), the record count and **print/export** use the same filters.
- Print's "filters" line lists the active header filters in Arabic.

### 5. Lint clean

- `npm run lint`: **0 errors, 0 warnings** (fix the "memoization could not be preserved" error in ContractsPage, unused
  imports, memo dependencies).

## Coordination

The teammate who added the header filters should not edit these pages while this task runs (merge conflicts). Afterwards, all
changes go through pull requests reviewed before merging to `main`.

## Done when

- `npm run build` (static export), `npm run lint` 0 errors / 0 warnings, `npm audit` 0 high/critical.
- Against the backend (with task 015 deployed): on every page, a header filter returns matching rows **from all pages** (check
  with data on page 2+), page count / totals / counters / print change accordingly, multi-select works, ranges validate, URL
  refresh keeps filters, "مسح كل التصفيات" works, بحث شامل is back on the 4 pages.
- No English text; RTL; light/dark; mobile (popovers usable on small screens).
- Branch `feature/server-column-filters` from `main`, small commits. Final message: files changed, the shared filter design,
  assumptions.
