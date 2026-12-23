"use client";

import Link from "next/link";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatQuantity } from "@/lib/numbers";
import { getFailureMessage, isApiFailure } from "@/utils/apiFailure";
import { MATERIAL_STATES, quantityOrDash, type MaterialsStatus, type MaterialStatusRow } from "./materialsStatus";
import { SummarySection } from "./SummarySection";
import { SummaryTile, type SummaryTileData } from "./SummaryTile";

/** خامات المشاريع filtered to the material and the section's projects. */
function deliveriesHref(materialId: string, projectIds: string[]) {
  const params = new URLSearchParams({ materialId });
  for (const id of projectIds) params.append("projectId", id);
  return `/data/project-materials/?${params}`;
}

function Quantity({ value, danger }: { value: number | null; danger?: boolean }) {
  return (
    <span dir="ltr" className={cn("tabular-nums", danger && "font-bold text-danger")}>
      {quantityOrDash(value)}
    </span>
  );
}

/** نسبة الصرف: a bar (full at 100%) with the real percentage beside it. */
function Percent({ row }: { row: MaterialStatusRow }) {
  if (row.percent === null) return "—";
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className="h-2 w-24 overflow-hidden rounded-full bg-surface-muted">
        <span
          className={cn("block h-full rounded-full", row.state === "exceeded" ? "bg-danger" : "bg-success")}
          style={{ width: `${Math.min(row.percent, 100)}%` }}
        />
      </span>
      <span dir="ltr" className="text-xs tabular-nums">
        {row.percent.toFixed(1)}%
      </span>
    </div>
  );
}

function StateBadge({ row }: { row: MaterialStatusRow }) {
  const state = MATERIAL_STATES.find((item) => item.value === row.state)!;
  return (
    <Badge variant={state.variant}>
      {state.label}
      {row.overrunProjects > 0 && row.projectCount > 1 && ` (مشاريع: ${row.overrunProjects})`}
    </Badge>
  );
}

const HEADERS = ["الخامة", "عدد المشاريع", "التصديق", "المنصرف", "المتبقي", "نسبة الصرف", "الموقف"];

type MaterialsStatusSectionProps = {
  status: MaterialsStatus;
  /** The materials per state; choosing one filters the table. */
  tiles: SummaryTileData[];
  /** The project chosen at the top of the page. */
  pageProjectId: string | undefined;
};

/** موقف الخامات: a tile per state, then approved, dispensed and remaining per material (filtered from the page's top). */
export default function MaterialsStatusSection({ status, tiles, pageProjectId }: MaterialsStatusSectionProps) {
  const { query, rows, projectIds, activeCount } = status;
  const failed = query.isError && !rows;

  return (
    <SummarySection title="موقف الخامات">
      {!failed && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {tiles.map((tile) => (
            <SummaryTile key={tile.key} tile={tile} />
          ))}
        </div>
      )}

      {failed ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 py-4 text-sm text-danger">
          {getFailureMessage(isApiFailure(query.error) ? query.error : undefined)}
          <button type="button" onClick={() => void query.refetch()} className="font-semibold underline">
            إعادة المحاولة
          </button>
        </p>
      ) : !rows ? (
        <div role="status" aria-label="جاري التحميل" className="space-y-2">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-10 animate-pulse rounded-lg bg-surface-muted" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {activeCount > 0 || pageProjectId ? "لا توجد خامات مطابقة للفلتر" : "لا توجد خامات مسجلة للمشاريع"}
        </p>
      ) : (
        <div className="@container/table max-h-[28rem] overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[760px] text-sm table-compact:min-w-0 table-compact:[&_:is(th,td)]:px-2.5 table-compact:[&_thead_th]:whitespace-normal">
            <thead className="sticky top-0 bg-surface-muted text-muted-foreground">
              <tr>
                {HEADERS.map((header) => (
                  <th key={header} scope="col" className="px-4 py-2.5 text-start font-semibold whitespace-nowrap">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.materialId} className="hover:bg-surface-muted/50">
                  <th scope="row" className="px-4 py-2.5 text-start font-semibold">
                    <Link
                      href={deliveriesHref(row.materialId, projectIds)}
                      title={`عرض توريدات ${row.materialName}`}
                      className="rounded text-primary-text hover:underline"
                    >
                      {row.materialName}
                    </Link>
                  </th>
                  <td className="px-4 py-2.5 tabular-nums">{row.projectCount}</td>
                  <td className="px-4 py-2.5">
                    <Quantity value={row.approved} />
                  </td>
                  <td className="px-4 py-2.5">
                    <span dir="ltr" className="tabular-nums">
                      {formatQuantity(row.dispensed)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <Quantity value={row.remaining} danger={row.remaining !== null && row.remaining < 0} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Percent row={row} />
                  </td>
                  <td className="px-4 py-2.5">
                    <StateBadge row={row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </SummarySection>
  );
}
