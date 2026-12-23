import { PercentText } from "@/components/list/cells";
import { cn } from "@/lib/cn";
import { formatAmount } from "@/lib/numbers";

/** A thin 0–100 bar (its number is always written beside it); above 100 it is full and red. */
export function Meter({ percent, className }: { percent: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-surface-muted", className)}>
      <span
        className={cn("block h-full rounded-full", percent > 100 ? "bg-danger" : "bg-primary")}
        style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }}
      />
    </span>
  );
}

/** A table cell's percentage with its bar, or "—". */
export function PercentBar({ value }: { value: number | null }) {
  if (value === null) return "—";
  return (
    <span className="flex min-w-32 items-center gap-2">
      <span dir="ltr" className={cn("w-16 shrink-0 tabular-nums", value > 100 && "font-semibold text-danger")}>
        {formatAmount(value)}%
      </span>
      <Meter percent={value} />
    </span>
  );
}

/** "63.20% من قيمة العقود", or "لا توجد نسبة" without a value to compare with. */
export function PercentNote({ value, of }: { value: number | null | undefined; of: string }) {
  if (value === null || value === undefined) return "لا توجد نسبة";
  return (
    <>
      <PercentText value={value} /> {of}
    </>
  );
}
