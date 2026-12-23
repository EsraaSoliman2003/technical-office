"use client";

import { cn } from "@/lib/cn";

export type BarRow = {
  key: string;
  label: string;
  /** Sets the bar's length (all rows share one scale). */
  value: number;
  /** The number written on the row. */
  text: string;
  /** Extra detail beside the label, e.g. "3 عقود". */
  note?: string;
  /** A row that filters the report; `active`: it is applied now. */
  onClick?: () => void;
  active?: boolean;
};

/** Labelled horizontal bars in one colour, longest = the biggest value. `rows` undefined = loading. */
export function BarList({ rows, emptyText = "لا توجد بيانات" }: { rows: BarRow[] | undefined; emptyText?: string }) {
  if (!rows) {
    return (
      <div className="space-y-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-8 animate-pulse rounded bg-surface-muted" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;

  const max = Math.max(...rows.map((row) => row.value), 0);
  return (
    <ul className="space-y-1">
      {rows.map((row) => {
        const content = (
          <>
            <span className="flex w-full flex-wrap items-baseline justify-between gap-x-3">
              <span className="min-w-0 text-sm font-semibold text-foreground">
                {/* The space keeps the label's last Arabic letter from joining the note. */}
                {row.label}{" "}
                {row.note && <span className="ms-1 text-xs font-normal text-muted-foreground">{row.note}</span>}
              </span>
              <span dir="ltr" className="text-sm text-foreground tabular-nums">
                {row.text}
              </span>
            </span>
            <span aria-hidden="true" className="mt-1.5 block h-2 w-full rounded-e bg-surface-muted">
              <span
                className="block h-full rounded-e bg-primary"
                style={{ width: max > 0 ? `${(Math.max(row.value, 0) / max) * 100}%` : 0 }}
              />
            </span>
          </>
        );
        const shared = "block w-full rounded-lg px-2 py-1.5 text-start";
        return (
          <li key={row.key}>
            {row.onClick ? (
              <button
                type="button"
                onClick={row.onClick}
                aria-pressed={row.active ?? false}
                title={row.active ? "إلغاء التصفية" : `تصفية التقرير: ${row.label}`}
                className={cn(shared, "hover:bg-surface-muted/60", row.active && "bg-primary-soft hover:bg-primary-soft")}
              >
                {content}
              </button>
            ) : (
              <div className={shared}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
