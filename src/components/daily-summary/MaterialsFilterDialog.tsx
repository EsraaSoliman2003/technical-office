"use client";

import { useId, useState } from "react";
import { MAX_FILTER_VALUES } from "@/components/list/ColumnValueFilter";
import { SegmentedFilter } from "@/components/list/SegmentedFilter";
import type { OptionList } from "@/components/options/useOptionList";
import { Button, Input, Modal } from "@/components/ui";
import { normalizeArabic } from "@/lib/arabicText";
import { MATERIAL_STATES } from "./materialsStatus";

export type MaterialsFilterValues = { projectIds: string[]; materialIds: string[]; state: string | null };

/** A searchable checklist (several = any of them; none = all). */
function CheckList({
  label,
  list,
  values,
  onChange,
}: {
  label: string;
  list: OptionList;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const needle = normalizeArabic(search);
  const visible = list.options.filter((option) => normalizeArabic(option.label).includes(needle));
  const message = list.loading
    ? "جاري التحميل…"
    : list.loadError
      ? "تعذر تحميل القائمة"
      : visible.length === 0
        ? "لا توجد نتائج"
        : null;

  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
        <span id={id} className="font-semibold">
          {label}
        </span>
        <span className="text-xs text-muted-foreground">
          {values.length > 0 ? `المحدد: ${values.length}` : "الكل"}
        </span>
      </div>
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="بحث…"
        aria-label={`البحث في ${label}`}
      />
      <div className="mt-2 h-48 overflow-y-auto rounded-lg border border-border p-1.5">
        {message ? (
          <p className="p-2 text-sm text-muted-foreground">{message}</p>
        ) : (
          visible.map((option) => {
            const checked = values.includes(option.value);
            return (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-muted"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && values.length >= MAX_FILTER_VALUES}
                  onChange={() =>
                    onChange(checked ? values.filter((value) => value !== option.value) : [...values, option.value])
                  }
                />
                <span className="min-w-0 break-words">{option.label}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

type MaterialsFilterDialogProps = {
  initial: MaterialsFilterValues;
  projects: OptionList;
  materials: OptionList;
  /** The project chosen at the top of the page: it applies here too, so no projects are picked in the dialog. */
  pageProjectName: string | undefined;
  onApply: (values: MaterialsFilterValues) => void;
  onClose: () => void;
};

/** فلتر الخامات: projects, materials and the state; applied together with تطبيق. */
export default function MaterialsFilterDialog({
  initial,
  projects,
  materials,
  pageProjectName,
  onApply,
  onClose,
}: MaterialsFilterDialogProps) {
  const [values, setValues] = useState(initial);
  const change = (changes: Partial<MaterialsFilterValues>) => setValues((current) => ({ ...current, ...changes }));

  return (
    <Modal
      open
      title="فلتر الخامات"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() =>
              // Projects are kept while they can't be seen here.
              change({ materialIds: [], state: null, ...(pageProjectName ? {} : { projectIds: [] }) })
            }
          >
            مسح الكل
          </Button>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => onApply(values)}>تطبيق</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-semibold">الموقف</p>
          <SegmentedFilter
            label="تصفية حسب الموقف"
            items={[{ value: null, label: "الكل" }, ...MATERIAL_STATES]}
            value={values.state}
            onChange={(state) => change({ state })}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <CheckList
            label="الخامة"
            list={materials}
            values={values.materialIds}
            onChange={(materialIds) => change({ materialIds })}
          />
          {pageProjectName ? (
            <div>
              <p className="mb-2 text-sm font-semibold">المشروع</p>
              <p className="rounded-lg bg-surface-muted p-3 text-sm text-muted-foreground">
                المشروع محدد من أعلى الصفحة: <span className="font-semibold text-foreground">{pageProjectName}</span>
              </p>
            </div>
          ) : (
            <CheckList
              label="المشروع"
              list={projects}
              values={values.projectIds}
              onChange={(projectIds) => change({ projectIds })}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
