"use client";

import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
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
import { applyServerFieldErrors, isInTopDialog, useCanWrite, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { Button, Input, Modal, Textarea } from "@/components/ui";
import ContractStatementsSection from "@/components/statements/ContractStatementsSection";
import { checkDecimal, formatAmount, parseDecimal } from "@/lib/numbers";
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
  LAST_STAGE_VALUE_LABEL,
  contractValueOf,
} from "./labels";
import { ContractMaterialsField } from "./ContractMaterialsField";
import ContractPapersSection from "./ContractPapersSection";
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
  "name",
  "projectId",
  "companyId",
  "stage",
  "advanceStatus",
  "notes",
  ...DATE_FIELDS,
  ...AMOUNT_FIELDS,
] as const;

const orNull = (value: string) => value || null;

const materialsRequestOf = (materials: ContractMaterial[]) =>
  materials.map(({ materialId, unitPrice }) => ({ materialId, unitPrice }));

const materialsFormOf = (materials: ContractMaterial[]) =>
  materials.map(({ materialId, unitPrice }) => ({ materialId, unitPrice: formatAmount(unitPrice) }));

function toRequest(values: ContractSchemaType): SaveContractRequest {
  return {
    contractNumber: values.contractNumber,
    name: values.name,
    projectId: values.projectId,
    companyId: values.companyId,
    stage: values.stage,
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
    materials: values.materials.map((row) => ({ materialId: row.materialId, unitPrice: parseDecimal(row.unitPrice) ?? 0 })),
  };
}

/** The saved request; `materials` is filled once the contract's details (خامات العقد) have loaded. */
function savedRequestOf(contract: ContractItem, materials: ContractMaterial[] = []): SaveContractRequest {
  return {
    contractNumber: contract.contractNumber,
    name: contract.name,
    projectId: contract.projectId,
    companyId: contract.companyId,
    stage: contract.stage,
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
    materials: materialsRequestOf(materials),
  };
}

function defaultValuesOf(
  contract: ContractItem | undefined,
  prefill: ContractFormDialogProps["prefill"]
): ContractFormValues {
  return {
    contractNumber: contract?.contractNumber ?? "",
    name: contract?.name ?? "",
    projectId: contract?.projectId ?? prefill?.projectId ?? "",
    companyId: contract?.companyId ?? prefill?.companyId ?? "",
    stage: contract?.stage ?? "",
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
 * المرفقات (two categories). موقف العقد and موقف السلفة are read-only: the server calculates them
 * (shown after save). Save (button, Enter outside the text areas, or F2): create/update, then
 * upload each category's new files; a failed upload can be retried without creating the contract
 * twice. Esc closes. Once the contract is saved, الأوراق المستلمة and المستخلصات are managed below
 * the form (nested dialogs; F2 / Esc go to the top-most one). Mount it only while open.
 */
export default function ContractFormDialog({ contract, prefill, onClose, onCreated }: ContractFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  const lists = useContractLists(contract);
  const stageList = useMemo(() => {
    const options = [...lists.stages.options];
    const siteIndex = options.findIndex((option) => option.label === "موقع");
    const battalionIndex = options.findIndex((option) => option.label === "كتيبة");
    if (siteIndex < 0 || battalionIndex < 0 || siteIndex < battalionIndex) return lists.stages;

    const [site] = options.splice(siteIndex, 1);
    if (!site) return lists.stages;
    options.splice(battalionIndex, 0, site);
    return { ...lists.stages, options };
  }, [lists.stages]);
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

  const [name, notes, battalionValue, managementValue, authorityValue] = useWatch({
    control: form.control,
    name: ["name", "notes", "battalionValue", "managementValue", "authorityValue"],
  });
  const previewValue = contractValueOf({
    battalionValue: amountOf(battalionValue),
    managementValue: amountOf(managementValue),
    authorityValue: amountOf(authorityValue),
  });

  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // ---- Attachments (two categories, max 10 each) ----
  const existingOf = (category: ContractAttachmentCategory) =>
    details?.attachments.filter((attachment) => attachment.category === category);
  const existingCount = (category: ContractAttachmentCategory) =>
    existingOf(category)?.length ?? contract?.attachmentCounts[category] ?? 0;
  const consultantReviewFiles = usePendingFiles({ existingCount: existingCount("consultantReview"), disabled: saving });
  const approvedQuantitiesFiles = usePendingFiles({
    existingCount: existingCount("approvedQuantities"),
    disabled: saving,
  });
  const filesOf: Record<ContractAttachmentCategory, PendingFiles> = {
    consultantReview: consultantReviewFiles,
    approvedQuantities: approvedQuantitiesFiles,
  };
  const consultantReviewPickRef = useRef<HTMLButtonElement>(null);
  const approvedQuantitiesPickRef = useRef<HTMLButtonElement>(null);
  const pickRefOf: Record<ContractAttachmentCategory, RefObject<HTMLButtonElement | null>> = {
    consultantReview: consultantReviewPickRef,
    approvedQuantities: approvedQuantitiesPickRef,
  };

  // ---- Save ----
  const showSaveError = (failure: ApiFailure | undefined) => {
    // 409: "رقم العقد مسجل من قبل" under رقم العقد.
    if (failure && (failure.status === 400 || failure.status === 409)) {
      let shown = applyServerFieldErrors(failure, FORM_FIELDS, (field, message, focus) =>
        form.setError(field, { type: "server", message }, { shouldFocus: focus })
      );
      // خامات العقد: the list-level message, then each row's (materials[i].materialId / unitPrice).
      for (const [key, messages] of Object.entries(failure.fieldErrors)) {
        if (/^materials$/i.test(key)) {
          form.setError("materials", { type: "server", message: messages.join(" ") });
          shown = true;
          continue;
        }
        const row = /^materials\[(\d+)\]\.(materialId|unitPrice)$/i.exec(key);
        if (!row) continue;
        const field = row[2].toLowerCase() === "unitprice" ? ("unitPrice" as const) : ("materialId" as const);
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
      const request = toRequest(values);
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
        // A new contract: stay open in edit mode so الأوراق المستلمة can be added right away.
        toast.success("تم حفظ العقد، يمكنك الآن إضافة الأوراق المستلمة");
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
  // `requestedAmount`: this dialog's (maybe unsaved) قيمة السلفة when opened, pre-filled in the sheet.
  const [advanceSheetDialog, setAdvanceSheetDialog] = useState<{
    sheet: AdvanceSheetItem | undefined;
    requestedAmount: number | null;
  } | null>(null);
  const openAdvanceSheet = (sheet: AdvanceSheetItem | undefined) =>
    setAdvanceSheetDialog({ sheet, requestedAmount: amountOf(form.getValues("advanceValue")) });
  // The server set this contract's قيمة السلفة from the sheet, so a later
  // contract save doesn't send the old قيمة السلفة back.
  const applyAdvanceSheet = (sheet: AdvanceSheetItem) => {
    form.setValue("advanceValue", sheet.requestedAmount === null ? "" : formatAmount(sheet.requestedAmount));
    if (savedRequestRef.current) {
      savedRequestRef.current = { ...savedRequestRef.current, advanceValue: sheet.requestedAmount };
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
                emptyLabel="اختر مرحلة العقد"
                error={errors.stage?.message}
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
                  {(["enteredValue", "authorityValue", "managementValue", "battalionValue"] as const).map((field) => (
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
                  قيمة آخر موقف للعقد = قيمة الهيئة، وإلا قيمة الادارة، وإلا قيمة الكتيبة. قيمة العقد تُدخل يدويًا.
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

        {/* Outside the form: the papers are saved on their own (nested dialogs), not with the contract. */}
        <Section title="الأوراق المستلمة خاصة بالمشروع">
          {contractId ? (
            <ContractPapersSection contractId={contractId} disabled={saving} />
          ) : (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              احفظ العقد أولاً لإضافة الأوراق
            </p>
          )}
        </Section>

        {/* Same for the statements (each has its own dialog, with this contract fixed). */}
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
            requestedAmount={advanceSheetDialog.requestedAmount}
            onSaved={applyAdvanceSheet}
            onOpenExisting={openAdvanceSheet}
          />
        )}
      </div>
    </Modal>
  );
}
