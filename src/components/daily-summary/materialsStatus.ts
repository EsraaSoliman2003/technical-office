import { skipToken } from "@reduxjs/toolkit/query";
import type { ListState } from "@/components/list/useListState";
import { waitingForOptions, type OptionList } from "@/components/options/useOptionList";
import type { BadgeVariant } from "@/components/ui";
import { formatQuantity } from "@/lib/numbers";
import { useMaterialsStatusQuery } from "@/rtk/endpoints/materialDeliveryApi";
import type { MaterialStatusItem } from "@/types/materialDelivery";

export type MaterialState = "within" | "exceeded" | "unset";

export const MATERIAL_STATES: { value: MaterialState; label: string; variant: BadgeVariant }[] = [
  { value: "within", label: "ضمن التصديق", variant: "success" },
  { value: "exceeded", label: "متجاوز التصديق", variant: "danger" },
  { value: "unset", label: "بدون تصديق", variant: "neutral" },
];
export const MATERIAL_STATE_VALUES = MATERIAL_STATES.map((state) => state.value);

export type MaterialStatusRow = MaterialStatusItem & {
  /** null when no project lists the material (nothing approved). */
  remaining: number | null;
  /** Dispensed as a percentage of approved; null when nothing is approved. */
  percent: number | null;
  state: MaterialState;
};

function toRow(item: MaterialStatusItem): MaterialStatusRow {
  if (item.approved === null) return { ...item, remaining: null, percent: null, state: "unset" };
  // In integer thousandths (quantities have 3 decimals), so equal totals leave exactly 0.
  const remaining = (Math.round(item.approved * 1000) - Math.round(item.dispensed * 1000)) / 1000;
  return {
    ...item,
    remaining,
    percent: item.approved > 0 ? (item.dispensed / item.approved) * 100 : null,
    // An overrun in one project counts even when the total is still within the approved total.
    state: item.overrunProjects > 0 || remaining < 0 ? "exceeded" : "within",
  };
}

export const quantityOrDash = (value: number | null) => (value === null ? "—" : formatQuantity(value));

/** The rows and filters of موقف الخامات. A project chosen at the top of the page wins over the section's projects. */
export function useMaterialsStatus(
  list: Pick<ListState<string>, "filters" | "multiFilters">,
  pageProjectId: string | undefined,
  pageWaiting: boolean,
  projects: OptionList,
  materials: OptionList
) {
  const ownProjectIds = list.multiFilters.materialProjectId ?? [];
  const materialIds = list.multiFilters.materialId ?? [];
  const state = list.filters.materialState as MaterialState | undefined;
  const projectIds = pageProjectId ? [pageProjectId] : ownProjectIds;

  const waiting =
    pageWaiting ||
    waitingForOptions([
      [ownProjectIds[0], projects],
      [materialIds[0], materials],
    ]);
  const query = useMaterialsStatusQuery(waiting ? skipToken : { projectId: projectIds, materialId: materialIds });
  const allRows = query.currentData?.map(toRow);
  const rows = allRows?.filter((row) => !state || row.state === state);
  /** Materials per state, whatever state is chosen (undefined while loading). */
  const countOf = (value?: MaterialState) => allRows?.filter((row) => !value || row.state === value).length;

  return {
    query,
    rows,
    countOf,
    projectIds,
    ownProjectIds,
    materialIds,
    state,
    activeCount: (pageProjectId ? 0 : ownProjectIds.length) + materialIds.length + (state ? 1 : 0),
  };
}

export type MaterialsStatus = ReturnType<typeof useMaterialsStatus>;
