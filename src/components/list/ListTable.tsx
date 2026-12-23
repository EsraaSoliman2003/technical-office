"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SortDir } from "@/types/paged";

export type ListColumn<T, TSortBy extends string = string> = {
  /** Unique column key (React key). */
  key: string;
  header: string;
  /** Optional control displayed beside the header (e.g. a column filter). */
  headerControl?: ReactNode;
  /** Makes the header a sort button for this API sort column. */
  sortKey?: TSortBy;
  cell: (item: T) => ReactNode;
  /** Extra `<td>` classes (the cell already has `px-4 py-1.5`). */
  className?: string;
  /** Extra `<th>` classes (plain headers only). */
  headerClassName?: string;
};

export type RowAction<T> = {
  key: string;
  /** Tooltip; the aria-label is "{label} {item label}". */
  label: string;
  icon: LucideIcon;
  tone?: "accent" | "danger";
  onClick: (item: T) => void;
  /** Temporarily unavailable (e.g. while the parent form saves). Default: enabled. */
  disabled?: boolean;
};

type ListTableProps<T extends { id: string }, TSortBy extends string> = {
  items: T[];
  columns: ListColumn<T, TSortBy>[];
  /** Icon buttons in a last "الإجراءات" column (omit or empty → no column). */
  actions?: RowAction<T>[];
  /** Name of a row for screen readers (e.g. in "تعديل {name}"). */
  itemLabel: (item: T) => string;
  /** Current sort; omit `onSort` for a table without sortable headers. */
  sortBy?: TSortBy;
  sortDir?: SortDir;
  onSort?: (column: TSortBy) => void;
  /** Minimum table width (Tailwind class); narrower screens scroll inside the card. */
  minWidthClassName?: string;
  /** A last "الإجمالي" row: the content under each column (by key). */
  totals?: Partial<Record<string, ReactNode>>;
  /** Show skeleton rows instead of items. */
  loading?: boolean;
  /** Dim the rows while a refetch is running. */
  refreshing?: boolean;
};

const SKELETON_ROWS = 6;

/**
 * Compact tables (narrow card): less padding, headers on several lines and no fixed width, so more columns fit. The text
 * size stays. When the table still scrolls, the first column (from `sm`) and the row actions stay in view.
 */
const compactCell = "table-compact:px-2";
const compactHeader = "table-compact:whitespace-normal table-compact:leading-tight";
const stickyStart = "sm:table-compact:sticky sm:table-compact:start-0 sm:table-compact:z-[1] sm:table-compact:shadow-[inset_1px_0_0_var(--border)]";
const stickyEnd = "table-compact:sticky table-compact:end-0 table-compact:z-[1] table-compact:shadow-[inset_-1px_0_0_var(--border)]";
const stickyBody =
  "table-compact:bg-surface table-compact:group-hover/row:bg-[color-mix(in_srgb,var(--surface-muted)_50%,var(--surface))]";
const stickyHead = "table-compact:bg-surface-muted";

/** Long headers take two or three lines, not more. */
const headerWidth = (label: string) =>
  label.length > 24 ? "table-compact:min-w-28" : label.length > 14 && "table-compact:min-w-22";

/** Wrapping text keeps a readable width; values on one line take only what they need. */
const textWidth = (className?: string) =>
  !/whitespace-nowrap|text-center/.test(className ?? "") && "table-compact:min-w-24";

const actionToneClasses = {
  accent: "hover:bg-accent-soft hover:text-accent-text",
  danger: "hover:bg-danger-soft hover:text-danger",
};

function SortHeader<TSortBy extends string>({
  label,
  control,
  column,
  sortBy,
  sortDir,
  onSort,
  className,
}: {
  label: string;
  className?: string;
  control?: ReactNode;
  column: TSortBy;
  sortBy: TSortBy | undefined;
  sortDir: SortDir;
  onSort: (column: TSortBy) => void;
}) {
  const active = sortBy === column;
  const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className={cn("p-0", className)}>
      <div className={cn("flex items-center gap-2 px-4 py-1 table-compact:gap-1", compactCell)}>
        <button
          type="button"
          onClick={() => onSort(column)}
          title={`ترتيب حسب ${label}`}
          className="flex min-w-0 items-center gap-1.5 text-start font-semibold whitespace-nowrap hover:text-primary-text table-compact:gap-1 table-compact:leading-tight table-compact:whitespace-normal"
        >
          {label}
          <Icon size={14} aria-hidden="true" className={cn("shrink-0", active ? "text-primary-text" : "opacity-40")} />
        </button>
        {control}
      </div>
    </th>
  );
}

function PlainHeader({
  label,
  className,
  control,
}: {
  label: string;
  className?: string;
  control?: ReactNode;
}) {
  return (
    <th scope="col" className={cn("px-4 py-1 text-start font-semibold whitespace-nowrap", compactCell, compactHeader, headerWidth(label), className)}>
      <div className="flex items-center gap-2 table-compact:gap-1">
        {label}
        {control}
      </div>
    </th>
  );
}

/** Table for paged API lists: sortable headers, skeleton rows, row action buttons. RTL column order. */
export default function ListTable<T extends { id: string }, TSortBy extends string>({
  items,
  columns,
  actions = [],
  itemLabel,
  sortBy,
  sortDir,
  onSort,
  minWidthClassName = "min-w-[760px]",
  totals,
  loading = false,
  refreshing = false,
}: ListTableProps<T, TSortBy>) {
  const hasActions = actions.length > 0;
  const columnCount = columns.length + (hasActions ? 1 : 0);

  return (
    <div className="@container/table w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-sm", minWidthClassName, "table-compact:min-w-0")}>
        <thead className="border-b border-border bg-surface-muted text-foreground">
          <tr>
            {columns.map((column, index) =>
              column.sortKey && onSort ? (
                <SortHeader
                  key={column.key}
                  label={column.header}
                  control={column.headerControl}
                  column={column.sortKey}
                  sortBy={sortBy}
                  sortDir={sortDir ?? "asc"}
                  onSort={onSort}
                  className={cn(index === 0 && [stickyStart, stickyHead].join(" "))}
                />
              ) : (
                <PlainHeader
                  key={column.key}
                  label={column.header}
                  className={cn(column.headerClassName, index === 0 && [stickyStart, stickyHead].join(" "))}
                  control={column.headerControl}
                />
              )
            )}
            {hasActions && <PlainHeader label="الإجراءات" className={cn("w-28 text-center table-compact:w-px", stickyEnd, stickyHead)} />}
          </tr>
        </thead>

        <tbody className={cn("transition-opacity", refreshing && "opacity-60")} aria-busy={loading || refreshing}>
          {loading
            ? Array.from({ length: SKELETON_ROWS }, (_, row) => (
                <tr key={row} className="border-b border-border last:border-b-0">
                  {Array.from({ length: columnCount }, (_, col) => (
                    <td key={col} className={cn("px-4 py-1", compactCell)}>
                      <div
                        className={cn("h-4 animate-pulse rounded bg-surface-muted", col === 0 ? "w-40" : "w-24")}
                      />
                    </td>
                  ))}
                </tr>
              ))
            : items.map((item) => (
                <tr key={item.id} className="group/row border-b border-border last:border-b-0 hover:bg-surface-muted/50">
                  {columns.map((column, index) => (
                    <td
                      key={column.key}
                      className={cn(
                        "px-4 py-1",
                        compactCell,
                        textWidth(column.className),
                        column.className,
                        index === 0 && [stickyStart, stickyBody].join(" ")
                      )}
                    >
                      {column.cell(item)}
                    </td>
                  ))}
                  {hasActions && (
                    <td className={cn("px-4 py-1", compactCell, stickyEnd, stickyBody)}>
                      <div className="flex items-center justify-center gap-1">
                        {actions.map(({ key, label, icon: Icon, tone = "accent", onClick, disabled = false }) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onClick(item)}
                            disabled={disabled}
                            aria-label={`${label} ${itemLabel(item)}`}
                            title={label}
                            className={cn(
                              "rounded-lg p-1 text-muted-foreground",
                              actionToneClasses[tone],
                              "disabled:pointer-events-none disabled:opacity-50"
                            )}
                          >
                            <Icon size={16} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
        </tbody>
        {totals && !loading && (
          <tfoot className="border-t-2 border-border bg-surface-muted font-bold text-foreground">
            <tr>
              {columns.map((column, index) => (
                <td
                  key={column.key}
                  className={cn("px-4 py-2 whitespace-nowrap", compactCell, index === 0 && [stickyStart, stickyHead].join(" "))}
                >
                  {totals[column.key]}
                </td>
              ))}
              {hasActions && <td className={cn(stickyEnd, stickyHead)} />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
