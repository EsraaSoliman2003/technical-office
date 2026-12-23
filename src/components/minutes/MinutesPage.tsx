"use client";

import { useId, useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { AttachmentCountButton, DateOnlyText, NotesCell } from "@/components/list/cells";
import { auditColumns } from "@/components/list/columns";
import { DateFilter } from "@/components/list/DateFilter";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { OptionFilter } from "@/components/list/OptionFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { filterName, useOptionList, waitingForOptions } from "@/components/options/useOptionList";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { formatDateOnly } from "@/lib/numbers";
import { minuteApi, useListMinutesQuery, useRemoveMinuteMutation } from "@/rtk/endpoints/minuteApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { MinuteFilters, MinuteItem, MinuteSortBy } from "@/types/minute";
import { minuteLabel } from "./labels";
import MinuteAttachmentsDialog from "./MinuteAttachmentsDialog";
import MinuteFormDialog from "./MinuteFormDialog";

const SORT_COLUMNS: readonly MinuteSortBy[] = ["date", "projectName", "createdAt", "updatedAt"];

/** The business columns for طباعة / PDF (no attachments / audit / actions). */
const PRINT_COLUMNS: PrintColumn<MinuteItem>[] = [
  { header: "التاريخ", cell: (row) => <span dir="ltr">{formatDateOnly(row.date)}</span> },
  { header: "اسم المشروع", cell: (row) => row.projectName },
  { header: "بخصوص", cell: (row) => <span dir="auto">{row.subject}</span>, multiline: true },
  { header: "ملاحظات", cell: (row) => (row.notes ? <span dir="auto">{row.notes}</span> : "—"), multiline: true },
];

/** A URL date that is a real "yyyy-MM-dd" (anything else is ignored, never sent). */
const dateOrUndefined = (value: string | undefined) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined);

type DialogState = { mode: "create" } | { mode: "edit"; item: MinuteItem } | null;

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

function MinutesPageContent() {
  const canWrite = useCanWrite();
  const dispatch = useAppDispatch();
  const projects = useOptionList(useProjectOptionsQuery());
  const rangeMessageId = useId();

  // An unknown project id is dropped once the options load; the dates take any value (checked below).
  const listOptions = useMemo<ListStateOptions<MinuteSortBy>>(
    () => ({
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "date",
      defaultSortDir: "desc",
      ascendingFirst: ["projectName"],
      filterValues: { projectId: projects.ids, dateFrom: undefined, dateTo: undefined },
    }),
    [projects.ids]
  );
  const list = useListState(listOptions);
  const filters: MinuteFilters = {
    projectId: list.filters.projectId,
    dateFrom: dateOrUndefined(list.filters.dateFrom),
    dateTo: dateOrUndefined(list.filters.dateTo),
  };
  // من ≤ إلى ("yyyy-MM-dd" strings compare in date order); an invalid range is not sent.
  const rangeInvalid = Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo);
  const waiting = waitingForOptions([[filters.projectId, projects]]);
  const listQuery = useListMinutesQuery(waiting || rangeInvalid ? skipToken : { ...list.params, ...filters });
  // Show the loading skeleton while waiting for the options.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeRecord] = useRemoveMinuteMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<MinuteItem | null>(null);

  const columns = useMemo<ListColumn<MinuteItem, MinuteSortBy>[]>(
    () => [
      {
        key: "date",
        header: "التاريخ",
        sortKey: "date",
        className: "whitespace-nowrap text-foreground",
        cell: (item) => <DateOnlyText value={item.date} />,
      },
      {
        key: "projectName",
        header: "اسم المشروع",
        sortKey: "projectName",
        className: "min-w-48 font-semibold text-foreground",
        cell: (item) => item.projectName,
      },
      {
        key: "subject",
        header: "بخصوص",
        className: "text-foreground",
        cell: (item) => <SubjectCell value={item.subject} />,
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
        className: "py-2 whitespace-nowrap text-muted-foreground",
        cell: (item) => (
          <AttachmentCountButton
            count={item.attachmentCount}
            label={`عرض مرفقات ${minuteLabel(item)}`}
            onClick={() => setViewing(item)}
          />
        ),
      },
      ...auditColumns<MinuteItem, MinuteSortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
    ],
    [setViewing]
  );

  // ---- طباعة / PDF: all rows for the current filters and sort → print view ----
  const printer = usePrintExport<MinuteItem>();
  const print = () =>
    printer.print(
      // One-off, unsubscribed fetch: the rows are not kept in the store.
      () =>
        dispatch(
          minuteApi.endpoints.exportMinutes.initiate(
            { search: list.params.search, sortBy: list.sortBy, sortDir: list.sortDir, ...filters },
            { subscribe: false, forceRefetch: true }
          )
        ),
      (rows, printedAt) => ({
        title: "المحاضر",
        filters: activeFilters([
          ["المشروع", filterName(filters.projectId, projects, rows, (row) => row.projectName)],
          ["من تاريخ", filters.dateFrom ? formatDateOnly(filters.dateFrom) : undefined],
          ["إلى تاريخ", filters.dateTo ? formatDateOnly(filters.dateTo) : undefined],
          ["البحث", list.search ? `"${list.search}"` : undefined],
        ]),
        columns: PRINT_COLUMNS,
        rows,
        printedAt,
      })
    );

  return (
    <ListPage
      title="المحاضر"
      list={list}
      query={query}
      columns={columns}
      itemLabel={minuteLabel}
      minWidthClassName="min-w-[1500px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeRecord(item.id)}
      searchPlaceholder="بحث شامل"
      headerActions={printer.button(print)}
      toolbar={
        <>
          <OptionFilter
            label="اسم المشروع"
            allLabel="كل المشاريع"
            list={projects}
            value={filters.projectId}
            onChange={(value) => list.setFilter("projectId", value)}
          />
          <DateFilter
            label="من تاريخ"
            value={filters.dateFrom}
            onChange={(value) => list.setFilter("dateFrom", value)}
            invalid={rangeInvalid}
            describedBy={rangeInvalid ? rangeMessageId : undefined}
          />
          <DateFilter
            label="إلى تاريخ"
            value={filters.dateTo}
            onChange={(value) => list.setFilter("dateTo", value)}
            invalid={rangeInvalid}
            describedBy={rangeInvalid ? rangeMessageId : undefined}
          />
          {rangeInvalid && (
            <p id={rangeMessageId} role="alert" className="w-full text-xs text-danger">
              تاريخ البداية يجب ألا يكون بعد تاريخ النهاية
            </p>
          )}
        </>
      }
      countLabel="عدد المحاضر"
    >
      {dialog && (
        <MinuteFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          item={dialog.mode === "edit" ? dialog.item : undefined}
          prefillProjectId={dialog.mode === "create" ? filters.projectId : undefined}
          onClose={() => setDialog(null)}
          // Keep the project (it pre-filled the new minute); the date range may not include it.
          onCreated={() => list.showNewest({ keepFilters: ["projectId"] })}
        />
      )}
      {viewing && <MinuteAttachmentsDialog item={viewing} canWrite={canWrite} onClose={() => setViewing(null)} />}
      {printer.view}
    </ListPage>
  );
}

/** المحاضر (/minutes): project and date-range filters, count, print, add/edit with attachments. */
export default function MinutesPage() {
  return (
    <ListSuspense>
      <MinutesPageContent />
    </ListSuspense>
  );
}
