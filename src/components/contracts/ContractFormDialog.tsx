"use client";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AdvanceSheetButton } from "@/components/advances/AdvanceSheetButton";
import AdvanceSheetFormDialog from "@/components/advances/AdvanceSheetFormDialog";
import { CategoryAttachmentsField, uploadCategoryFiles } from "@/components/attachments/categories";
import { usePendingFiles, useWindowFileDropGuard, type PendingFiles } from "@/components/attachments/usePendingFiles";
import { ComboboxField, DateField, DecimalField, SelectField } from "@/components/form/fields";
import { FormSection as Section, ReadOnlyField } from "@/components/form/FormSection";
import { PercentText } from "@/components/list/cells";
import { applyServerFieldErrors, isInTopDialog, useCanWrite, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { Button, Input, Modal, Textarea } from "@/components/ui";
import ContractStatementsSection from "@/components/statements/ContractStatementsSection";
import { checkDecimal, formatAmount, formatQuantity, parseDecimal, percentOf } from "@/lib/numbers";
import {
  contractApi,
  contractAttachmentsUrl,
  contractAttachmentTags,
  useCreateContractMutation,
  useGetContractQuery,
  useRemoveContractAttachmentMutation,
  useUpdateContractMutation,
} from "@/rtk/endpoints/contractApi";
import { useMaterialOptionsQuery } from "@/rtk/endpoints/projectApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { AdvanceSheetItem } from "@/types/advanceSheet";
import {
  CONTRACT_DATE_FIELDS,
  CONTRACT_VALUE_FIELDS,
  type ContractAttachmentCategory,
  type ContractFilters,
  type ContractItem,
  type ContractMaterial,
  type ContractValueField,
  type SaveContractRequest,
} from "@/types/contract";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import { MAX_NOTES_LENGTH } from "@/validation/codeText";
import {
  getContractSchema,
  MAX_CONTRACT_NAME_LENGTH,
  type ContractFormValues,
  type ContractSchemaType,
} from "@/validation/contractSchema";
import {
  CONTRACT_ATTACHMENT_CATEGORIES,
  CONTRACT_ATTACHMENT_LABELS,
  CONTRACT_DATE_LABELS,
  CONTRACT_VALUE_LABELS,
  EXECUTED_PERCENT_LABEL,
  FINAL_INVENTORY_PERCENT_LABEL,
  LAST_STAGE_VALUE_LABEL,
  contractValueOf,
} from "./labels";
import { ContractMaterialsField } from "./ContractMaterialsField";
import { useContractLists } from "./useContractLists";

type ContractFormDialogProps = {
  /** Contract to edit; omit to add a new one. */
  contract?: ContractItem;
  /** When adding: the list's active filters pre-fill المشروع / الشركة. */
  prefill?: Pick<ContractFilters, "projectId" | "companyId">;
  onClose: () => void;
  /** Called after the contract was created (also when an upload then failed). */
  onCreated?: () => void;
};

/** All the dates and all the amounts (values + قيمة السلفة) the form sends. */
const DATE_FIELDS = CONTRACT_DATE_FIELDS;
type DateFieldName = (typeof DATE_FIELDS)[number];
const AMOUNT_FIELDS = [...CONTRACT_VALUE_FIELDS, "advanceValue"] as const;
type AmountFieldName = ContractValueField | "advanceValue";

const FORM_FIELDS = [
  "contractNumber",
  "documentType",
  "name",
  "projectId",
  "companyId",
  "stage",
  "status",
  "advanceStatus",
  "notes",
  ...DATE_FIELDS,
  ...AMOUNT_FIELDS,
] as const;

const orNull = (value: string) => value || null;

const materialsRequestOf = (materials: ContractMaterial[]) =>
  materials.map(({ materialId, unitPrice, estimatedQuantity }) => ({ materialId, unitPrice, estimatedQuantity }));

const materialsFormOf = (materials: ContractMaterial[]) =>
  materials.map(({ materialId, unitPrice, estimatedQuantity }) => ({
    materialId,
    unitPrice: formatAmount(unitPrice),
    estimatedQuantity: estimatedQuantity === null ? "" : formatQuantity(estimatedQuantity),
  }));

/** `enteredValue`: the saved قيمة العقد, no longer in the form, sent back unchanged. */
function toRequest(values: ContractSchemaType, enteredValue: number | null): SaveContractRequest {
  return {
    contractNumber: values.contractNumber,
    documentType: values.documentType,
    name: values.name,
    projectId: values.projectId,
    companyId: values.companyId,
    stage: values.stage,
    status: values.status,
    advanceStatus: values.advanceStatus,
    notes: orNull(values.notes),
    ...(Object.fromEntries(DATE_FIELDS.map((field) => [field, orNull(values[field])])) as Pick<
      SaveContractRequest,
      DateFieldName
    >),
    ...(Object.fromEntries(AMOUNT_FIELDS.map((field) => [field, parseDecimal(values[field])])) as Pick<
      SaveContractRequest,
      AmountFieldName
    >),
    enteredValue,
    materials: values.materials.map((row) => ({
      materialId: row.materialId,
      unitPrice: parseDecimal(row.unitPrice) ?? 0,
      estimatedQuantity: parseDecimal(row.estimatedQuantity),
    })),
  };
}

/** The saved request; `materials` is filled once the contract's details (خامات العقد) have loaded. */
function savedRequestOf(contract: ContractItem, materials: ContractMaterial[] = []): SaveContractRequest {
  return {
    contractNumber: contract.contractNumber,
    documentType: contract.documentType,
    name: contract.name,
    projectId: contract.projectId,
    companyId: contract.companyId,
    stage: contract.stage,
    status: contract.status,
    advanceStatus: contract.advanceStatus,
    notes: contract.notes,
    ...(Object.fromEntries(DATE_FIELDS.map((field) => [field, contract[field]])) as Pick<
      SaveContractRequest,
      DateFieldName
    >),
    ...(Object.fromEntries(AMOUNT_FIELDS.map((field) => [field, contract[field]])) as Pick<
      SaveContractRequest,
      AmountFieldName
    >),
    enteredValue: contract.enteredValue,
    materials: materialsRequestOf(materials),
  };
}

function defaultValuesOf(
  contract: ContractItem | undefined,
  prefill: ContractFormDialogProps["prefill"]
): ContractFormValues {
  return {
    contractNumber: contract?.contractNumber ?? "",
    documentType: contract?.documentType ?? "",
    name: contract?.name ?? "",
    projectId: contract?.projectId ?? prefill?.projectId ?? "",
    companyId: contract?.companyId ?? prefill?.companyId ?? "",
    stage: contract?.stage ?? "",
    status: contract?.status ?? "",
    advanceStatus: contract?.advanceStatus ?? "None",
    notes: contract?.notes ?? "",
    ...(Object.fromEntries(DATE_FIELDS.map((field) => [field, contract?.[field] ?? ""])) as Pick<
      ContractFormValues,
      DateFieldName
    >),
    ...(Object.fromEntries(
      AMOUNT_FIELDS.map((field) => {
        const value = contract?.[field];
        return [field, value === null || value === undefined ? "" : formatAmount(value)];
      })
    ) as Pick<ContractFormValues, AmountFieldName>),
    materials: [], // an edited contract's rows come with its details (not in the list item)
  };
}

/** A typed amount as a number for the preview (null when empty or invalid). */
const amountOf = (text: string | undefined) => (text && checkDecimal(text, 2) === "ok" ? parseDecimal(text) : null);

/**
 * Add/edit a contract in sections: بيانات العقد, التواريخ, القيم, السلفة and
 * المرفقات (three categories). موقف العقد offers only the statuses of the chosen مرحلة العقد. Save (button, Enter outside the text areas, or F2): create/update, then
 * upload each category's new files; a failed upload can be retried without creating the contract
 * twice. Esc closes. Once the contract is saved, المستخلصات are managed below
 * the form (nested dialogs; F2 / Esc go to the top-most one). Mount it only while open.
 */
export default function ContractFormDialog({ contract, prefill, onClose, onCreated }: ContractFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  const lists = useContractLists(contract);
  const { stageStatuses } = lists;
  useWindowFileDropGuard();

  // The contract being edited; set after a create (ref: read synchronously by onSubmit).
  const [contractId, setContractId] = useState<string | null>(contract?.id ?? null);
  const contractIdRef = useRef<string | null>(contract?.id ?? null);
  const savedRequestRef = useRef<SaveContractRequest | null>(contract ? savedRequestOf(contract) : null);

  const { currentData: details } = useGetContractQuery(contractId ?? skipToken);
  const [removeAttachment] = useRemoveContractAttachmentMutation();
  const [createContract] = useCreateContractMutation();
  const [updateContract] = useUpdateContractMutation();

  const form = useForm<ContractFormValues, unknown, ContractSchemaType>({
    resolver: zodResolver(getContractSchema()),
    defaultValues: defaultValuesOf(contract, prefill),
  });
  const { errors } = form.formState;

  // ---- مرحلة العقد → موقف العقد: only the stages that can be chosen now, and the chosen stage's statuses ----
  const stage = useWatch({ control: form.control, name: "stage" });
  const statusesOf = (value: string) => stageStatuses?.find((entry) => entry.stage === value)?.statuses ?? [];
  const stageList = {
    ...lists.stages,
    options: lists.stages.options.filter((option) => stageStatuses?.some((entry) => entry.stage === option.value)),
  };
  const statusList = {
    ...lists.statuses,
    options: lists.statuses.options.filter((option) => statusesOf(stage).includes(option.value)),
  };
  /** Changing the stage keeps the status only when the new stage offers it too. */
  const onStageChange = (value: string) => {
    if (statusesOf(value).includes(form.getValues("status"))) return;
    form.setValue("status", "", { shouldDirty: true });
    form.clearErrors("status");
  };
  // An older contract's stage / status that can't be chosen any more: left empty (its name shows in the placeholder).
  useEffect(() => {
    if (!stageStatuses) return;
    const { stage: savedStage, status: savedStatus } = form.getValues();
    const offered = stageStatuses.find((entry) => entry.stage === savedStage);
    if (savedStage && !offered) form.setValue("stage", "");
    if (savedStatus && !offered?.statuses.includes(savedStatus)) form.setValue("status", "");
  }, [stageStatuses, form]);
  const savedStageName =
    contract?.stage && stageStatuses && statusesOf(contract.stage).length === 0
      ? lists.stages.nameOf(contract.stage)
      : undefined;
  const savedStatusName =
    contract && !statusesOf(contract.stage ?? "").includes(contract.status)
      ? lists.statuses.nameOf(contract.status)
      : undefined;

  // ---- خامات العقد: an edited contract's rows come with its details; saving waits for them (else they'd be wiped) ----
  const materialOptionsQuery = useMaterialOptionsQuery();
  const materialsReady = contract === undefined || details !== undefined;
  const materialsLoadedRef = useRef(contract === undefined);
  useEffect(() => {
    if (materialsLoadedRef.current || !details || !contract) return;
    materialsLoadedRef.current = true;
    form.setValue("materials", materialsFormOf(details.materials));
    savedRequestRef.current = savedRequestOf(contract, details.materials);
  }, [details, contract, form]);
  // Options + the contract's own materials (so names show before the options have loaded, or after a delete).
  const materialOptions = useMemo(() => {
    const list = [...(materialOptionsQuery.currentData ?? [])];
    for (const material of details?.materials ?? []) {
      if (!list.some((option) => option.id === material.materialId)) {
        list.push({ id: material.materialId, name: material.materialName });
      }
    }
    return list;
  }, [materialOptionsQuery.currentData, details]);

  const [name, notes, battalionValue, managementValue, authorityValue, executedValue, finalInventoryValue] = useWatch({
    control: form.control,
    name: ["name", "notes", "battalionValue", "managementValue", "authorityValue", "executedValue", "finalInventoryValue"],
  });
  const previewValue = contractValueOf({
    battalionValue: amountOf(battalionValue),
    managementValue: amountOf(managementValue),
    authorityValue: amountOf(authorityValue),
  });
  // المنفذ على الطبيعة / الحصر الختامي: their % of the contract value; they limit the contract's statements.
  const statementsTotal = details?.statementsTotal ?? contract?.statementsTotal ?? 0;
  const limitFields = (
    [
      ["executedValue", executedValue, EXECUTED_PERCENT_LABEL],
      ["finalInventoryValue", finalInventoryValue, FINAL_INVENTORY_PERCENT_LABEL],
    ] as const
  ).map(([field, text, percentLabel]) => {
    const value = amountOf(text);
    return { field, percentLabel, percent: percentOf(value, previewValue), exceeded: value !== null && value < statementsTotal };
  });

  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // ---- Attachments (three categories, max 10 each) ----
  const existingOf = (category: ContractAttachmentCategory) =>
    details?.attachments.filter((attachment) => attachment.category === category);
  const existingCount = (category: ContractAttachmentCategory) =>
    existingOf(category)?.length ?? contract?.attachmentCounts[category] ?? 0;
  const consultantReviewFiles = usePendingFiles({ existingCount: existingCount("consultantReview"), disabled: saving });
  const approvedQuantitiesFiles = usePendingFiles({
    existingCount: existingCount("approvedQuantities"),
    disabled: saving,
  });
  const contractNoticeFiles = usePendingFiles({ existingCount: existingCount("contractNotice"), disabled: saving });
  const filesOf: Record<ContractAttachmentCategory, PendingFiles> = {
    consultantReview: consultantReviewFiles,
    approvedQuantities: approvedQuantitiesFiles,
    contractNotice: contractNoticeFiles,
  };
  const consultantReviewPickRef = useRef<HTMLButtonElement>(null);
  const approvedQuantitiesPickRef = useRef<HTMLButtonElement>(null);
  const contractNoticePickRef = useRef<HTMLButtonElement>(null);
  const pickRefOf: Record<ContractAttachmentCategory, RefObject<HTMLButtonElement | null>> = {
    consultantReview: consultantReviewPickRef,
    approvedQuantities: approvedQuantitiesPickRef,
    contractNotice: contractNoticePickRef,
  };

  // ---- Save ----
  const showSaveError = (failure: ApiFailure | undefined) => {
    // 409: "رقم العقد مسجل من قبل" under رقم العقد.
    if (failure && (failure.status === 400 || failure.status === 409)) {
      let shown = applyServerFieldErrors(failure, FORM_FIELDS, (field, message, focus) =>
        form.setError(field, { type: "server", message }, { shouldFocus: focus })
      );
      // خامات العقد: the list-level message, then each row's (materials[i].materialId / unitPrice / estimatedQuantity).
      for (const [key, messages] of Object.entries(failure.fieldErrors)) {
        if (/^materials$/i.test(key)) {
          form.setError("materials", { type: "server", message: messages.join(" ") });
          shown = true;
          continue;
        }
        const row = /^materials\[(\d+)\]\.(materialId|unitPrice|estimatedQuantity)$/i.exec(key);
        if (!row) continue;
        const field = (["unitPrice", "estimatedQuantity"] as const).find(
          (item) => item.toLowerCase() === row[2].toLowerCase()
        ) ?? "materialId";
        form.setError(`materials.${Number(row[1])}.${field}`, { type: "server", message: messages.join(" ") });
        shown = true;
      }
      if (shown) return;
    }
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  const onSubmit = async (values: ContractSchemaType) => {
    if (savingRef.current) return;
    if (!materialsReady) {
      toast.error("جاري تحميل خامات العقد، أعد المحاولة بعد لحظات");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setUploadError(null);
    try {
      const request = toRequest(values, contract?.enteredValue ?? null);
      let id = contractIdRef.current;
      const isFirstSave = id === null;

      if (!id || JSON.stringify(request) !== JSON.stringify(savedRequestRef.current)) {
        const result = id ? await updateContract({ id, body: request }) : await createContract(request);
        if ("error" in result) {
          showSaveError(isApiFailure(result.error) ? result.error : undefined);
          return;
        }
        savedRequestRef.current = request;
        if (!id) {
          id = result.data.id;
          contractIdRef.current = id;
          setContractId(id);
          onCreated?.();
        }
      }

      const failures = await uploadCategoryFiles({
        url: contractAttachmentsUrl(id),
        categories: CONTRACT_ATTACHMENT_CATEGORIES,
        filesOf,
        labels: CONTRACT_ATTACHMENT_LABELS,
      });
      dispatch(contractApi.util.invalidateTags(contractAttachmentTags(id)));
      if (failures.length > 0) {
        setUploadError(
          `تم حفظ بيانات العقد، لكن تعذر رفع مرفقات: ${failures.join("، ")}. يمكنك إعادة المحاولة بالضغط على «حفظ».`
        );
        return;
      }

      if (isFirstSave) {
        // A new contract: stay open in edit mode so المستخلصات can be added right away.
        toast.success("تم حفظ العقد، يمكنك الآن إضافة المستخلصات");
        return;
      }
      toast.success("تم الحفظ بنجاح");
      onClose();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Not while a confirmation (deleting a saved attachment) is open over this dialog.
  useSaveShortcut(() => {
    if (!savingRef.current && isInTopDialog(formRef.current)) formRef.current?.requestSubmit();
  });

  const isEdit = contractId !== null;
  const common = { control: form.control, disabled: saving };

  // ---- حساب قيمة السلفة (nested dialog) ----
  const canWrite = useCanWrite();
  const advanceSheetButtonRef = useRef<HTMLButtonElement>(null);
  // `values`: this dialog's (maybe unsaved) قيمة السلفة and موقف السلفة when opened, pre-filled in the sheet.
  const [advanceSheetDialog, setAdvanceSheetDialog] = useState<{
    sheet: AdvanceSheetItem | undefined;
    values: { requestedAmount: number | null; advanceStatus: string };
  } | null>(null);
  const openAdvanceSheet = (sheet: AdvanceSheetItem | undefined) =>
    setAdvanceSheetDialog({
      sheet,
      values: {
        requestedAmount: amountOf(form.getValues("advanceValue")),
        advanceStatus: form.getValues("advanceStatus"),
      },
    });
  // The server set this contract's قيمة السلفة and موقف السلفة from the sheet, so a later contract save doesn't send the
  // old ones back.
  const applyAdvanceSheet = (sheet: AdvanceSheetItem) => {
    form.setValue("advanceValue", sheet.requestedAmount === null ? "" : formatAmount(sheet.requestedAmount));
    form.setValue("advanceStatus", sheet.advanceStatus);
    if (savedRequestRef.current) {
      savedRequestRef.current = {
        ...savedRequestRef.current,
        advanceValue: sheet.requestedAmount,
        advanceStatus: sheet.advanceStatus,
      };
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "تعديل عقد" : "إضافة عقد"}
      size="xl"
      preventClose={saving}
      fallbackFocusRef={listFallbackFocusRef}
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
      <div className="space-y-6">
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
          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger"
            >
              <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              <p>{uploadError}</p>
            </div>
          )}

          <Section title="بيانات العقد">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="رقم العقد"
                required
                dir="ltr"
                autoComplete="off"
                data-autofocus
                readOnly={saving}
                error={errors.contractNumber?.message}
                {...form.register("contractNumber")}
              />
              <SelectField
                {...common}
                name="documentType"
                label="نوع المستند"
                list={lists.documentTypes}
                required
                emptyLabel="اختر نوع المستند"
                error={errors.documentType?.message}
              />
              <ComboboxField
                {...common}
                name="projectId"
                label="اسم المشروع"
                list={lists.projects}
                required
                error={errors.projectId?.message}
              />
              <ComboboxField
                {...common}
                name="companyId"
                label="الشركة المنفذة"
                list={lists.companies}
                required
                error={errors.companyId?.message}
              />
              <SelectField
                {...common}
                name="stage"
                label="مرحلة العقد"
                list={stageList}
                required
                emptyLabel={savedStageName ? `اختر مرحلة العقد (المسجلة: ${savedStageName})` : "اختر مرحلة العقد"}
                error={errors.stage?.message}
                onValueChange={onStageChange}
              />
              <SelectField
                {...common}
                disabled={saving || !stage}
                name="status"
                label="موقف العقد"
                list={statusList}
                required
                emptyLabel={
                  !stage
                    ? "اختر مرحلة العقد أولاً"
                    : savedStatusName
                      ? `اختر موقف العقد (المسجل: ${savedStatusName})`
                      : "اختر موقف العقد"
                }
                error={errors.status?.message}
              />
            </div>
            <Textarea
              label="اسم العقد"
              required
              rows={2}
              readOnly={saving}
              error={errors.name?.message}
              length={name?.length ?? 0}
              maxChars={MAX_CONTRACT_NAME_LENGTH}
              {...form.register("name")}
            />
            <Textarea
              label="ملاحظات"
              rows={2}
              readOnly={saving}
              error={errors.notes?.message}
              length={notes?.length ?? 0}
              maxChars={MAX_NOTES_LENGTH}
              {...form.register("notes")}
            />
          </Section>

          <Section title="التواريخ">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CONTRACT_DATE_FIELDS.map((field) => (
                <DateField
                  key={field}
                  {...common}
                  name={field}
                  label={CONTRACT_DATE_LABELS[field]}
                  error={errors[field]?.message}
                />
              ))}
            </div>
          </Section>

          {/* القيم and السلفة side by side on desktop (like the old form), stacked on smaller screens. */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Section title="القيم">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {(["battalionValue", "managementValue", "authorityValue"] as const).map((field) => (
                    <DecimalField
                      key={field}
                      {...common}
                      name={field}
                      label={CONTRACT_VALUE_LABELS[field]}
                      decimals={2}
                      error={errors[field]?.message}
                    />
                  ))}
                  <ReadOnlyField label={LAST_STAGE_VALUE_LABEL}>
                    <span dir="ltr" className="font-bold text-foreground tabular-nums">
                      {previewValue === null ? "—" : formatAmount(previewValue)}
                    </span>
                  </ReadOnlyField>
                </div>
                <p className="text-xs text-muted-foreground">
                  قيمة آخر موقف للعقد = قيمة الهيئة، وإلا قيمة الادارة، وإلا قيمة الكتيبة.
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {limitFields.map(({ field, percentLabel, percent, exceeded }) => (
                    <Fragment key={field}>
                      <div className="space-y-1.5">
                        <DecimalField
                          {...common}
                          name={field}
                          label={CONTRACT_VALUE_LABELS[field]}
                          decimals={2}
                          error={errors[field]?.message}
                        />
                        {exceeded && (
                          <p role="status" className="text-xs text-amber-700">
                            إجمالي مستخلصات العقد المسجلة ({formatAmount(statementsTotal)}) أكبر من هذه القيمة، ولن يمكن إضافة
                            مستخلصات جديدة.
                          </p>
                        )}
                      </div>
                      <ReadOnlyField label={percentLabel}>
                        <span className="font-bold text-foreground">
                          <PercentText value={percent} />
                        </span>
                      </ReadOnlyField>
                    </Fragment>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  النسبة = القيمة ÷ قيمة آخر موقف للعقد × 100. عند إدخال القيمة لا يمكن أن يتجاوزها إجمالي مستخلصات العقد.
                </p>
                <ContractMaterialsField
                  form={form}
                  options={materialOptions}
                  loading={materialOptionsQuery.isLoading || !materialsReady}
                  loadError={materialOptionsQuery.isError ? "تعذر تحميل قائمة الخامات" : undefined}
                  disabled={saving || !materialsReady}
                />
              </Section>
            </div>

            <Section title="السلفة">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <DecimalField
                  {...common}
                  name="advanceValue"
                  label="قيمة السلفة"
                  decimals={2}
                  error={errors.advanceValue?.message}
                />
                <SelectField
                  {...common}
                  name="advanceStatus"
                  label="موقف السلفة"
                  list={lists.advanceStatuses}
                  required
                  error={errors.advanceStatus?.message}
                />
                {contractId && canWrite && (
                  <AdvanceSheetButton
                    contractId={contractId}
                    disabled={saving}
                    buttonRef={advanceSheetButtonRef}
                    onOpen={openAdvanceSheet}
                  />
                )}
              </div>
            </Section>
          </div>

          <Section title="المرفقات">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {CONTRACT_ATTACHMENT_CATEGORIES.map((category) => (
                <CategoryAttachmentsField
                  key={category}
                  label={CONTRACT_ATTACHMENT_LABELS[category]}
                  files={filesOf[category]}
                  pickButtonRef={pickRefOf[category]}
                  existing={existingOf(category)}
                  baseUrl={contractId ? contractAttachmentsUrl(contractId) : null}
                  onRemove={(attachment) => removeAttachment({ id: contractId ?? "", attachmentId: attachment.id })}
                  disabled={saving}
                />
              ))}
            </div>
          </Section>
        </form>

        {/* Outside the form: each statement is saved on its own (nested dialog, with this contract fixed). */}
        <Section title="المستخلصات المستلمة خاصة بالمشروع">
          {contractId ? (
            <ContractStatementsSection contractId={contractId} disabled={saving} />
          ) : (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              احفظ العقد أولاً لإضافة المستخلصات
            </p>
          )}
        </Section>

        {/* حساب قيمة السلفة (opened from the السلفة section; outside the form like the sections above). */}
        {advanceSheetDialog && contractId && (
          <AdvanceSheetFormDialog
            key={advanceSheetDialog.sheet?.id ?? "create"}
            sheet={advanceSheetDialog.sheet}
            contractId={advanceSheetDialog.sheet ? undefined : contractId}
            fallbackFocusRef={advanceSheetButtonRef}
            onClose={() => setAdvanceSheetDialog(null)}
            contractValues={advanceSheetDialog.values}
            onSaved={applyAdvanceSheet}
            onOpenExisting={openAdvanceSheet}
          />
        )}
      </div>
    </Modal>
  );
}
