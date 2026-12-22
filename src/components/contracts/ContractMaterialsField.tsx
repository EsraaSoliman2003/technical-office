"use client";

import { useId } from "react";
import { Controller, useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { Button, Combobox, Input, type ComboboxOption } from "@/components/ui";
import type { MaterialOption } from "@/types/project";
import {
  MAX_CONTRACT_MATERIALS,
  type ContractFormValues,
  type ContractSchemaType,
} from "@/validation/contractSchema";

type ContractMaterialsFieldProps = {
  form: UseFormReturn<ContractFormValues, unknown, ContractSchemaType>;
  options: MaterialOption[];
  loading: boolean;
  /** Message when the options (or the contract's saved materials) could not be loaded. */
  loadError?: string;
  disabled: boolean;
};

/**
 * خامات العقد: rows of (material combobox + سعر الوحدة + الكمية التقديرية + remove). A material chosen in one row is disabled in
 * the others. Max 50 rows. Statements pick their materials and prices from this list.
 */
export function ContractMaterialsField({ form, options, loading, loadError, disabled }: ContractMaterialsFieldProps) {
  const labelId = useId();
  const { control, register, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "materials" });
  const rows = useWatch({ control, name: "materials" });
  const errors = formState.errors.materials;
  const listError = errors?.message ?? errors?.root?.message;

  const chosenIds = (rows ?? []).map((row) => row.materialId);
  const optionsFor = (index: number): ComboboxOption[] =>
    options.map((option) => ({
      value: option.id,
      label: option.name,
      disabled: chosenIds.some((id, other) => other !== index && id === option.id),
    }));

  const full = fields.length >= MAX_CONTRACT_MATERIALS;

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-semibold text-foreground">
          خامات العقد
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {fields.length} من {MAX_CONTRACT_MATERIALS}
        </span>
      </div>

      {loadError && <p className="text-xs text-danger">{loadError}</p>}

      {fields.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-4 text-center text-sm text-muted-foreground">
          {loading ? "جاري التحميل…" : "لم تتم إضافة خامات"}
        </p>
      ) : (
        <>
          {/* The columns' names (on small screens the fields stack, each with its own name). */}
          <div aria-hidden="true" className="hidden gap-2 ps-8 pe-10 text-xs font-semibold text-muted-foreground sm:flex">
            <span className="flex-[2]">الخامة</span>
            <span className="flex-1">سعر الوحدة</span>
            <span className="flex-1">الكمية التقديرية</span>
          </div>
          <ul className="flex flex-col gap-2">
            {fields.map((field, index) => {
              const rowErrors = errors?.[index];
              return (
                <li key={field.id} className="flex items-start gap-2">
                  <span className="mt-3 w-6 shrink-0 text-center text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start">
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
                          className="min-w-0 sm:flex-[2]"
                        />
                      )}
                    />
                    <div className="min-w-0 sm:flex-1">
                      <span aria-hidden="true" className="mb-1 block text-xs font-semibold text-muted-foreground sm:hidden">
                        سعر الوحدة
                      </span>
                      <Input
                        aria-label={`سعر الوحدة ${index + 1}`}
                        placeholder="سعر الوحدة"
                        dir="ltr"
                        inputMode="decimal"
                        autoComplete="off"
                        readOnly={disabled}
                        error={rowErrors?.unitPrice?.message}
                        {...register(`materials.${index}.unitPrice`)}
                      />
                    </div>
                    <div className="min-w-0 sm:flex-1">
                      <span aria-hidden="true" className="mb-1 block text-xs font-semibold text-muted-foreground sm:hidden">
                        الكمية التقديرية
                      </span>
                      <Input
                        aria-label={`الكمية التقديرية ${index + 1}`}
                        placeholder="الكمية التقديرية"
                        dir="ltr"
                        inputMode="decimal"
                        autoComplete="off"
                        readOnly={disabled}
                        error={rowErrors?.estimatedQuantity?.message}
                        {...register(`materials.${index}.estimatedQuantity`)}
                      />
                    </div>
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
        </>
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
          onClick={() => append({ materialId: "", unitPrice: "", estimatedQuantity: "" }, { shouldFocus: true })}
          disabled={disabled || full}
        >
          <Plus size={14} aria-hidden="true" />
          إضافة خامة
        </Button>
      </div>
    </div>
  );
}
