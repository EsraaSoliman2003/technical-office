"use client";

import type { ReactNode } from "react";
import type { OptionList } from "@/components/options/useOptionList";
import { formatAmount, formatDateOnly, formatQuantity } from "@/lib/numbers";
import AttachmentsColumnFilter from "./AttachmentsColumnFilter";
import ColumnValueFilter from "./NewColumnValueFilter";
import RangeColumnFilter, { type RangeKind } from "./RangeColumnFilter";
import TextColumnFilter from "./NewTextColumnFilter";
import type { ListState } from "./useListState";

/**
 * One column header's filter, sent to the server as URL filters (backend task 015):
 * - `values`: a checklist of ids / statuses (options from an options endpoint or `/meta`), several → `?key=a&key=b`;
 * - `text`: contains (or `exact`), `?key=…`;
 * - `range`: من / إلى, `?{minKey}=&{maxKey}=` (both inclusive);
 * - `attachments`: `?hasAttachments=true|false`.
 * `key` identifies the header (`header(key)`); for a range it is any name (e.g. the column's).
 */
export type ColumnFilterSpec =
  | { kind: "values"; key: string; label: string; list: OptionList }
  | { kind: "text"; key: string; label: string; exact?: boolean; ltr?: boolean }
  | { kind: "range"; key: string; label: string; range: RangeKind; minKey: string; maxKey: string }
  | { kind: "attachments"; key: string; label: string };

/** The filter part of a `useListState` result. */
type FilterState = Pick<ListState<string>, "filters" | "multiFilters" | "setFilter" | "setFilters">;

/** Shown by single-choice controls (toolbar / counters) while several values are chosen in a header. */
export const SEVERAL_VALUES = "__several__";

/** The `useListState` options for these filters (merge with the page's other filters). */
export function columnFilterOptions(specs: readonly ColumnFilterSpec[]) {
  const filterValues: Record<string, readonly string[] | undefined> = {};
  const multiValueFilters: string[] = [];
  for (const spec of specs) {
    if (spec.kind === "values") {
      filterValues[spec.key] = spec.list.ids;
      multiValueFilters.push(spec.key);
    } else if (spec.kind === "range") {
      filterValues[spec.minKey] = undefined;
      filterValues[spec.maxKey] = undefined;
    } else if (spec.kind === "attachments") {
      filterValues[spec.key] = ["true", "false"];
    } else {
      filterValues[spec.key] = undefined;
    }
  }
  return { filterValues, multiValueFilters };
}

/** A URL bound that is a real value of its kind (anything else is not sent). */
function boundOf(kind: RangeKind, value: string | undefined) {
  if (!value) return undefined;
  const ok = kind === "date" ? /^\d{4}-\d{2}-\d{2}$/.test(value) : /^\d+(\.\d+)?$/.test(value);
  return ok ? value : undefined;
}

function formatBound(kind: RangeKind, value: string) {
  if (kind === "date") return formatDateOnly(value);
  const number = Number(value);
  if (kind === "quantity") return formatQuantity(number);
  return kind === "percent" ? `${formatAmount(number)}%` : formatAmount(number);
}

/** A range's bounds from the URL: valid ones only, and none when من > إلى (the API would reject them). */
function rangeOf(list: FilterState, spec: Extract<ColumnFilterSpec, { kind: "range" }>) {
  const min = boundOf(spec.range, list.filters[spec.minKey]);
  const max = boundOf(spec.range, list.filters[spec.maxKey]);
  const inverted =
    min !== undefined && max !== undefined && (spec.range === "date" ? min > max : Number(min) > Number(max));
  return inverted ? { min: undefined, max: undefined } : { min, max };
}

/**
 * The header filters of a list page, from the URL (`useListState`): the request `params`, each column's
 * `header(key)` control, the `printFilters` line entries (Arabic) and the `waiting` entries for
 * `waitingForOptions` (a chosen id waits for its list, so unknown ones are dropped first).
 */
export function columnFilters(state: FilterState, specs: readonly ColumnFilterSpec[]) {
  const params: Record<string, string | string[] | undefined> = {};
  const printFilters: [label: string, value: string | undefined][] = [];
  const waiting: [value: string | undefined, list: OptionList][] = [];
  const controls = new Map<string, ReactNode>();

  for (const spec of specs) {
    if (spec.kind === "values") {
      const values = state.multiFilters[spec.key] ?? [];
      params[spec.key] = values.length > 0 ? values : undefined;
      waiting.push([values[0], spec.list]);
      printFilters.push([
        spec.label,
        values.length > 0 ? values.map((value) => spec.list.nameOf(value) ?? value).join("، ") : undefined,
      ]);
      controls.set(
        spec.key,
        <ColumnValueFilter
          label={spec.label}
          list={spec.list}
          values={values}
          onChange={(next) => state.setFilter(spec.key, next)}
        />
      );
    } else if (spec.kind === "text") {
      const value = state.filters[spec.key];
      params[spec.key] = value;
      printFilters.push([spec.label, value ? `"${value}"` : undefined]);
      controls.set(
        spec.key,
        <TextColumnFilter
          label={spec.label}
          value={value}
          exact={spec.exact}
          ltr={spec.ltr}
          onChange={(next) => state.setFilter(spec.key, next)}
        />
      );
    } else if (spec.kind === "range") {
      const { min, max } = rangeOf(state, spec);
      params[spec.minKey] = min;
      params[spec.maxKey] = max;
      const text =
        min && max
          ? `من ${formatBound(spec.range, min)} إلى ${formatBound(spec.range, max)}`
          : min
            ? `من ${formatBound(spec.range, min)}`
            : max
              ? `حتى ${formatBound(spec.range, max)}`
              : undefined;
      printFilters.push([spec.label, text]);
      controls.set(
        spec.key,
        <RangeColumnFilter
          label={spec.label}
          kind={spec.range}
          min={min}
          max={max}
          onChange={(nextMin, nextMax) => state.setFilters({ [spec.minKey]: nextMin, [spec.maxKey]: nextMax })}
        />
      );
    } else {
      const value = state.filters[spec.key];
      params[spec.key] = value;
      printFilters.push([spec.label, value === "true" ? "يوجد" : value === "false" ? "لا يوجد" : undefined]);
      controls.set(
        spec.key,
        <AttachmentsColumnFilter
          label={spec.label}
          value={value}
          onChange={(next) => state.setFilter(spec.key, next)}
        />
      );
    }
  }

  return {
    params,
    printFilters,
    waiting,
    /** The header control of the filter with this `key`. */
    header: (key: string) => controls.get(key),
  };
}

/** A single-choice control's value for a multi-value key: the one value, SEVERAL_VALUES, or undefined. */
export function singleChoiceOf(list: FilterState, key: string) {
  const values = list.multiFilters[key] ?? [];
  return values.length > 1 ? SEVERAL_VALUES : values[0];
}
