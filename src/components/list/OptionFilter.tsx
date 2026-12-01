"use client";

import type { OptionList } from "@/components/options/useOptionList";
import { Combobox } from "@/components/ui";
import { SEVERAL_VALUES } from "./columnFilters";

type OptionFilterProps = {
  label: string;
  /** Placeholder when nothing is chosen, e.g. "كل المشاريع". */
  allLabel: string;
  list: OptionList;
  value: string | undefined;
  onChange: (value: string | null) => void;
};

/**
 * A clearable dropdown filter for the `ListPage` toolbar (empty = all). `value` SEVERAL_VALUES: several are
 * chosen in the column header ("عدة قيم مختارة"); picking one here replaces them.
 */
export function OptionFilter({ label, allLabel, list, value, onChange }: OptionFilterProps) {
  const several = value === SEVERAL_VALUES;
  return (
    <Combobox
      aria-label={label}
      placeholder={several ? "عدة قيم مختارة" : allLabel}
      clearable
      options={list.options}
      value={several ? "" : (value ?? "")}
      onChange={(next) => onChange(next || null)}
      loading={list.loading}
      error={list.loadError ? `تعذر تحميل قائمة ${label}` : undefined}
      className="w-full sm:w-56"
    />
  );
}
