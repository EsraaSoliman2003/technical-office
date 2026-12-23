"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { AttachmentCountButton, DateOnlyText, LtrText, NotesCell } from "@/components/list/cells";
import {
  columnFilterOptions,
  columnFilters,
  singleChoiceOf,
  type ColumnFilterSpec,
} from "@/components/list/columnFilters";
import { auditColumns } from "@/components/list/columns";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { OptionFilter } from "@/components/list/OptionFilter";
import { SegmentedFilter } from "@/components/list/SegmentedFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { waitingForOptions } from "@/components/options/useOptionList";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { Badge } from "@/components/ui";
import { formatDateOnly } from "@/lib/numbers";
import { letterApi, useListLettersQuery, useRemoveLetterMutation } from "@/rtk/endpoints/letterApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { LetterItem, LetterSortBy } from "@/types/letter";
import { LETTER_DIRECTION_LABELS, LETTER_DIRECTION_LIST, letterLabel } from "./labels";
import LetterAttachmentsDialog from "./LetterAttachmentsDialog";
import LetterFormDialog from "./LetterFormDialog";
import { useLetterLists } from "./useLetterLists";

const SORT_COLUMNS: readonly LetterSortBy[] = [
  "date",
  "projectName",
  "letterNumber",
  "replyDate",
  "commitmentDate",
  "createdAt",
  "updatedAt",
];

/** A counter row's value when another counter is set (so neither الكل nor a button is highlighted). */
const NO_CHOICE = "__none__";

type DialogState = { mode: "create" } | { mode: "edit"; item: LetterItem } | null;

/** ✓ / — for متابعة and الالتزام (the screen reader hears نعم / لا). */
function YesNo({ value }: { value: boolean }) {
  return value ? (
    <span aria-label="نعم" className="font-bold text-success">
      ✓
    </span>
  ) : (
    <span aria-label="لا" className="text-muted-foreground">
      —
    </span>
  );
}

/**
 * بخصوص: the main column — wraps up to 3 lines; the full text is in the tooltip (hover) and shown in full
 * while the cell has keyboard focus. `dir="auto"` keeps mixed Arabic / Latin / numbers readable.
 */
function SubjectCell({ value }: { value: string }) {
  return (
    <p
      dir="auto"
      tabIndex={0}
      title={value}
      className="line-clamp-3 max-w-xl min-w-80 table-compact:min-w-60 rounded text-start whitespace-pre-line focus:line-clamp-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      {value}
    </p>
  );
}

const yesNo = (value: boolean) => (value ? "نعم" : "لا");
const date = (value: string | null) => <span dir="ltr">{formatDateOnly(value)}</span>;

/** طباعة / PDF: the business columns. */
const PRINT_COLUMNS: PrintColumn<LetterItem>[] = [
  { header: "التاريخ", cell: (row) => date(row.date) },
  { header: "صادر/وارد", cell: (row) => LETTER_DIRECTION_LABELS[row.direction] ?? row.direction },
  { header: "اسم المشروع", cell: (row) => row.projectName },
  { header: "رقم المكاتبة", cell: (row) => <LtrText value={row.letterNumber} /> },
  { header: "رقم المتابعة", cell: (row) => <LtrText value={row.followUpNumber} /> },
  { header: "بخصوص", cell: (row) => <span dir="auto">{row.subject}</span>, multiline: true },
  { header: "من", cell: (row) => row.fromSectorName || "—" },
  { header: "الى", cell: (row) => row.toSectorName || "—" },
  { header: "متابعة", cell: (row) => yesNo(row.followUp) },
  { header: "تاريخ الرد", cell: (row) => date(row.replyDate) },
];

/** طباعة الالتزام (like the old "الالتزام" PDF): grouped by project. */
const COMMITMENT_PRINT_COLUMNS: PrintColumn<LetterItem>[] = [
  { header: "رقم المكاتبة", cell: (row) => <LtrText value={row.letterNumber} /> },
  { header: "تاريخ المكاتبة", cell: (row) => date(row.date) },
  { header: "من", cell: (row) => row.fromSectorName || "—" },
  { header: "الى", cell: (row) => row.toSectorName || "—" },
  { header: "بخصوص", cell: (row) => <span dir="auto">{row.subject}</span>, multiline: true },
  { header: "الظابط المكلف بالالتزام", cell: (row) => row.commitmentOfficer || "—" },
  { header: "تاريخ الالتزام", cell: (row) => date(row.commitmentDate) },
];

/** The rows by project (project-name order), each project's rows by date. */
function groupByProject(rows: LetterItem[]) {
  const byProject = new Map<string, LetterItem[]>();
  for (const row of rows) byProject.set(row.projectName, [...(byProject.get(row.projectName) ?? []), row]);
  return Array.from(byProject.entries())
    .sort(([a], [b]) => a.localeCompare(b, "ar"))
    .map(([projectName, projectRows]) => ({
      title: `اسم المشروع: ${projectName} — عدد: ${projectRows.length}`,
      rows: [...projectRows].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1)),
    }));
}

function LettersPageContent() {
  const canWrite = useCanWrite();
  const dispatch = useAppDispatch();
  const { projects, agencies, fromSectors, toSectors } = useLetterLists();

  // The column-header filters (sent to the server, so they cover every page, the count and the prints).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "range", key: "date", label: "التاريخ", range: "date", minKey: "dateFrom", maxKey: "dateTo" },
      { kind: "values", key: "projectId", label: "اسم المشروع", list: projects },
      { kind: "values", key: "direction", label: "صادر/وارد", list: LETTER_DIRECTION_LIST },
      { kind: "text", key: "letterNumber", label: "رقم المكاتبة", ltr: true },
      { kind: "text", key: "followUpNumber", label: "رقم المتابعة", ltr: true },
      { kind: "values", key: "fromSectorId", label: "من", list: fromSectors },
      { kind: "values", key: "toSectorId", label: "الى", list: toSectors },
      { kind: "values", key: "agencyId", label: "الجهة", list: agencies },
      {
        kind: "range",
        key: "replyDate",
        label: "تاريخ الرد",
        range: "date",
        minKey: "replyDateFrom",
        maxKey: "replyDateTo",
      },
      { kind: "text", key: "commitmentOfficer", label: "الظابط المكلف" },
      {
        kind: "range",
        key: "commitmentDate",
        label: "تاريخ الالتزام",
        range: "date",
        minKey: "commitmentDateFrom",
        maxKey: "commitmentDateTo",
      },
      { kind: "attachments", key: "hasAttachments", label: "المرفقات" },
    ],
    [projects, agencies, fromSectors, toSectors]
  );

  // Unknown ids in the URL are dropped once the option lists are loaded.
  const listOptions = useMemo<ListStateOptions<LetterSortBy>>(() => {
    const headerFilters = columnFilterOptions(filterSpecs);
    return {
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "date",
      defaultSortDir: "desc",
      ascendingFirst: ["projectName", "letterNumber"],
      multiValueFilters: headerFilters.multiValueFilters,
      // The two counter rows: متابعة / بدون متابعة and التزام / بدون التزام.
      filterValues: { ...headerFilters.filterValues, followUp: ["true", "false"], hasCommitment: ["true", "false"] },
    };
  }, [filterSpecs]);
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const counterFilters = { followUp: list.filters.followUp, hasCommitment: list.filters.hasCommitment };
  const waiting = waitingForOptions(filters.waiting);
  const listQuery = useListLettersQuery(waiting ? skipToken : { ...list.params, ...filters.params, ...counterFilters });
  // Show the loading skeleton while waiting.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeRecord] = useRemoveLetterMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<LetterItem | null>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<LetterItem, LetterSortBy>[] = [
    {
      key: "date",
      header: "التاريخ",
      headerControl: header("date"),
      sortKey: "date",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <DateOnlyText value={item.date} />,
    },
    {
      key: "projectName",
      header: "اسم المشروع",
      headerControl: header("projectId"),
      sortKey: "projectName",
      className: "min-w-48 font-semibold text-foreground",
      cell: (item) => item.projectName,
    },
    {
      key: "direction",
      header: "صادر/وارد",
      headerControl: header("direction"),
      className: "whitespace-nowrap",
      cell: (item) => (
        <Badge variant={item.direction === "Outgoing" ? "primary" : "accent"}>
          {LETTER_DIRECTION_LABELS[item.direction] ?? item.direction}
        </Badge>
      ),
    },
    {
      key: "letterNumber",
      header: "رقم المكاتبة",
      headerControl: header("letterNumber"),
      sortKey: "letterNumber",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <LtrText value={item.letterNumber} />,
    },
    {
      key: "followUpNumber",
      header: "رقم المتابعة",
      headerControl: header("followUpNumber"),
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <LtrText value={item.followUpNumber} />,
    },
    {
      key: "subject",
      header: "بخصوص",
      className: "text-foreground",
      cell: (item) => <SubjectCell value={item.subject} />,
    },
    {
      key: "fromSector",
      header: "من",
      headerControl: header("fromSectorId"),
      className: "text-muted-foreground",
      cell: (item) => item.fromSectorName || "—",
    },
    {
      key: "toSector",
      header: "الى",
      headerControl: header("toSectorId"),
      className: "text-muted-foreground",
      cell: (item) => item.toSectorName || "—",
    },
    {
      key: "agency",
      header: "الجهة",
      headerControl: header("agencyId"),
      className: "text-muted-foreground",
      cell: (item) => item.agencyName || "—",
    },
    {
      key: "followUp",
      header: "متابعة",
      className: "text-center",
      cell: (item) => <YesNo value={item.followUp} />,
    },
    {
      key: "replyDate",
      header: "تاريخ الرد",
      headerControl: header("replyDate"),
      sortKey: "replyDate",
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <DateOnlyText value={item.replyDate} />,
    },
    {
      key: "hasCommitment",
      header: "الالتزام",
      className: "text-center",
      cell: (item) => <YesNo value={item.hasCommitment} />,
    },
    {
      key: "commitmentOfficer",
      header: "الظابط المكلف",
      headerControl: header("commitmentOfficer"),
      className: "text-muted-foreground",
      cell: (item) => item.commitmentOfficer || "—",
    },
    {
      key: "commitmentDate",
      header: "تاريخ الالتزام",
      headerControl: header("commitmentDate"),
      sortKey: "commitmentDate",
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <DateOnlyText value={item.commitmentDate} />,
    },
    {
      key: "notes",
      header: "ملاحظات",
      className: "text-muted-foreground",
      cell: (item) => <NotesCell value={item.notes} />,
    },
    {
      key: "attachments",
      header: "المرفقات",
      headerControl: header("hasAttachments"),
      className: "py-1.5 whitespace-nowrap text-muted-foreground",
      cell: (item) => (
        <AttachmentCountButton
          count={item.attachmentCount}
          label={`عرض مرفقات ${letterLabel(item)}`}
          onClick={() => setViewing(item)}
        />
      ),
    },
    ...auditColumns<LetterItem, LetterSortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
  ];

  // ---- Counter rows: counts follow the other filters; the last ones stay while the next page loads ----
  const counts = listQuery.data?.counts;
  const followUpItems = [
    { value: null, label: "الكل", count: counts?.all },
    { value: "true", label: "متابعة", count: counts?.followUp },
    { value: "false", label: "بدون متابعة", count: counts?.noFollowUp },
  ];
  const commitmentItems = [
    { value: "true", label: "التزام", count: counts?.commitment },
    { value: "false", label: "بدون التزام", count: counts?.noCommitment },
  ];
  // "الكل" is highlighted only while neither counter filter is set.
  const followUpChoice = counterFilters.followUp ?? (counterFilters.hasCommitment ? NO_CHOICE : null);
  const chooseFollowUp = (value: string | null) => {
    if (value === null)
      list.setFilters({ followUp: null, hasCommitment: null }); // الكل clears both
    else list.setFilter("followUp", value === counterFilters.followUp ? null : value);
  };
  const chooseCommitment = (value: string | null) =>
    list.setFilter("hasCommitment", value === counterFilters.hasCommitment ? null : value);

  // ---- Prints: all rows for the current filters and sort ----
  const exportRows = () =>
    dispatch(
      letterApi.endpoints.exportLetters.initiate(
        {
          search: list.params.search,
          sortBy: list.sortBy,
          sortDir: list.sortDir,
          ...filters.params,
          ...counterFilters,
        },
        // One-off, unsubscribed fetch: the rows are not kept in the store.
        { subscribe: false, forceRefetch: true }
      )
    );
  const printFilters = () =>
    activeFilters([
      ...filters.printFilters,
      ["متابعة", counterFilters.followUp ? yesNo(counterFilters.followUp === "true") : undefined],
      ["الالتزام", counterFilters.hasCommitment ? yesNo(counterFilters.hasCommitment === "true") : undefined],
      ["البحث", list.search ? `"${list.search}"` : undefined],
    ]);

  const printer = usePrintExport<LetterItem>();
  const print = () =>
    printer.print(exportRows, (rows, printedAt) => ({
      title: "الجوابات",
      filters: printFilters(),
      columns: PRINT_COLUMNS,
      rows,
      printedAt,
    }));

  const commitmentPrinter = usePrintExport<LetterItem>();
  const printCommitments = () =>
    commitmentPrinter.print(exportRows, (rows, printedAt) => ({
      title: "الالتزام",
      filters: printFilters(),
      columns: COMMITMENT_PRINT_COLUMNS,
      rows,
      groups: groupByProject(rows),
      groupStyle: "rows",
      printedAt,
    }));

  return (
    <ListPage
      title="الجوابات"
      list={list}
      query={query}
      columns={columns}
      itemLabel={letterLabel}
      minWidthClassName="min-w-[2600px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeRecord(item.id)}
      searchPlaceholder="بحث شامل"
      headerActions={
        <>
          {printer.button(print)}
          {commitmentPrinter.button(printCommitments, "طباعة الالتزام")}
        </>
      }
      topBar={
        <div className="flex flex-col items-start gap-2">
          <SegmentedFilter
            label="تصفية حسب المتابعة"
            items={followUpItems}
            value={followUpChoice}
            onChange={chooseFollowUp}
          />
          <SegmentedFilter
            label="تصفية حسب الالتزام"
            items={commitmentItems}
            value={counterFilters.hasCommitment}
            onChange={chooseCommitment}
          />
        </div>
      }
      toolbar={
        // The same URL keys as the matching column headers (one choice here; several there).
        <>
          <OptionFilter
            label="اسم المشروع"
            allLabel="كل المشاريع"
            list={projects}
            value={singleChoiceOf(list, "projectId")}
            onChange={(value) => list.setFilter("projectId", value)}
          />
          <OptionFilter
            label="من"
            allLabel="من: الكل"
            list={fromSectors}
            value={singleChoiceOf(list, "fromSectorId")}
            onChange={(value) => list.setFilter("fromSectorId", value)}
          />
          <OptionFilter
            label="الى"
            allLabel="الى: الكل"
            list={toSectors}
            value={singleChoiceOf(list, "toSectorId")}
            onChange={(value) => list.setFilter("toSectorId", value)}
          />
        </>
      }
      countLabel="عدد الجوابات"
    >
      {dialog && (
        <LetterFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          item={dialog.mode === "edit" ? dialog.item : undefined}
          prefillProjectId={dialog.mode === "create" ? list.filters.projectId : undefined}
          onClose={() => setDialog(null)}
          // Keep the project when exactly one is chosen (it pre-filled the new letter); clear the rest.
          onCreated={() => list.showNewest({ keepFilters: list.filters.projectId ? ["projectId"] : [] })}
        />
      )}
      {viewing && <LetterAttachmentsDialog item={viewing} canWrite={canWrite} onClose={() => setViewing(null)} />}
      {printer.view}
      {commitmentPrinter.view}
    </ListPage>
  );
}

/** الجوابات (/letters): counters, toolbar and column filters, count, two prints, add/edit with attachments. */
export default function LettersPage() {
  return (
    <ListSuspense>
      <LettersPageContent />
    </ListSuspense>
  );
}
