"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { ListParams, SortDir } from "@/types/paged";

export type ListStateOptions<TSortBy extends string> = {
  pageSize: number;
  /** Columns the API can sort by; other `?sortBy=` values fall back to the default. */
  sortColumns: readonly TSortBy[];
  defaultSortBy: TSortBy;
  defaultSortDir: SortDir;
  /** Columns whose first click sorts A→Z (text); the others start newest first. */
  ascendingFirst?: readonly TSortBy[];
  /**
   * Extra query-string filters with their allowed values (e.g. `{ status: ["Study", ...] }` → `?status=`).
   * Changing one resets to page 1; an unknown value is removed from the URL and ignored.
   * `undefined` = any value: free text (e.g. a number matched exactly), or allowed values not loaded
   * yet (ids from an options endpoint; the URL value is used as-is until they are known).
   * Pass a memoized object.
   */
  filterValues?: Readonly<Record<string, readonly string[] | undefined>>;
  /**
   * `filterValues` keys that take several values, as repeated params (`?status=A&status=B`, matched with OR).
   * Unknown values are dropped one by one. Pass a constant or memoized array.
   */
  multiValueFilters?: readonly string[];
};

/** A filter change: one value, several (a multi-value key), or null / [] to clear. */
export type FilterChange = string | readonly string[] | null;

export type ListState<TSortBy extends string> = {
  /** Params for the list query (from the URL). */
  params: ListParams<TSortBy>;
  /** Search applied to the list (`?search=`); `searchText` is what is typed in the box. */
  search: string;
  page: number;
  sortBy: TSortBy;
  sortDir: SortDir;
  searchText: string;
  setSearchText: (value: string) => void;
  clearSearch: () => void;
  setPage: (page: number) => void;
  /** Header click: same column flips the direction, a new column starts with its default direction. */
  toggleSort: (column: TSortBy) => void;
  /**
   * After a create: clear search, page 1, default sort (createdAt desc) → the new row is on top.
   * Filters are cleared too, except the `keepFilters` keys (ones the new row matches, e.g. pre-filled).
   */
  showNewest: (options?: { keepFilters?: readonly string[] }) => void;
  /**
   * Current (valid) values of `filterValues` keys (missing = no filter). A multi-value key shows its value only
   * while exactly one is chosen (so single-choice controls can show it); see `multiFilters` for all of them.
   */
  filters: Record<string, string | undefined>;
  /** The (valid) values of each `multiValueFilters` key; [] = no filter. */
  multiFilters: Record<string, string[]>;
  /** Sets (or clears with null / []) a filter and goes to page 1; several values only for a multi-value key. */
  setFilter: (key: string, value: FilterChange) => void;
  /** Sets / clears several filters in one URL update (e.g. one choice spread over two keys) and goes to page 1. */
  setFilters: (values: Record<string, FilterChange>) => void;
  /** Any filter or search is set ("مسح كل التصفيات" is shown). */
  hasActiveFilters: boolean;
  /** Clears every filter and the search at once, page 1 (sort kept). */
  clearAllFilters: () => void;
};

const NO_FILTERS: Readonly<Record<string, readonly string[] | undefined>> = {};
const NO_MULTI_FILTERS: readonly string[] = [];

function parsePage(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/**
 * List state kept in the URL query string (`?search=&page=&sortBy=&sortDir=`), so refresh and
 * back/forward keep it. Search is debounced (400 ms) and resets to page 1.
 * Uses `useSearchParams`, so render it under a Suspense boundary (`ListSuspense`).
 */
export function useListState<TSortBy extends string>({
  pageSize,
  sortColumns,
  defaultSortBy,
  defaultSortDir,
  ascendingFirst = [],
  filterValues = NO_FILTERS,
  multiValueFilters = NO_MULTI_FILTERS,
}: ListStateOptions<TSortBy>): ListState<TSortBy> {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();

  // ---- URL state ----
  const urlSearch = searchParams.get("search") ?? "";
  const page = parsePage(searchParams.get("page"));
  const sortByParam = searchParams.get("sortBy") as TSortBy | null;
  const sortBy = sortByParam && sortColumns.includes(sortByParam) ? sortByParam : defaultSortBy;
  const sortDirParam = searchParams.get("sortDir");
  const sortDir: SortDir = sortDirParam === "asc" || sortDirParam === "desc" ? sortDirParam : defaultSortDir;

  const updateQuery = useCallback(
    (changes: Record<string, string | number | readonly string[] | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(changes)) {
        params.delete(key);
        if (Array.isArray(value)) {
          for (const item of value) if (item) params.append(key, item);
        } else if (value !== null && value !== "") {
          params.set(key, String(value));
        }
      }
      if (params.get("page") === "1") params.delete("page");
      const base = pathname.endsWith("/") ? pathname : `${pathname}/`;
      const query = params.toString();
      router.replace(query ? `${base}?${query}` : base, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // ---- Search (debounced, resets to page 1) ----
  const [searchText, setSearchText] = useState(urlSearch);
  const debouncedSearch = useDebouncedValue(searchText.trim(), 400);
  const lastDebounced = useRef(debouncedSearch);

  // Follow ?search= when it changes from outside (back/forward, a link to this route).
  // Our own updates set the URL to the debounced value, so those are skipped and typing
  // that continued after the debounce is not overwritten. (State adjusted during render,
  // not in an effect, so there is no extra render pass or loop.)
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    if (urlSearch !== debouncedSearch) setSearchText(urlSearch);
  }

  useEffect(() => {
    if (lastDebounced.current === debouncedSearch) return;
    lastDebounced.current = debouncedSearch;
    if (debouncedSearch !== urlSearch) updateQuery({ search: debouncedSearch, page: null });
  }, [debouncedSearch, urlSearch, updateQuery]);

  const clearSearch = useCallback(() => {
    setSearchText("");
    if (urlSearch) updateQuery({ search: null, page: null });
  }, [urlSearch, updateQuery]);

  const setPage = useCallback((next: number) => updateQuery({ page: next }), [updateQuery]);

  const toggleSort = useCallback(
    (column: TSortBy) => {
      const nextDir: SortDir =
        column === sortBy ? (sortDir === "asc" ? "desc" : "asc") : ascendingFirst.includes(column) ? "asc" : "desc";
      updateQuery({ sortBy: column, sortDir: nextDir, page: null });
    },
    [sortBy, sortDir, ascendingFirst, updateQuery]
  );

  // ---- Filters (?{key}=, repeated for multi-value keys) ----
  const { filters, multiFilters, invalidChanges } = useMemo(() => {
    const single: Record<string, string | undefined> = {};
    const multi: Record<string, string[]> = {};
    // Keys whose URL values must be rewritten: unknown values dropped (e.g. a hand-edited `?status=foo`).
    const invalid: Record<string, string[] | null> = {};
    for (const [key, allowed] of Object.entries(filterValues)) {
      const isAllowed = (value: string) => Boolean(value) && (!allowed || allowed.includes(value));
      if (multiValueFilters.includes(key)) {
        const values = searchParams.getAll(key);
        const valid = Array.from(new Set(values.filter(isAllowed)));
        multi[key] = valid;
        single[key] = valid.length === 1 ? valid[0] : undefined;
        if (valid.length !== values.length) invalid[key] = valid;
      } else {
        const value = searchParams.get(key);
        single[key] = value && isAllowed(value) ? value : undefined;
        if (searchParams.has(key) && !single[key]) invalid[key] = null;
      }
    }
    return { filters: single, multiFilters: multi, invalidChanges: invalid };
  }, [filterValues, multiValueFilters, searchParams]);

  useEffect(() => {
    if (Object.keys(invalidChanges).length > 0) updateQuery(invalidChanges);
  }, [invalidChanges, updateQuery]);

  const setFilter = useCallback(
    (key: string, value: FilterChange) => updateQuery({ [key]: value, page: null }),
    [updateQuery]
  );

  const setFilters = useCallback(
    (values: Record<string, FilterChange>) => updateQuery({ ...values, page: null }),
    [updateQuery]
  );

  const hasActiveFilters = urlSearch !== "" || Object.keys(filterValues).some((key) => searchParams.has(key));

  const clearAllFilters = useCallback(() => {
    setSearchText("");
    const cleared = Object.fromEntries(Object.keys(filterValues).map((key) => [key, null]));
    updateQuery({ search: null, page: null, ...cleared });
  }, [filterValues, updateQuery]);

  /** Also clears the filters (except the kept keys), so the new row is not hidden by one. */
  const showNewest = useCallback(
    (options?: { keepFilters?: readonly string[] }) => {
      setSearchText("");
      const kept = options?.keepFilters ?? [];
      const clearedFilters = Object.fromEntries(
        Object.keys(filterValues)
          .filter((key) => !kept.includes(key))
          .map((key) => [key, null])
      );
      updateQuery({ search: null, page: null, sortBy: null, sortDir: null, ...clearedFilters });
    },
    [updateQuery, filterValues]
  );

  const params = useMemo<ListParams<TSortBy>>(
    () => ({ search: urlSearch || undefined, page, pageSize, sortBy, sortDir }),
    [urlSearch, page, pageSize, sortBy, sortDir]
  );

  return {
    params,
    search: urlSearch,
    page,
    sortBy,
    sortDir,
    searchText,
    setSearchText,
    clearSearch,
    setPage,
    toggleSort,
    showNewest,
    filters,
    multiFilters,
    setFilter,
    setFilters,
    hasActiveFilters,
    clearAllFilters,
  };
}
