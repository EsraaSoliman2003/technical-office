import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Meter } from "./Meter";

type StatCardProps = {
  label: string;
  icon: LucideIcon;
  /** undefined while loading. */
  value: string | undefined;
  /** A smaller line under the value. */
  note?: ReactNode;
  /** Shows a bar under the value (e.g. نسبة المنصرف). */
  percent?: number | null;
};

/** One headline number of a report. */
export function StatCard({ label, icon: Icon, value, note, percent }: StatCardProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted-foreground">{label}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
          <Icon size={17} aria-hidden="true" />
        </span>
      </div>
      {value === undefined ? (
        <span className="h-7 w-28 animate-pulse rounded bg-surface-muted" aria-label="جاري التحميل" />
      ) : (
        <p dir="ltr" className="text-end text-xl font-bold break-words text-foreground tabular-nums">
          {value}
        </p>
      )}
      {percent !== undefined && percent !== null && <Meter percent={percent} />}
      {note && value !== undefined && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
