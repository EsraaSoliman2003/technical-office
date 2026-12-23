# منظومة المكتب الفني — Technical Office (frontend)

Frontend of the Technical Office System for a construction technical office. It replaces an old
desktop system. The UI is **Arabic only (RTL)**.

- **Next.js 16 + React 19**, Tailwind CSS 4, Redux Toolkit + **RTK Query**, react-hook-form + zod, axios.
- **UI only.** All business logic, data and auth live in the separate ASP.NET Core API.
- Built as a **static export** (`out/`), so it can later be wrapped as a desktop app with **Tauri**.
  That means: no Server Actions, no API routes, no middleware, no server-only dynamic routes.
  All data is fetched on the client.

## Requirements

- Node.js 20+ and npm
- The backend API running (default dev URL `http://localhost:5133`)

## Configuration: API URL

The app needs the backend's origin (without `/api`). There are two ways to set it:

| Option | When | How |
| --- | --- | --- |
| **`/config.json`** (runtime) | Desktop (Tauri) / any install where the URL differs per site | Put a `config.json` next to `index.html`. See `public/config.example.json`: `{ "apiUrl": "https://api.example.com" }` |
| **`NEXT_PUBLIC_API_URL`** (build time) | Local dev, Vercel | Copy `.env.example` to `.env.local`, or set the variable in the hosting dashboard |

At startup the app loads `/config.json` **before the first API call** (5 s timeout). If the file is
missing or has no `apiUrl`, it falls back to `NEXT_PUBLIC_API_URL`, then to `http://localhost:5133`.
A failed request (network error, timeout, server error) is not cached: that call uses the fallback
and the next API call tries `/config.json` again.

- **Local dev:** use `.env.local` (`NEXT_PUBLIC_API_URL`). Do **not** create `public/config.json`:
  everything in `public/` is copied into `out/`, so it would ship inside the build (e.g. the desktop
  app). `npm run build` refuses to run while `public/config.json` exists (`scripts/check-public-config.mjs`).
- **Installed build:** add `config.json` next to `index.html` **after** the build (e.g. `out/config.json`,
  or the copy bundled into the desktop app). It can be changed without rebuilding.

## Development

```bash
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:5133
npm run dev                  # http://localhost:3000
```

Other scripts:

```bash
npm run lint    # ESLint (must pass with 0 errors / 0 warnings)
npm run build   # static export to out/
```

## Build (static export)

`npm run build` writes plain static files to **`out/`** (`output: 'export'`, `trailingSlash: true`,
unoptimized images). Serve that folder with any static file server, or bundle it with Tauri.
Add `out/config.json` to point the build at an API without rebuilding.

## Deploy on Vercel

1. Import the repository in Vercel (framework preset: Next.js).
2. Set the environment variable **`NEXT_PUBLIC_API_URL`** to the API origin, e.g. `https://api.example.com`.
3. Deploy. No `config.json` is needed; the env var is used as the fallback.

The backend must allow the site's origin in its CORS settings.

## Project structure (short)

```
src/
  app/                 routes: (auth)/login and /register, (all)/ (protected pages: home = الرئيسية, the lookup/report pages under /data/… (there is no /data page itself), /contracts, /advances, /statements, /minutes, /letters, /delegations, /registration-requests)
  components/          shell (navbar + collapsible sidebar: navigation.ts lists the sections), guards, hub cards, ui/ (Button, Input, Modal, ...)
    list/              reusable list screen: URL list state + filters (multi-value, ranges), page shell, table, toolbar
                       filters, column-header filters sent to the server (columnFilters.tsx), cells
    lookup/            name-only lookup screen (built on list/)
    attachments/       shared attachment upload/view/delete pieces (also per category)
    form/              shared form fields: dropdown from an options list, select, clearable date, decimal
    options/           options endpoints → dropdown lists (+ filter helpers)
    print/             in-app A4 print view + export → print flow (طباعة / PDF)
    excel/             رفع ملف / تحميل التيمبليت (/data/company-materials, /contracts, /statements): the template, the checks and the
                       errors (sheet, row, column) all come from the API; nothing is saved unless the whole file is valid
    companies/         الشركات screen (/data/companies/): name, السجل التجاري, الموبايل, attachments; own add/edit form
    projects/          المشاريع screen (/data/projects/): project fields and the العروض attachments; own form, which also holds الخامات (approved quantities, not shown in the table). A
                       project's saved الشركة / التفويض links are no longer shown but an edit sends them back unchanged
    company-materials/ خامات الشركات screen: dropdown filters, total quantity, print / PDF view
    material-deliveries/ خامات المشاريع screen (one row per delivery): filters, totals panel, print
    contracts/         العقود screen: موقف العقد counters, filters, totals, print, sections form, نوع المستند (عقد / أمر توريد, labels from `/api/contracts/meta`); قيمة العقد (enteredValue) is no longer shown but an edit sends it back unchanged, قيمة آخر موقف للعقد (contractValue) is calculated; المنفذ على الطبيعة / الحصر الختامي (executedValue, finalInventoryValue) with their live % of contractValue
    advances/          السلف screen: حساب قيمة السلفة dialog (قيمة السلفة and موقف السلفة), also opened from a contract
    daily-summary/     التمام اليومي dashboard (the home page): the contracts list's counters per section (one request): each contract tile shows the count and the money value (قيمة آخر موقف للعقد / قيمة السلفة / قيمة المستخلص) and each contract section header shows إجمالي العدد and إجمالي القيمة; links to filtered lists. موقف الخامات (`/api/material-deliveries/status`): approved / dispensed / remaining per material, with a tile per state and فلتر الخامات at the top of the page (projects, materials, state), kept in the URL. موقف العقد is grouped by مرحلة العقد, then موقف العقد (`statusCounts.stages`)
    reports/           تقارير العقود (/data/contract-report/) and تقارير المشاريع (/data/projects-reports/): one request each (`/api/contracts/report`, `/api/projects/report`) for the filters in the URL; cards, bars, and a table per view (sorted and paged in the browser, all its rows printed). متابعة toggles keep the rows needing attention (late, over the value / allocated amount, unpaid statements, …). ReportTable columns define the screen, sort, totals and print in one place
    minutes/           المحاضر screen: project + date-range filters, long wrapping subject, print, attachments
    letters/           الجوابات screen: follow-up / commitment counters, toolbar + column filters, prints (الالتزام by project)
    delegations/       تفاويض screen: أوامر التوريد of the chosen project in the form (عقود are not listed), الوحدة الفرعية from الجهات (saved by name), نوع الخامة from the materials table (/data/materials), column filters, total quantity, print (no كود المشروع)
    transport-companies/ شركات النقل screen: name + نوع الخامة (a material), filters by both
    statements/        المستخلصات screen + the statement dialog (also opened from a contract) and the contract section; the table shows القيمة التعاقدية (contractValue) and المختص (specialist, which replaced الرتبة + الضابط) and the three نسب المنصرف (all the contract's paid statements ÷ its value / المنفذ / الحصر الختامي); the form previews them and shows when the contract's statements exceed المنفذ or الحصر الختامي
  lib/                 axios, runtime config, session, theme, lookups list
  rtk/                 store, base API (api.ts), endpoints/, slices/
  types/               API types (auth, lookups, paged results)
```

## Layout and screen sizes

- Every page sits in `components/PageContainer.tsx` (the breadcrumbs use the same `PAGE_CONTAINER` width).
- From 1280px (`xl`) the sidebar sits beside the page; below that it is a drawer, so the page keeps the full width.
- `ListTable` is a container (`@container/table`). When its card is narrower than 75rem the `table-compact:` variant (in
  `globals.css`) applies: smaller cell spaces, headers and dates on several lines, no fixed minimum width, and the first column
  (from `sm`) and الإجراءات stay in view while scrolling. The text size never changes. Wider cards keep each page's
  `minWidthClassName`. For a wide text column give the cell a `table-compact:min-w-*`.

## Contracts and statements

- The contract form requires مرحلة العقد. موقف العقد offers only the statuses of the chosen stage
  (`stageStatuses` in the metadata) and is cleared when a new stage doesn't offer it. Older contracts keep their old
  stage and موقف (counters and filters still show them) until they are edited, when a valid pair must be chosen. Options, Arabic labels and
  the status counter order come from `/api/contracts/meta`.
- The form submits the selected موقف السلفة as `advanceStatus` and initially selects لا توجد سلفة. The advance dialog
  (`/advances`, or from the contract) edits the same قيمة السلفة and موقف السلفة: adding starts from the contract's own
  values, and a save writes both to the contract.
- Each list has one row of counters (`CounterFilterRow`): `/contracts` موقف العقد, `/advances` السلفة (لواء through
  استيفاء), `/statements` موقف المستخلص (تم الصرف / لم يتم الصرف). The home page tiles link to the filtered lists: موقف السلفة
  to the contracts with that `advanceStatus`, موقف المستخلص to `/statements` (which has no project / company filter).
- تاريخ التسليم (`boqSubmissionDate`) appears in the contract form, table, date filter and print view; تاريخ
  تسليم الهيئة and تاريخ الرجوع من الهيئة in the form, table and print view. Contract
  attachments use مراجعة استشاري, الحصر المعتمد and إخطار العقد.
- تاريخ الرجوع (استيفاء) (`completionReturnDate`) is not shown anywhere: not in the statement form, the statements table or
  the contract's statements. A saved one is sent back unchanged; the Excel template still has its column (API).
- The statement form shows دفعة options جاري 1–جاري 5, ختامي and أول ختامي from metadata; it is required and starts at
  the contract's next one. The order (جاري 1 → ختامي, each after the one before it; أول ختامي alone) is checked while
  choosing (`statements/installmentOrder.ts`) and by the server. The approval section displays the dates starting at الإدارة.
- موقف المستخلص is not chosen: the API sets تم الصرف when the statement has a تاريخ الصرف, else لم يتم الصرف. The form
  previews it while the date is typed.
- The contract form's القيم section has «خامات العقد» (up to 50 rows): a material from البيانات → الخامات and its
  سعر الوحدة. They replace فئة الحديد / فئة الاسمنت (the API moved the old rates into this list). The rows load with the
  contract's details, and saving waits until they have loaded so the list is never wiped.
- The statement form's الخامات rows (up to 20) pick from the chosen contract's خامات العقد, shown as «الخامة — السعر»;
  only الكمية is typed, at most the material's الكمية التقديرية in the contract (none = no limit; a line's saved quantity
  stays valid). سعر الوحدة is the contract's and read-only. A line the statement already has keeps its saved
  price (as the API does), and choosing another contract clears the rows. Before a contract is chosen the list says
  «اختر العقد أولاً». The form recalculates each line value and the total immediately. صافي الصرف is the statement
  amount minus the materials total, with the API computing the saved values.
- خامات سابقة: amounts saved before خامات العقد (flat الحديد / الأسمنت values, old «خامات أخرى») are shown read-only
  and still count in إجمالي الخامات.
- In «الخصومات والصرف» the materials are one aligned table (# | الخامة | الكمية | سعر الوحدة من العقد | القيمة), with
  the خامات سابقة as «سابقة» rows and إجمالي الخامات in its footer, then إجمالي الخامات / صافي الصرف tiles (صافي الصرف is
  red when negative). Rows become cards on small screens. The statements table shows بيان العقد in a wide column
  (up to 3 lines, full name in the tooltip).

## Registration requests

- `/register/` is public: the applicant enters الاسم, البريد الإلكتروني, الموبايل, الوظيفة (optional) and a password, sent to
  `POST /api/auth/register`. No account exists until an Admin approves the request.
- طلبات التسجيل (`/registration-requests/`, Admin only, hidden from the menu for others) lists the requests with their
  status (قيد المراجعة / تمت الموافقة / مرفوض), counters, search and sorting. Approving asks for the account's role;
  rejecting takes an optional reason.
- Signing in with a pending or rejected request's own email and password shows the request's status (and the reason).

## Delegations and company material withdrawals

- The delegation form records the date and material type alongside the existing fields.
- In خامات الشركات, select the project and then رقم التفويض to link a withdrawal. The list and print view show the linked number.
- The delegation list and print view show المنصرف من التصديق and الكمية المتبقية. The API sums active linked withdrawals
  and subtracts that total from the delegated quantity.
- موقف التفويض is not chosen: it is منتهي once the whole quantity was withdrawn, else جاري (calculated by the API). The
  delegation form shows it with both quantities, read-only.
- A withdrawal can't take the delegation's total over its quantity, and the delegation's quantity can't go below what was
  withdrawn. The withdrawal form shows what is still available and says so while typing; the API decides.

## Company materials details

- The company materials form shows shipping companies from شركات النقل and delegation numbers from the selected project.
- Steel rows use the existing quantity as tonnage, with separate package quantity and diameter fields.
- Cement rows can be bulk or packaged. Bulk uses the station list maintained under البيانات → الخامات → محطات الأسمنت.
  Packaged cement shows التعتيق في الموقع. The cement source determines whether the withdrawal counts against a delegation.

## Project material deliveries

- Pick a project and then رقم التفويض in the add/edit form. The selected delegation's details appear in the form and can
  also be opened by clicking its number in the table.
- The form uses the same steel diameters and cement stations as خامات الشركات. The main quantity is tonnage for steel or
  cement, with a separate package quantity for steel.
- The reduced form preserves old vehicle, authorization, sales and delivery information on save.

## How to add a new lookup page

Name-only lookups (like الجهات and القطاعات) share one screen (`src/components/lookup/LookupPage.tsx`).
The backend must expose the same endpoints at `/api/{resource}`.

1. Add an entry to `LOOKUPS` in `src/lib/lookups.ts`:

   ```ts
   { resource: "project-types", title: "انواع المشاريع", fieldLabel: "نوع المشروع" },
   ```

   `resource` is both the API resource (`/api/project-types`) and the route (`/data/project-types`).
   This also types the resource and sets the breadcrumb label.

2. Add the route file `src/app/(all)/data/project-types/page.tsx`:

   ```tsx
   import LookupPage from "@/components/lookup/LookupPage";

   export default function ProjectTypesPage() {
     return <LookupPage resource="project-types" />;
   }
   ```

3. Add its link to the sidebar in `src/components/navigation.ts`.
