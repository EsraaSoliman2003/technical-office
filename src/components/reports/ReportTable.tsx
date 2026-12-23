"use client";

import type { ReactNode } from "react";
import { SearchX } from "lucide-react";
import Pagination from "@/components/Pagination";
import ListTable, { type ListColumn } from "@/components/list/ListTable";
import type { ListState } from "@/components/list/useListState";
import type { PrintColumn } from "@/components/print/PrintView";
import { EmptyState } from "@/components/ui";

/** No `?sortBy=` in the URL: the server's order. */
export const DEFAULT_SORT = "default";
const PAGE_SIZE = 25;

/** One definition for the screen, the sort, the totals row and print. */
export type ReportColumn<T> = {
  key: string;
  header: string;
  /** What the column sorts by (null = empty, always last). */
  value: (row: T) => string | number | null;
  cell: (row: T) => ReactNode;
  /** Printed instead of `cell` (e.g. without a link or bar). */
  print?: (row: T) => ReactNode;
  className?: string;
  /** The totals row under this column. */
  total?: ReactNode;
};

const collator = new Intl.Collator("ar", { numeric: true });

/** All rows are already loaded, so sorting is done here (a new array; the server's order without a sort). */
export function sortRows<T>(rows: readonly T[], columns: ReportColumn<T>[], sortBy: string, descending: boolean): T[] {
  const column = columns.find((entry) => entry.key === sortBy);
  if (!column) return [...rows];
  return [...rows].sort((a, b) => {
    const x = column.value(a);
    const y = column.value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const order =
      typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
    return descending ? -order : order;
  });
}

export type ReportPrintRow = { id: string; cells: ReactNode[] };

/** Any table's columns and rows for `PrintJob`, so one print view fits every table of a report. */
export function printTable<T extends { id: string }>(
  columns: ReportColumn<T>[],
  rows: readonly T[] = []
): { columns: PrintColumn<ReportPrintRow>[]; rows: ReportPrintRow[] } {
  return {
    columns: columns.map((column, index) => ({ header: column.header, cell: (row) => row.cells[index] })),
    rows: rows.map((row) => ({ id: row.id, cells: columns.map((column) => (column.print ?? column.cell)(row)) })),
  };
}

type ReportTableProps<T extends { id: string }> = {
  /** Sorted rows; undefined while loading. */
  rows: T[] | undefined;
  columns: ReportColumn<T>[];
  list: ListState<string>;
  itemLabel: (row: T) => string;
  refreshing: boolean;
  minWidthClassName?: string;
};

/** A report's table: sortable headers, a totals row for all rows (not only this page) and paging. */
export function ReportTable<T extends { id: string }>({
  rows,
  columns,
  list,
  itemLabel,
  refreshing,
  minWidthClassName,
}: ReportTableProps<T>) {
  if (rows && rows.length === 0) return <EmptyState icon={SearchX} title="لا توجد بيانات مطابقة" />;

  const totalPages = Math.max(1, Math.ceil((rows?.length ?? 0) / PAGE_SIZE));
  const page = Math.min(list.page, totalPages); // e.g. fewer rows after a filter
  const listColumns: ListColumn<T, string>[] = columns.map((column) => ({
    key: column.key,
    header: column.header,
    sortKey: column.key,
    className: column.className,
    cell: column.cell,
  }));
  const hasTotals = columns.some((column) => column.total !== undefined);
  const totals = Object.fromEntries(columns.map((column) => [column.key, column.total]));

  return (
    <>
      <ListTable
        items={rows?.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) ?? []}
        columns={listColumns}
        totals={rows && hasTotals ? totals : undefined}
        itemLabel={itemLabel}
        sortBy={list.sortBy}
        sortDir={list.sortDir}
        onSort={list.toggleSort}
        minWidthClassName={minWidthClassName}
        loading={!rows}
        refreshing={refreshing}
      />
      {rows && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground">
            عدد السجلات: <span className="font-semibold text-foreground tabular-nums">{rows.length}</span>
          </p>
          <Pagination page={page} totalPages={totalPages} onPageChange={list.setPage} disabled={refreshing} />
        </div>
      )}
    </>
  );
}
