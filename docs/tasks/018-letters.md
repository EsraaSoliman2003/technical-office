# Task 018 (Frontend): الجوابات (letters / official correspondence)

## Context

Arabic-only RTL app, static export, RTK Query. Read `README.md` and tasks 016 (المحاضر: same kind of page) and 017 (the
**column-header filters** sent to the server: `columnFilters` specs, `useListState` multi-value filters, "مسح كل التصفيات").
**Reuse** the list block, `SegmentedFilter` counters, `ComboboxField`, `DateField`, `Textarea`, shared attachments
(save-then-upload, retry, viewer) and the in-app print view (`groups` support). The home card **الجوابات** becomes active →
`/letters/`, and the daily summary's **موقف الجوابات** section stops being "قريبًا".

## Backend API (backend task 016 — check the shapes against its DTOs)

| Method | Route | Success |
|---|---|---|
| GET | `/api/letters?…filters…&search=&page=&pageSize=20&sortBy=&sortDir=` | `PagedResult<LetterItem> & { counts }` |
| GET | `/api/letters/export?…` | `LetterItem[]` (cap 5000 → 400 `errors.search`) |
| GET / POST / PUT / DELETE | `/api/letters[/{id}]` | body below |
| POST / GET / DELETE | `/api/letters/{id}/attachments[/{attachmentId}]` | multipart `files` (max 10) / file / 204 |
| GET | `/api/projects/options`, `/api/agencies/options`, `/api/sectors/options` | `[{ id, name }]` |

```ts
type LetterDirection = "Outgoing" | "Incoming"; // صادر | وارد (labels in the frontend)
type LetterItem = {
  id: string; date: string; direction: LetterDirection;
  projectId: string; projectName: string; letterNumber: string | null; followUpNumber: string | null;
  agencyId: string | null; agencyName: string | null;
  fromSectorId: string | null; fromSectorName: string | null; toSectorId: string | null; toSectorName: string | null;
  subject: string; followUp: boolean; replyDate: string | null; notes: string | null;
  hasCommitment: boolean; commitmentOfficer: string | null; commitmentDate: string | null;
  attachmentCount: number; createdAt: string; createdByName: string | null; updatedAt: string | null; updatedByName: string | null;
};
type LetterCounts = { all: number; followUp: number; noFollowUp: number; commitment: number; noCommitment: number };
```
Body: `{ date, direction, projectId, letterNumber, agencyId, fromSectorId, toSectorId, subject, followUp, replyDate,
followUpNumber, notes, hasCommitment, commitmentOfficer, commitmentDate }`.
Filters: `projectId` / `agencyId` / `fromSectorId` / `toSectorId` / `direction` (multi), `dateFrom/To`, `replyDateFrom/To`,
`commitmentDateFrom/To`, `letterNumber` / `followUpNumber` / `commitmentOfficer` (contains), `hasAttachments`,
`followUp`, `hasCommitment`, `search`.

## Requirements

### 1. List (`/letters`, title "الجوابات")

- **Counter rows** (`SegmentedFilter`, counts from `counts`, last counts kept while loading):
  - **الكل** (`all`) · **متابعة** (`followUp=true`) · **بدون متابعة** (`followUp=false`);
  - **التزام** (`hasCommitment=true`) · **بدون التزام** (`hasCommitment=false`).
  "الكل" clears both counter filters; clicking an active counter clears it.
- **Toolbar** (like the old screen): **اسم المشروع**, **من**, **الى** (Comboboxes, clearable) and **بحث شامل** — sharing state
  with the matching header filters (task 017: one key, one place in the URL).
- **Columns** (header filters per task 017 in brackets): التاريخ (sortable, default newest; [range]) · اسم المشروع (sortable;
  [checklist]) · صادر/وارد (badge; [checklist]) · رقم المكاتبة (LTR; sortable; [contains]) · رقم المتابعة (LTR; [contains]) ·
  **بخصوص** (main column: wide, up to 3 lines, full text on hover/focus, `dir="auto"`) · من ([checklist]) · الى ([checklist]) ·
  الجهة ([checklist]) · متابعة (✓ / —) · تاريخ الرد (sortable; [range]) · الالتزام (✓ / —) · الظابط المكلف ([contains]) ·
  تاريخ الالتزام (sortable; [range]) · ملاحظات (clamped) · المرفقات (count → viewer; [attachments]) · audit · الإجراءات.
- Summary: **عدد الجوابات** (total count).
- **PDF / طباعة** (shared print view): title "الجوابات", active filters, التاريخ · صادر/وارد · اسم المشروع · رقم المكاتبة ·
  رقم المتابعة · بخصوص · من · الى · متابعة · تاريخ الرد.
- **طباعة الالتزام** (a second print button, like the old "الالتزام" PDF): all rows of the **current filters**, **grouped by
  project** (a group header row "اسم المشروع: … — عدد: N", groups in project-name order, rows by date inside), columns:
  رقم المكاتبة · تاريخ المكاتبة · من · الى · بخصوص (multi-line) · الظابط المكلف بالالتزام · تاريخ الالتزام. Title "الالتزام".
  Use the print view's `groups` (extend it if needed, keep the other prints unchanged).

### 2. Add / edit dialog

- التاريخ (required DateField, default **today** on add) · صادر / وارد (required select) · المشروع (required Combobox;
  pre-filled from the list's project filter on add when exactly one is chosen) · رقم المكاتبة (LTR) · الجهة (Combobox,
  clearable) · متابعة (checkbox) · بخصوص (required Textarea, max 4000, counter, `dir="auto"`) · من / الى (Comboboxes of
  القطاعات, clearable) · تاريخ الرد (DateField, clearable) · رقم المتابعة (LTR) · ملاحظات (Textarea 2000) · المرفقات (shared,
  max 10) · **الالتزام** (checkbox) — when ticked, show **الظابط المكلف** (text, 200) and **تاريخ الالتزام** (DateField);
  unticking hides them and sends `null` for both.
- F2 saves (Enter in textareas = new line), Esc, double-submit guard, save-then-upload + retry, server errors under fields.

### 3. Daily summary — موقف الجوابات

- Replace the "قريبًا" tiles with real ones: one request `/api/letters?projectId=…&pageSize=1` (same project filter as the
  page) → **الكل** (`counts.all`) · **متابعة** (`counts.followUp`) · **بدون متابعة** (`counts.noFollowUp`), same colours
  (0 → green, > 0 → amber; الكل neutral), links to `/letters/?projectId=…` (+ `followUp=true|false`). Loading / error states
  like the other sections; the daily-summary print includes the section.

### 4. Wire-up

- Home card **الجوابات** → `/letters/`; breadcrumb "الجوابات".
- The projects / agencies / sectors delete flows show the backend's 409 ("…مستخدم في الجوابات") as a toast (check they do).

## Done when

- `npm run build` (static export), `npm run lint` 0 errors / 0 warnings, `npm audit` 0 high/critical.
- Against the backend: counters, toolbar + header filters (URL refresh keeps them, "مسح كل التصفيات"), sort, paging, count,
  both prints (الالتزام grouped by project with counts), add/edit/delete with files, the الالتزام fields show/hide and clear,
  daily summary tiles and links, Employee read-only.
- Everything else unchanged. No English text; RTL; light/dark; mobile.
- Branch `feature/letters` from `main`, small commits. Final message: files changed, reused pieces, assumptions.
