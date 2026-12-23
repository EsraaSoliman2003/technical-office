"use client";

import Link from "next/link";
import { SummarySection, TotalPills, type SectionTotal } from "./SummarySection";
import { SkeletonTiles, SummaryTile, type SummaryTileData } from "./SummaryTile";

/** One مرحلة العقد: its totals and a tile per موقف inside it. */
export type StageGroup = {
  key: string;
  label: string;
  total: SectionTotal;
  /** The contracts of the stage; none for contracts without a stage (the list can't filter them). */
  href: string | undefined;
  tiles: SummaryTileData[];
};

// One row per stage on desktop: its name and totals, then its tiles over the rest of the width.
const rowClass =
  "flex flex-col gap-3 rounded-xl border border-border bg-surface-muted/30 p-3 lg:flex-row lg:items-center lg:gap-4";
const headClass = "flex flex-wrap items-center justify-between gap-2 lg:w-44 lg:shrink-0 lg:flex-col lg:items-start";
const tilesClass = "grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-2";

/** موقف العقد: the contracts per مرحلة العقد, then per موقف inside each one. `stages`: undefined while loading. */
export default function ContractStagesSection({
  title,
  total,
  stages,
}: {
  title: string;
  total: SectionTotal | undefined;
  stages: StageGroup[] | undefined;
}) {
  return (
    <SummarySection title={title} aside={<TotalPills total={total} />}>
      <div className="space-y-3">
        {stages
          ? stages.map((stage) => (
              <div key={stage.key} role="group" aria-label={stage.label} className={rowClass}>
                <div className={headClass}>
                  <h3 className="text-sm font-bold text-foreground">
                    {stage.href ? (
                      <Link href={stage.href} title={`عرض عقود ${stage.label}`} className="rounded hover:underline">
                        {stage.label}
                      </Link>
                    ) : (
                      stage.label
                    )}
                  </h3>
                  <TotalPills total={stage.total} compact />
                </div>
                <div className={tilesClass}>
                  {stage.tiles.map((tile) => (
                    <SummaryTile key={tile.key} tile={tile} />
                  ))}
                </div>
              </div>
            ))
          : [3, 3, 3, 5, 1].map((tiles, index) => (
              <div key={index} className={rowClass}>
                <div aria-hidden="true" className={headClass}>
                  <span className="h-6 w-24 animate-pulse rounded bg-surface-muted" />
                </div>
                <div className={tilesClass}>
                  <SkeletonTiles count={tiles} withValue />
                </div>
              </div>
            ))}
      </div>
    </SummarySection>
  );
}
