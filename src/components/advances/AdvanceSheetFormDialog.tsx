"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle, FileSearch } from "lucide-react";
import { toast } from "sonner";
import { ContractNumberField, ContractSummaryFields, useContractSummary } from "@/components/contracts/ContractSummary";
import { ComboboxField, DateField, DecimalField, SelectField } from "@/components/form/fields";
import { FormSection } from "@/components/form/FormSection";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { useLabeledList, useOptionList } from "@/components/options/useOptionList";
import { Button, Input, Modal } from "@/components/ui";
import { formatAmount, parseDecimal } from "@/lib/numbers";
import {
  advanceSheetApi,
  advanceSheetGoneTags,
  useAdvanceSheetMetaQuery,
  useCreateAdvanceSheetMutation,
  useGetContractAdvanceSheetQuery,
  useUpdateAdvanceSheetMutation,
} from "@/rtk/endpoints/advanceSheetApi";
import { useContractMetaQuery, useContractOptionsQuery } from "@/rtk/endpoints/contractApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { AdvanceSheetItem, SaveAdvanceSheetRequest } from "@/types/advanceSheet";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import {
  getAdvanceSheetSchema,
  type AdvanceSheetFormValues,
  type AdvanceSheetSchemaType,
} from "@/validation/advanceSheetSchema";

type AdvanceSheetFormDialogProps = {
  /** Sheet to edit (its contract can't change); omit to add a new one. */
  sheet?: AdvanceSheetItem;
  /** Adding from a contract: the contract is fixed (read-only). */
  contractId?: string;
  /** Focus target on close if the opening button is gone (default: the list page's). */
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Called after a sheet was created. */
  onCreated?: () => void;
  /** Called with the server's sheet after each save (e.g. the contract dialog takes its new قيمة السلفة). */
  onSaved?: (sheet: AdvanceSheetItem) => void;
  /** Adding, and the chosen contract already has a sheet: open that one instead. */
  onOpenExisting?: (sheet: AdvanceSheetItem) => void;
  /**
   * Opened from the contract dialog: its (maybe unsaved) قيمة السلفة and موقف السلفة. They win over the saved ones, except
   * an empty amount.
   */
  contractValues?: { requestedAmount: number | null; advanceStatus: string };
};

const FORM_FIELDS = [
  "contractId",
  "requestedAmount",
  "advanceStatus",
  "siteReceiptDate",
  "prices",
  "executionDuration",
] as const;

const orNull = (value: string) => value || null;
const amountText = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : formatAmount(value);

function toRequest(values: AdvanceSheetSchemaType): SaveAdvanceSheetRequest {
  return {
    contractId: values.contractId,
    requestedAmount: parseDecimal(values.requestedAmount),
    advanceStatus: values.advanceStatus,
    siteReceiptDate: orNull(values.siteReceiptDate),
    prices: orNull(values.prices),
    executionDuration: orNull(values.executionDuration),
  };
}

function defaultValuesOf(sheet: AdvanceSheetItem | undefined, contractId: string | undefined): AdvanceSheetFormValues {
  return {
    contractId: sheet?.contractId ?? contractId ?? "",
    requestedAmount: amountText(sheet?.requestedAmount),
    advanceStatus: sheet?.advanceStatus ?? "",
    siteReceiptDate: sheet?.siteReceiptDate ?? "",
    prices: sheet?.prices ?? "",
    executionDuration: sheet?.executionDuration ?? "",
  };
}

/**
 * Add/edit an advance (السلفة): بيانات العقد, حساب قيمة السلفة (قيمة السلفة and موقف السلفة, both saved on the contract) and
 * بيانات عامة. Adding starts from the chosen contract's own amount and status, so a save never resets them unseen. A
 * contract has one advance: when adding, a contract that already has one offers to open it (and the server answers
 * 409). Save (button, Enter or F2 while this is the top
 * dialog). Esc closes. Works on /advances and on top of the contract dialog. Mount it only while open.
 */
export default function AdvanceSheetFormDialog({
  sheet,
  contractId: fixedContractId,
  fallbackFocusRef,
  onClose,
  onCreated,
  onSaved,
  onOpenExisting,
  contractValues,
}: AdvanceSheetFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  const isEdit = sheet !== undefined;
  const contractLocked = isEdit || Boolean(fixedContractId);

  const meta = useAdvanceSheetMetaQuery();
  const prices = useLabeledList(meta.currentData?.prices, meta.isLoading, meta.isError);
  const contractMeta = useContractMetaQuery();
  const advanceStatuses = useLabeledList(
    contractMeta.currentData?.advanceStatuses,
    contractMeta.isLoading,
    contractMeta.isError
  );
  const contracts = useOptionList(useContractOptionsQuery(undefined, { skip: contractLocked }));
  const [createSheet] = useCreateAdvanceSheetMutation();
  const [updateSheet] = useUpdateAdvanceSheetMutation();

  const form = useForm<AdvanceSheetFormValues, unknown, AdvanceSheetSchemaType>({
    resolver: zodResolver(getAdvanceSheetSchema()),
    defaultValues: {
      ...defaultValuesOf(sheet, fixedContractId),
      ...(contractValues && {
        advanceStatus: contractValues.advanceStatus,
        requestedAmount: amountText(contractValues.requestedAmount ?? sheet?.requestedAmount),
      }),
    },
  });
  const { errors } = form.formState;
  const contractId = useWatch({ control: form.control, name: "contractId" });

  // ---- بيانات العقد ----
  const summary = useContractSummary(contractId, sheet);
  // Adding: does the chosen contract already have a sheet? (200 = yes, 404 = no)
  const { currentData: existingSheet } = useGetContractAdvanceSheetQuery(
    !isEdit && contractId ? contractId : skipToken
  );

  // ---- حساب قيمة السلفة: adding starts from the chosen contract's saved قيمة السلفة and موقف السلفة ----
  const filledContractRef = useRef<string | null>(null);
  const chosen = summary.contract;
  useEffect(() => {
    if (isEdit || contractValues || !chosen || filledContractRef.current === chosen.id) return;
    filledContractRef.current = chosen.id;
    form.setValue("requestedAmount", amountText(chosen.advanceValue), { shouldValidate: form.formState.isSubmitted });
    form.setValue("advanceStatus", chosen.advanceStatus, { shouldValidate: form.formState.isSubmitted });
  }, [chosen, contractValues, form, isEdit]);

  const [saving, setSaving] = useState(false);
  // The sheet being edited; set after a create (ref: read synchronously by onSubmit).
  const sheetIdRef = useRef<string | null>(sheet?.id ?? null);

  // ---- Save ----
  const showSaveError = (failure: ApiFailure | undefined) => {
    if (failure && (failure.status === 400 || failure.status === 409)) {
      // 409 "توجد سلفة مسجلة لهذا العقد" goes under رقم العقد; while the contract is locked (no error
      // slot), its message is a toast.
      const contractError = contractLocked
        ? Object.entries(failure.fieldErrors).find(([key]) => key.toLowerCase() === "contractid")?.[1]?.[0]
        : undefined;
      if (contractError) toast.error(contractError);
      const fields = contractLocked ? FORM_FIELDS.filter((field) => field !== "contractId") : FORM_FIELDS;
      const shown = applyServerFieldErrors(
        failure,
        fields,
        (field, message, focus) => form.setError(field, { type: "server", message }, { shouldFocus: focus }),
        // A 409 without field keys: under رقم العقد when it can show there.
        failure.status === 409 && !contractLocked ? "contractId" : undefined
      );
      if (shown || contractError) return;
    }
    // 404: the sheet (or its contract) was deleted meanwhile; refresh.
    const id = sheetIdRef.current;
    if (failure?.status === 404 && id)
      dispatch(advanceSheetApi.util.invalidateTags(advanceSheetGoneTags(contractId, id)));
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  const onSubmit = async (validated: AdvanceSheetSchemaType) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const request = toRequest(validated);
      const id = sheetIdRef.current;
      const result = id ? await updateSheet({ id, body: request }) : await createSheet(request);
      if ("error" in result) {
        showSaveError(isApiFailure(result.error) ? result.error : undefined);
        return;
      }
      if (!id) {
        sheetIdRef.current = result.data.id;
        onCreated?.();
      }
      onSaved?.(result.data);
      toast.success("تم الحفظ بنجاح");
      onClose();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Only while this is the top dialog (e.g. not under the contract dialog's confirmation).
  useSaveShortcut(() => {
    if (!savingRef.current && isInTopDialog(formRef.current)) formRef.current?.requestSubmit();
  });

  const common = { control: form.control, disabled: saving };

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "تعديل سلفة" : "إضافة سلفة"}
      size="xl"
      preventClose={saving}
      fallbackFocusRef={fallbackFocusRef ?? listFallbackFocusRef}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            إلغاء
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            حفظ (F2)
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        noValidate
        onSubmit={(event) => {
          if (savingRef.current) {
            event.preventDefault(); // prevent double submit
            return;
          }
          void form.handleSubmit(onSubmit)(event);
        }}
        className="space-y-6"
      >
        <FormSection title="بيانات العقد">
          <ContractSummaryFields
            summary={summary}
            valueLabel="قيمة المشروع"
            contractField={
              contractLocked ? (
                <ContractNumberField summary={summary} />
              ) : (
                <ComboboxField
                  {...common}
                  name="contractId"
                  label="رقم العقد"
                  list={contracts}
                  required
                  error={errors.contractId?.message}
                />
              )
            }
          />
          {existingSheet && (
            <div
              role="status"
              className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2.5 text-sm text-accent-text"
            >
              <AlertTriangle size={18} aria-hidden="true" className="shrink-0" />
              <span className="font-semibold">توجد سلفة لهذا العقد</span>
              {onOpenExisting && (
                <Button size="sm" variant="secondary" onClick={() => onOpenExisting(existingSheet)} disabled={saving}>
                  <FileSearch size={16} aria-hidden="true" />
                  فتح السلفة
                </Button>
              )}
            </div>
          )}
        </FormSection>

        <FormSection title="حساب قيمة السلفة">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DecimalField
              {...common}
              name="requestedAmount"
              label="قيمة السلفة"
              decimals={2}
              error={errors.requestedAmount?.message}
            />
            <SelectField
              {...common}
              name="advanceStatus"
              label="موقف السلفة"
              list={advanceStatuses}
              required
              error={errors.advanceStatus?.message}
            />
          </div>
        </FormSection>

        <FormSection title="بيانات عامة">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DateField
              {...common}
              name="siteReceiptDate"
              label="تاريخ استلام الموقع"
              error={errors.siteReceiptDate?.message}
            />
            <SelectField
              {...common}
              name="prices"
              label="الاسعار"
              list={prices}
              emptyLabel="—"
              error={errors.prices?.message}
            />
            <Input
              label="مدة التنفيذ"
              autoComplete="off"
              readOnly={saving}
              error={errors.executionDuration?.message}
              {...form.register("executionDuration")}
            />
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}
