"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import type { OptionList } from "@/components/options/useOptionList";
import { normalizeArabic } from "@/lib/arabicText";
import ColumnFilterButton from "./ColumnFilterButton";
import FilterPopover from "./FilterPopover";

/** The API takes at most 50 values per filter. */
export const MAX_FILTER_VALUES = 50;

type ColumnValueFilterProps = {
  label: string;
  /** All the choices, from an options endpoint or `/meta` (never from the loaded rows). */
  list: OptionList;
  /** The chosen values (from the URL). */
  values: readonly string[];
  /** Applied at once (each tick), to the URL → the server. */
  onChange: (values: string[]) => void;
};

/**
 * A column header's value checklist (ids / statuses): search inside it (Arabic-normalized), تحديد الكل
 * (the visible choices, at most 50) and مسح. Several values match any of them (OR).
 */
export default function ColumnValueFilter({ label, list, values, onChange }: ColumnValueFilterProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState("");
  const needle = normalizeArabic(search);
  const visible = needle
    ? list.options.filter((option) => normalizeArabic(option.label).includes(needle))
    : list.options;
  const selectAll = Array.from(new Set([...values, ...visible.map((option) => option.value)]));
  const tooMany = selectAll.length > MAX_FILTER_VALUES;

  const close = () => {
    setAnchor(null);
    setSearch("");
  };

  const toggle = (value: string) =>
    onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);

  return (
    <>
      <ColumnFilterButton
        label={label}
        active={values.length > 0}
        expanded={anchor !== null}
        count={values.length}
        onClick={(button) => (anchor ? close() : setAnchor(button))}
      />
      {anchor && (
        <FilterPopover
          anchor={anchor}
          ariaLabel={`تصفية ${label}`}
          className="w-72 rounded-xl border border-border bg-surface p-3 text-foreground shadow-lg"
          onClose={close}
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <strong className="text-xs font-semibold">{label}</strong>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={tooMany || visible.length === 0 || list.loading}
                title={tooMany ? `يمكن اختيار ${MAX_FILTER_VALUES} قيمة كحد أقصى؛ ضيّق البحث أولًا` : undefined}
                className="text-xs font-medium text-primary-text hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                onClick={() => onChange(selectAll)}
              >
                تحديد الكل
              </button>
              {values.length > 0 && (
                <button
                  type="button"
                  className="text-xs font-medium text-primary-text hover:underline"
                  onClick={() => onChange([])}
                >
                  مسح
                </button>
              )}
            </div>
          </div>
          <label className="mb-2 flex items-center gap-2 rounded-lg border border-border bg-surface px-2">
            <Search size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <input
              type="search"
              autoFocus
              value={search}
              placeholder="البحث في القيم..."
              aria-label={`البحث في قيم ${label}`}
              className="filter-search-input h-9 min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground"
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="max-h-56 overflow-y-auto">
            {list.loading ? (
              <p className="py-2 text-xs text-muted-foreground">جارٍ تحميل القيم...</p>
            ) : list.loadError ? (
              <p className="py-2 text-xs text-danger">تعذر تحميل القيم</p>
            ) : visible.length > 0 ? (
              visible.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-xs hover:bg-surface-muted"
                >
                  <input
                    type="checkbox"
                    checked={values.includes(option.value)}
                    disabled={!values.includes(option.value) && values.length >= MAX_FILTER_VALUES}
                    onChange={() => toggle(option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              ))
            ) : (
              <p className="py-2 text-xs text-muted-foreground">لا توجد قيم مطابقة</p>
            )}
          </div>
          {values.length > 0 && (
            <p className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
              المحدد: <span className="tabular-nums">{values.length}</span>
            </p>
          )}
        </FilterPopover>
      )}
    </>
  );
}
