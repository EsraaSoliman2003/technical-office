"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatAmount } from "@/lib/numbers";

export type SectionTotal = { count: number; value: number };

/** إجمالي العدد and إجمالي القيمة ("…" while loading); `compact`: inside a stage's card. */
export function TotalPills({ total, compact = false }: { total: SectionTotal | undefined; compact?: boolean }) {
  const pill = cn("rounded-lg bg-surface-muted text-muted-foreground", compact ? "px-2 py-1" : "px-3 py-1");
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact ? "text-xs" : "text-sm")} aria-live="polite">
      <span className={pill}>
        {compact ? "العدد" : "إجمالي العدد"}:{" "}
        <span dir="ltr" className="font-bold text-foreground tabular-nums">
          {total ? total.count : "…"}
        </span>
      </span>
      <span className={pill}>
        {compact ? "القيمة" : "إجمالي القيمة"}:{" "}
        <span dir="ltr" className="font-bold text-foreground tabular-nums">
          {total ? formatAmount(total.value) : "…"}
        </span>
      </span>
    </div>
  );
}

/** A titled card of the home page; `aside`: beside the title (e.g. the totals). */
export function SummarySection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-border bg-surface p-4 shadow-sm md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={id} className="flex items-center gap-2 text-base font-bold text-foreground">
          <span className="h-2 w-2 rotate-45 bg-accent" aria-hidden="true" />
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
