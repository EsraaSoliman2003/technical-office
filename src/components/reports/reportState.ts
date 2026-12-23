import type { ListState } from "@/components/list/useListState";

/** Link to a list page with filters, e.g. `/contracts/?contractNumber=12`. */
export function listHref(path: string, params: Record<string, string>) {
  return `${path}?${new URLSearchParams(params)}`;
}

/** Clears the report's filters and search but keeps the chosen table (view) and its sort. */
export function clearReportFilters(list: ListState<string>, keys: readonly string[]) {
  list.clearSearch();
  list.setFilters({ search: null, ...Object.fromEntries(keys.map((key) => [key, null])) });
}

/** From after to (both "yyyy-MM-dd"). */
export function isRangeInvalid(from: string | undefined, to: string | undefined) {
  return Boolean(from && to && from > to);
}
