"use client";

import { useId } from "react";
import { Controller, useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { AmountText } from "@/components/list/cells";
import { Button, Combobox, Input, type ComboboxOption } from "@/components/ui";
import { formatAmount } from "@/lib/numbers";
import {
  MAX_STATEMENT_MATERIALS,
  type StatementFormValues,
  type StatementSchemaType,
} from "@/validation/statementSchema";

/** A material the statement can use: one of the contract's (خامات العقد), with the price its line takes. */
export type StatementMaterialChoice = { materialId: string; name: string; unitPrice: number };

type StatementMaterialsFieldProps = {
  form: UseFormReturn<StatementFormValues, unknown, StatementSchemaType>;
  /** The chosen contract's materials (plus the statement's own kept lines); empty before a contract is chosen. */
  choices: StatementMaterialChoice[];
  /** Each row's value (quantity × price, rounded like the API), null while the quantity is invalid. */
  values: (number | null)[];
  contractChosen: boolean;
  loading: boolean;
  loadError?: string;
  disabled: boolean;
};

/**
 * الخامات: rows of (material from the contract's خامات العقد + الكمية; the سعر الوحدة is the contract's, read-only,
 * and the line value is calculated). A material chosen in one row is disabled in the others. Max 20 rows.
 */
export function StatementMaterialsField({
  form,
  choices,
  values,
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

  const full = fields.length >= MAX_STATEMENT_MATERIALS;
  const noChoices = contractChosen && !loading && !loadError && choices.length === 0;

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-semibold text-foreground">
          الخامات
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {fields.length} من {MAX_STATEMENT_MATERIALS}
        </span>
      </div>

      {loadError && <p className="text-xs text-danger">{loadError}</p>}

      {fields.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-4 text-center text-sm text-muted-foreground">
          {!contractChosen
            ? "اختر العقد أولاً"
            : loading
              ? "جاري تحميل خامات العقد…"
              : noChoices
                ? "لا توجد خامات لهذا العقد، أضفها من شاشة العقد"
                : "لم تتم إضافة خامات"}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {fields.map((field, index) => {
            const rowErrors = errors?.[index];
            const price = priceOf(rows?.[index]?.materialId);
            return (
              <li key={field.id} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                <span className="mt-3 w-6 shrink-0 text-center text-xs text-muted-foreground tabular-nums">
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
                      className="min-w-0 flex-[2]"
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
                  error={rowErrors?.quantity?.message}
                  containerClassName="min-w-0 flex-1"
                  {...register(`materials.${index}.quantity`)}
                />
                <div className="mt-2.5 min-w-0 flex-1 text-sm" title="سعر الوحدة (من العقد)">
                  <span className="text-xs text-muted-foreground">سعر الوحدة: </span>
                  <AmountText value={price} />
                </div>
                <div className="mt-2.5 min-w-0 flex-1 text-sm" title="قيمة الخامة">
                  <span className="text-xs text-muted-foreground">القيمة: </span>
                  <AmountText value={values[index] ?? null} />
                </div>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={disabled}
                  aria-label={`إزالة الخامة ${index + 1}`}
                  title="إزالة"
                  className="mt-1.5 rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {listError && (
        <p role="alert" className="text-xs text-danger">
          {listError}
        </p>
      )}

      <div>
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
  );
}
