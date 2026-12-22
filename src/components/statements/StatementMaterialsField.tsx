"use client";

import { useId, type ReactNode } from "react";
import { Controller, useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { AmountText } from "@/components/list/cells";
import { Badge, Button, Combobox, Input, type ComboboxOption } from "@/components/ui";
import { cn } from "@/lib/cn";
import { checkDecimal, formatAmount, formatQuantity, parseDecimal } from "@/lib/numbers";
import type { StatementLegacyMaterial } from "@/types/statement";
import {
  MAX_STATEMENT_MATERIALS,
  type StatementFormValues,
  type StatementSchemaType,
} from "@/validation/statementSchema";

/** A material the statement can use: one of the contract's (خامات العقد), with the price its line takes. */
export type StatementMaterialChoice = {
  materialId: string;
  name: string;
  unitPrice: number;
  /** الكمية التقديرية in the contract: the most one statement may take (null = no limit). */
  maxQuantity: number | null;
  /** The quantity this statement already has saved: always accepted, even above a later limit. */
  savedQuantity: number | null;
};

/** The error of a typed quantity above the contract's الكمية التقديرية (undefined = fine or not a valid number yet). */
export function overEstimateMessage(quantity: string, choice: StatementMaterialChoice | undefined) {
  if (!choice || choice.maxQuantity === null || checkDecimal(quantity, 3) !== "ok") return undefined;
  const value = parseDecimal(quantity);
  if (value === null || value <= choice.maxQuantity || value === choice.savedQuantity) return undefined;
  return `الكمية يجب ألا تتجاوز الكمية التقديرية في العقد (${formatQuantity(choice.maxQuantity)})`;
}

type StatementMaterialsFieldProps = {
  form: UseFormReturn<StatementFormValues, unknown, StatementSchemaType>;
  /** The chosen contract's materials (plus the statement's own kept lines); empty before a contract is chosen. */
  choices: StatementMaterialChoice[];
  /** Each row's value (quantity × price, rounded like the API), null while the quantity is invalid. */
  values: (number | null)[];
  /** Each row's "above الكمية التقديرية" error, if any. */
  limitErrors: (string | undefined)[];
  /** خامات سابقة: read-only rows at the bottom, still counted in the total. */
  legacy: StatementLegacyMaterial[];
  /** إجمالي الخامات (lines + legacy). */
  total: number | null;
  contractChosen: boolean;
  loading: boolean;
  loadError?: string;
  disabled: boolean;
};

/** The same columns for the header, every row and the footer (sm and up): # | الخامة | الكمية | السعر | القيمة | ×. */
const GRID =
  "sm:grid sm:grid-cols-[2rem_minmax(12rem,2fr)_minmax(8rem,1fr)_minmax(7rem,1fr)_minmax(8rem,1fr)_2.5rem] sm:items-start sm:gap-3";

const LEGACY_TOOLTIP = "محفوظة قبل خامات العقد، تُحسب في الإجمالي";

/** A read-only number cell: label/value pair on mobile, end-aligned value in its column on desktop. */
function NumberCell({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 sm:block sm:pt-2.5 sm:text-end">
      <span className="text-xs text-muted-foreground sm:hidden">{label}</span>
      <span className={cn("text-sm", strong ? "font-bold text-foreground" : "text-foreground")}>{children}</span>
    </div>
  );
}

/**
 * الخامات: one table of rows (material from the contract's خامات العقد + الكمية; سعر الوحدة is the contract's,
 * read-only, the contract's الكمية التقديرية is the most الكمية can be, and the line value is calculated), then the خامات سابقة rows and the إجمالي الخامات footer. Rows are
 * cards on small screens. A material chosen in one row is disabled in the others. Max 20 rows.
 */
export function StatementMaterialsField({
  form,
  choices,
  values,
  limitErrors,
  legacy,
  total,
  contractChosen,
  loading,
  loadError,
  disabled,
}: StatementMaterialsFieldProps) {
  const labelId = useId();
  const { control, register, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "materials" });
  const rows = useWatch({ control, name: "materials" });
  const errors = formState.errors.materials;
  const listError = errors?.message ?? errors?.root?.message;

  const chosenIds = (rows ?? []).map((row) => row.materialId);
  const optionsFor = (index: number): ComboboxOption[] =>
    choices.map((choice) => ({
      value: choice.materialId,
      label: `${choice.name} — ${formatAmount(choice.unitPrice)}`,
      disabled: chosenIds.some((id, other) => other !== index && id === choice.materialId),
    }));
  const priceOf = (materialId: string | undefined) =>
    choices.find((choice) => choice.materialId === materialId)?.unitPrice ?? null;

  const hintOf = (materialId: string | undefined) => {
    const max = choices.find((choice) => choice.materialId === materialId)?.maxQuantity ?? null;
    return max === null ? undefined : `الحد الأقصى: ${formatQuantity(max)}`;
  };

  const full = fields.length >= MAX_STATEMENT_MATERIALS;
  const noChoices = contractChosen && !loading && !loadError && choices.length === 0;
  const emptyText = !contractChosen
    ? "اختر العقد أولاً"
    : loading
      ? "جاري تحميل خامات العقد…"
      : noChoices
        ? "لا توجد خامات لهذا العقد، أضفها من شاشة العقد"
        : "لم تتم إضافة خامات";

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-semibold text-foreground">
          الخامات
        </span>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            {fields.length} من {MAX_STATEMENT_MATERIALS}
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => append({ materialId: "", quantity: "" }, { shouldFocus: true })}
            disabled={disabled || full || !contractChosen || loading || choices.length === 0}
          >
            <Plus size={14} aria-hidden="true" />
            إضافة خامة
          </Button>
        </div>
      </div>

      {loadError && <p className="text-xs text-danger">{loadError}</p>}

      <div className="overflow-hidden rounded-xl border border-border">
        {/* Header (desktop only). */}
        <div
          aria-hidden="true"
          className={cn(
            "hidden border-b border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-muted-foreground",
            GRID
          )}
        >
          <span className="text-center">#</span>
          <span>الخامة</span>
          <span>الكمية</span>
          <span className="text-end">
            سعر الوحدة <span className="font-normal">(من العقد)</span>
          </span>
          <span className="text-end">القيمة</span>
          <span />
        </div>

        <ul className="divide-y divide-border">
          {fields.length === 0 && legacy.length === 0 && (
            <li className="px-4 py-5 text-center text-sm text-muted-foreground">{emptyText}</li>
          )}

          {fields.map((field, index) => {
            const rowErrors = errors?.[index];
            return (
              <li key={field.id} className={cn("relative flex flex-col gap-2 p-3", GRID)}>
                <span className="text-xs text-muted-foreground tabular-nums sm:pt-3 sm:text-center">
                  <span className="sm:hidden">الخامة </span>
                  {index + 1}
                </span>
                <Controller
                  control={control}
                  name={`materials.${index}.materialId`}
                  render={({ field: { value, onChange, onBlur, ref } }) => (
                    <Combobox
                      aria-label={`الخامة ${index + 1}`}
                      placeholder="اختر الخامة"
                      options={optionsFor(index)}
                      value={value}
                      onChange={onChange}
                      onBlur={onBlur}
                      inputRef={ref}
                      loading={loading}
                      disabled={disabled}
                      error={rowErrors?.materialId?.message}
                      portalList
                      className="min-w-0"
                    />
                  )}
                />
                <Input
                  aria-label={`الكمية ${index + 1}`}
                  placeholder="الكمية"
                  dir="ltr"
                  inputMode="decimal"
                  autoComplete="off"
                  readOnly={disabled}
                  error={rowErrors?.quantity?.message ?? limitErrors[index]}
                  hint={hintOf(rows?.[index]?.materialId)}
                  containerClassName="min-w-0"
                  {...register(`materials.${index}.quantity`)}
                />
                <NumberCell label="سعر الوحدة (من العقد)">
                  <AmountText value={priceOf(rows?.[index]?.materialId)} />
                </NumberCell>
                <NumberCell label="القيمة" strong>
                  <AmountText value={values[index] ?? null} />
                </NumberCell>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={disabled}
                  aria-label={`إزالة الخامة ${index + 1}`}
                  title="إزالة"
                  className="absolute end-2 top-2 rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-50 sm:static sm:mt-0.5"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}

          {legacy.map((line, index) => (
            <li
              key={`legacy-${index}`}
              title={LEGACY_TOOLTIP}
              className={cn("flex flex-col gap-2 bg-surface-muted/40 p-3", GRID)}
            >
              <span className="hidden sm:block" />
              <span className="flex items-center gap-2 text-sm text-foreground sm:pt-2.5">
                {line.name}
                <Badge title={LEGACY_TOOLTIP}>سابقة</Badge>
              </span>
              <NumberCell label="الكمية">—</NumberCell>
              <NumberCell label="سعر الوحدة">—</NumberCell>
              <NumberCell label="القيمة" strong>
                <AmountText value={line.value} />
              </NumberCell>
              <span className="hidden sm:block" />
            </li>
          ))}
        </ul>

        {/* Footer: إجمالي الخامات under القيمة. */}
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-t border-border bg-surface-muted px-3 py-2.5",
            GRID
          )}
        >
          <span className="hidden sm:block" />
          <span className="text-sm font-semibold text-foreground sm:col-span-3">إجمالي الخامات</span>
          <span className="text-sm font-bold text-foreground sm:text-end">
            <AmountText value={total} />
          </span>
          <span className="hidden sm:block" />
        </div>
      </div>

      {listError && (
        <p role="alert" className="text-xs text-danger">
          {listError}
        </p>
      )}
    </div>
  );
}
