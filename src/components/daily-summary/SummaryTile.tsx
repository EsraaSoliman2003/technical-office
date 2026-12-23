"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatAmount } from "@/lib/numbers";

export type SummaryTileData = {
  key: string;
  label: string;
  /** undefined while loading. */
  count: number | undefined;
  /** The money value under the count (undefined while loading); only on tiles with `withValue`. */
  value?: number;
  /** Show the القيمة line (the contract sections; not الجوابات). */
  withValue?: boolean;
  /** The matching filtered list. */
  href: string;
  /** "الكل" tiles: no 0 / > 0 colour. */
  neutral?: boolean;
  /** More of these is good (e.g. ضمن التصديق): always green. */
  good?: boolean;
  /** Tiles that filter this page: whether this one is applied (the page then stays where it is). */
  active?: boolean;
};

const base =
  "flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-center transition-colors";

/** Tone like the old screen: 0 → green (nothing waiting), > 0 → amber (needs attention), الكل → neutral. */
function toneOf(tile: SummaryTileData) {
  if (tile.neutral || tile.count === undefined)
    return "border-border bg-surface text-foreground hover:bg-surface-muted";
  return tile.count === 0 || tile.good
    ? "border-success/30 bg-success-soft text-success hover:border-success/60"
    : "border-accent/40 bg-accent-soft text-accent-text hover:border-accent/70";
}

/** One counter: its label, the big count and (contract sections) the value, a link to the matching filtered list. */
export function SummaryTile({ tile }: { tile: SummaryTileData }) {
  const loading = tile.count === undefined || (tile.withValue && tile.value === undefined);
  const description = loading
    ? "جاري التحميل"
    : tile.withValue
      ? `العدد ${tile.count}، القيمة ${formatAmount(tile.value ?? 0)}`
      : String(tile.count);
  return (
    <Link
      href={tile.href}
      scroll={tile.active === undefined}
      aria-current={tile.active || undefined}
      aria-label={`${tile.label}: ${description}`}
      className={cn(
        base,
        toneOf(tile),
        tile.active && "ring-2 ring-primary/40",
        "focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
      )}
    >
      <span className="text-sm font-semibold">{tile.label}</span>
      {tile.count === undefined ? (
        <span aria-hidden="true" className="h-7 w-12 animate-pulse rounded bg-surface-muted" />
      ) : (
        <span dir="ltr" className="text-2xl font-bold tabular-nums">
          {tile.count}
        </span>
      )}
      {tile.withValue &&
        (tile.value === undefined ? (
          <span aria-hidden="true" className="h-4 w-20 animate-pulse rounded bg-surface-muted" />
        ) : (
          <span dir="ltr" className="max-w-full text-xs font-medium break-words tabular-nums opacity-80" title="القيمة">
            {formatAmount(tile.value)}
          </span>
        ))}
    </Link>
  );
}

/** Skeleton tiles while the labels (meta) load (`withValue`: with the القيمة line, so the height doesn't jump). */
export function SkeletonTiles({ count, withValue = false }: { count: number; withValue?: boolean }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} aria-hidden="true" className={cn(base, "border-border bg-surface")}>
      <span className="h-4 w-16 animate-pulse rounded bg-surface-muted" />
      <span className="h-7 w-12 animate-pulse rounded bg-surface-muted" />
      {withValue && <span className="h-4 w-20 animate-pulse rounded bg-surface-muted" />}
    </div>
  ));
}
