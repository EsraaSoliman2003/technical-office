"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploadField } from "@/components/attachments/AttachmentUploadField";
import { SavedAttachments } from "@/components/attachments/SavedAttachments";
import { usePendingFiles, useWindowFileDropGuard } from "@/components/attachments/usePendingFiles";
import { ContractNumberField, ContractSummaryFields, useContractSummary } from "@/components/contracts/ContractSummary";
import { ComboboxField, DateField, DecimalField, SelectField } from "@/components/form/fields";
import { FormSection, ReadOnlyField } from "@/components/form/FormSection";
import { AmountText, PercentText } from "@/components/list/cells";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { Badge, Button, Input, Modal, Textarea } from "@/components/ui";
import { uploadAttachments } from "@/lib/attachmentTransfer";
import { checkDecimal, formatAmount, formatQuantity, parseDecimal } from "@/lib/numbers";
import {
  statementApi,
  statementAttachmentsUrl,
  statementAttachmentTags,
  useCreateStatementMutation,
  useGetStatementQuery,
  useRemoveStatementAttachmentMutation,
  useUpdateStatementMutation,
} from "@/rtk/endpoints/statementApi";
import { useAppDispatch } from "@/rtk/hooks";
import {
  STATEMENT_DATE_FIELDS,
  STATEMENT_MATERIAL_INPUT_FIELDS,
  STATEMENT_TEXT_FIELDS,
  type SaveStatementRequest,
  type StatementDateField,
  type StatementItem,
  type StatementMaterialInputField,
  type StatementTextField,
} from "@/types/statement";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import { MAX_NOTES_LENGTH } from "@/validation/codeText";
import {
  getStatementSchema,
  MAX_STATEMENT_MATERIAL_NAME,
  MAX_STATEMENT_OTHER_MATERIALS,
  type StatementFormValues,
  type StatementSchemaType,
} from "@/validation/statementSchema";
import { paymentPercentOf, STATEMENT_DATE_LABELS, STATEMENT_TEXT_LABELS } from "./labels";
import { amountFromCents, materialCents, netPaymentCents } from "./materialPricing";
import { useStatementLists } from "./useStatementLists";

type StatementFormDialogProps = {
  /** Statement to edit; omit to add a new one. */
  statement?: StatementItem;
  /** Opened from a contract: the contract is fixed (read-only). */
  contractId?: string;
  /** Focus target on close if the opening button is gone (default: the list page's). */
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Called after the statement was created (also when its upload then failed). */
  onCreated?: () => void;
};

const FORM_FIELDS = [
  "contractId",
  "amount",
  "executionPercent",
  "installment",
  "notes",
  ...STATEMENT_DATE_FIELDS,
  ...STATEMENT_MATERIAL_INPUT_FIELDS,
  "otherMaterials",
  ...STATEMENT_TEXT_FIELDS,
] as const;

const FORM_DATE_FIELDS = STATEMENT_DATE_FIELDS.filter((field) => field !== "completionReturnDate");

const orNull = (value: string) => value || null;

/** A typed amount as a number (null when empty or invalid). */
const amountOf = (text: string | undefined) => (text && checkDecimal(text, 2) === "ok" ? parseDecimal(text) : null);

const amountText = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : formatAmount(value);

function toRequest(values: StatementSchemaType): SaveStatementRequest {
  return {
    contractId: values.contractId,
    amount: parseDecimal(values.amount) ?? 0,
    executionPercent: parseDecimal(values.executionPercent),
    installment: orNull(values.installment),
    notes: orNull(values.notes),
    otherMaterials: values.otherMaterials.map(({ name, quantity, unitPrice }) => ({
      name, quantity: parseDecimal(quantity)!, unitPrice: parseDecimal(unitPrice)!,
    })),
    ...(Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, orNull(values[field])])) as Record<
      StatementDateField,
      string | null
    >),
    ...(Object.fromEntries(
      STATEMENT_MATERIAL_INPUT_FIELDS.map((field) => [field, parseDecimal(values[field])])
    ) as Record<StatementMaterialInputField, number | null>),
    ...(Object.fromEntries(STATEMENT_TEXT_FIELDS.map((field) => [field, orNull(values[field])])) as Record<
      StatementTextField,
      string | null
    >),
  };
}

function savedRequestOf(statement: StatementItem): SaveStatementRequest {
  return {
    contractId: statement.contractId,
    amount: statement.amount,
    executionPercent: statement.executionPercent,
    installment: statement.installment,
    notes: statement.notes,
    otherMaterials: (statement.otherMaterials ?? []).map(({ name, quantity, unitPrice }) => ({ name, quantity, unitPrice })),
    ...(Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, statement[field]])) as Record<
      StatementDateField,
      string | null
    >),
    ...(Object.fromEntries(STATEMENT_MATERIAL_INPUT_FIELDS.map((field) => [field, statement[field]])) as Record<
      StatementMaterialInputField,
      number | null
    >),
    ...(Object.fromEntries(STATEMENT_TEXT_FIELDS.map((field) => [field, statement[field]])) as Record<
      StatementTextField,
      string | null
    >),
  };
}

function defaultValuesOf(statement: StatementItem | undefined, contractId: string | undefined): StatementFormValues {
  return {
    contractId: statement?.contractId ?? contractId ?? "",
    amount: amountText(statement?.amount),
    executionPercent: amountText(statement?.executionPercent),
    installment: statement?.installment ?? "",
    notes: statement?.notes ?? "",
    otherMaterials: (statement?.otherMaterials ?? []).map(({ name, quantity, unitPrice }) => ({
      name, quantity: formatQuantity(quantity), unitPrice: formatAmount(unitPrice),
    })),
    ...(Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, statement?.[field] ?? ""])) as Record<
      StatementDateField,
      string
    >),
    ...(Object.fromEntries(
      STATEMENT_MATERIAL_INPUT_FIELDS.map((field) => {
        const value = statement?.[field];
        return [field, value == null ? "" : field.endsWith("Quantity") ? formatQuantity(value) : formatAmount(value)];
      })
    ) as Record<StatementMaterialInputField, string>),
    ...(Object.fromEntries(STATEMENT_TEXT_FIELDS.map((field) => [field, statement?.[field] ?? ""])) as Record<
      StatementTextField,
      string
    >),
  };
}

function legacyMaterialValues(statement?: StatementItem) {
  return {
    iron: statement?.ironQuantity == null && statement?.ironUnitPrice == null ? statement?.ironValue : null,
    cement: statement?.cementQuantity == null && statement?.cementUnitPrice == null ? statement?.cementValue : null,
  };
}

/** The server's النسبة المؤوية للصرف, valid while the amount and contract are the saved ones. */
type SavedPercent = { value: number | null; amount: number; contractId: string };

/**
 * Add/edit a statement (المستخلص) in sections: بيانات العقد (from the chosen contract), حساب قيمة
 * المستخلص, مسار المستخلص, الخصومات والصرف and أخرى (with attachments). موقف المستخلص and النسبة
 * المؤوية للصرف are calculated by the server (a live preview of the percent until saved). Save
 * (button, Enter outside the text area, or F2 while this is the top dialog): create/update, then
 * upload the new files; a failed upload can be retried without creating the statement twice. Esc
 * closes. Works on its own (/statements) and on top of the contract dialog. Mount it only while open.
 */
export default function StatementFormDialog({
  statement,
  contractId: fixedContractId,
  fallbackFocusRef,
  onClose,
  onCreated,
}: StatementFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const pickButtonRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  const lists = useStatementLists(statement, { contracts: !fixedContractId });
  useWindowFileDropGuard();

  // The statement being edited; set after a create (ref: read synchronously by onSubmit).
  const [statementId, setStatementId] = useState<string | null>(statement?.id ?? null);
  const statementIdRef = useRef<string | null>(statement?.id ?? null);
  const savedRequestRef = useRef<SaveStatementRequest | null>(statement ? savedRequestOf(statement) : null);
  // موقف المستخلص and النسبة المؤوية للصرف: the saved values, then the server's after each save.
  const [status, setStatus] = useState<string | null>(statement?.status ?? null);
  const [legacyMaterials, setLegacyMaterials] = useState(() => legacyMaterialValues(statement));
  const [savedPercent, setSavedPercent] = useState<SavedPercent | null>(
    statement ? { value: statement.paymentPercent, amount: statement.amount, contractId: statement.contractId } : null
  );

  const { currentData: details } = useGetStatementQuery(statementId ?? skipToken);
  const existing = details?.attachments;
  const [removeAttachment] = useRemoveStatementAttachmentMutation();
  const [createStatement] = useCreateStatementMutation();
  const [updateStatement] = useUpdateStatementMutation();

  const form = useForm<StatementFormValues, unknown, StatementSchemaType>({
    resolver: zodResolver(getStatementSchema()),
    defaultValues: defaultValuesOf(statement, fixedContractId),
  });
  const { errors } = form.formState;
  const [contractId, amount, ironQuantity, ironUnitPrice, cementQuantity, cementUnitPrice, notes, otherMaterials] = useWatch({
    control: form.control,
    name: ["contractId", "amount", "ironQuantity", "ironUnitPrice", "cementQuantity", "cementUnitPrice", "notes", "otherMaterials"],
  });
  const materialRows = useFieldArray({ control: form.control, name: "otherMaterials" });

  // ---- بيانات العقد: from the chosen contract (the edited statement's own copy until it loads) ----
  const contractInfo = useContractSummary(contractId, statement);

  // ---- Live values ----
  const amountValue = amountOf(amount);
  const percent =
    savedPercent && savedPercent.amount === amountValue && savedPercent.contractId === contractId
      ? savedPercent.value
      : paymentPercentOf(amountValue, contractInfo.value);
  const iron = materialCents(ironQuantity, ironUnitPrice, legacyMaterials.iron);
  const cement = materialCents(cementQuantity, cementUnitPrice, legacyMaterials.cement);
  const otherValues = (otherMaterials ?? []).map((row) => materialCents(row.quantity, row.unitPrice));
  const totalCents = [iron, cement, ...otherValues].reduce<bigint>((total, value) => total + (value ?? BigInt(0)), BigInt(0));
  const materialsTotal = amountFromCents(totalCents);
  const netPayment = amountFromCents(netPaymentCents(amount, totalCents));

  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const newFiles = usePendingFiles({
    existingCount: existing?.length ?? statement?.attachmentCount ?? 0,
    disabled: saving,
  });

  // ---- Save ----
  const showSaveError = (failure: ApiFailure | undefined) => {
    if (failure?.status === 400) {
      // With a fixed contract, رقم العقد is read-only text (no error slot): show its error (e.g. the contract was
      // deleted meanwhile) as a toast instead of on the hidden field.
      const contractError = fixedContractId
        ? Object.entries(failure.fieldErrors).find(([key]) => key.toLowerCase() === "contractid")?.[1]?.[0]
        : undefined;
      if (contractError) toast.error(contractError);
      const fields = fixedContractId ? FORM_FIELDS.filter((field) => field !== "contractId") : FORM_FIELDS;
      const rowFields = materialRows.fields.flatMap((_, index) =>
        (["name", "quantity", "unitPrice"] as const).map((field) => `otherMaterials.${index}.${field}` as const)
      );
      const fieldErrors = Object.fromEntries(
        Object.entries(failure.fieldErrors).map(([key, messages]) => [key.replace(/\[(\d+)\]/g, ".$1"), messages])
      );
      const shown = applyServerFieldErrors({ ...failure, fieldErrors }, [...fields, ...rowFields], (field, message, focus) =>
        form.setError(field, { type: "server", message }, { shouldFocus: focus })
      );
      if (shown || contractError) return;
    }
    // 404: the statement (or its contract) was deleted meanwhile; refresh the tables.
    const id = statementIdRef.current;
    if (failure?.status === 404 && id) dispatch(statementApi.util.invalidateTags(statementAttachmentTags(id)));
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  const showUploadError = (failure: ApiFailure | undefined, sent: File[]) => {
    const hasFileErrors = newFiles.showServerErrors(failure, sent);
    const reason = failure?.status === 403 ? NO_PERMISSION_MESSAGE : hasFileErrors ? null : getFailureMessage(failure);
    setUploadError(
      `تم حفظ بيانات المستخلص، لكن تعذر رفع المرفقات${reason ? `: ${reason}` : "."} يمكنك إعادة المحاولة بالضغط على «حفظ».`
    );
  };

  const onSubmit = async (values: StatementSchemaType) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setUploadError(null);
    try {
      const request = toRequest(values);
      let id = statementIdRef.current;

      if (!id || JSON.stringify(request) !== JSON.stringify(savedRequestRef.current)) {
        const result = id ? await updateStatement({ id, body: request }) : await createStatement(request);
        if ("error" in result) {
          showSaveError(isApiFailure(result.error) ? result.error : undefined);
          return;
        }
        savedRequestRef.current = request;
        setStatus(result.data.status);
        setLegacyMaterials(legacyMaterialValues(result.data));
        setSavedPercent({ value: result.data.paymentPercent, amount: request.amount, contractId: request.contractId });
        if (!id) {
          id = result.data.id;
          statementIdRef.current = id;
          setStatementId(id);
          onCreated?.();
        }
      }

      if (newFiles.files.length > 0) {
        newFiles.setProgress(0);
        const sent = newFiles.files;
        try {
          await uploadAttachments(statementAttachmentsUrl(id), sent, { onProgress: newFiles.setProgress });
        } catch (error) {
          showUploadError(isApiFailure(error) ? error : undefined, sent);
          return;
        } finally {
          newFiles.setProgress(undefined);
          dispatch(statementApi.util.invalidateTags(statementAttachmentTags(id)));
        }
        newFiles.clear();
      }

      toast.success("تم الحفظ بنجاح");
      onClose();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Only while this is the top dialog (not under a confirmation, and not under it the contract dialog).
  useSaveShortcut(() => {
    if (!savingRef.current && isInTopDialog(formRef.current)) formRef.current?.requestSubmit();
  });

  const isEdit = statementId !== null;
  const common = { control: form.control, disabled: saving };

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "تعديل مستخلص" : "إضافة مستخلص"}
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
        {uploadError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger"
          >
            <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
            <p>{uploadError}</p>
          </div>
        )}

        <FormSection title="بيانات العقد">
          <ContractSummaryFields
            summary={contractInfo}
            contractField={
              fixedContractId ? (
                <ContractNumberField summary={contractInfo} />
              ) : (
                <ComboboxField
                  {...common}
                  name="contractId"
                  label="رقم العقد"
                  list={lists.contracts}
                  required
                  error={errors.contractId?.message}
                />
              )
            }
          />
        </FormSection>

        <FormSection title="حساب قيمة المستخلص">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DecimalField
              {...common}
              name="amount"
              label="قيمة المستخلص"
              decimals={2}
              required
              error={errors.amount?.message}
            />
            <DecimalField
              {...common}
              name="executionPercent"
              label="نسبة التنفيذ %"
              decimals={2}
              error={errors.executionPercent?.message}
            />
            <ReadOnlyField label="النسبة المؤوية للصرف">
              <span className="font-semibold text-foreground">
                <PercentText value={percent} />
              </span>
            </ReadOnlyField>
            <SelectField
              {...common}
              name="installment"
              label="دفعة"
              list={lists.installments}
              emptyLabel="بدون"
              error={errors.installment?.message}
            />
            {(["officerRank", "officerName"] as const).map((field) => (
              <Input
                key={field}
                label={STATEMENT_TEXT_LABELS[field]}
                autoComplete="off"
                readOnly={saving}
                error={errors[field]?.message}
                {...form.register(field)}
              />
            ))}
          </div>
        </FormSection>

        <FormSection title="مسار المستخلص">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FORM_DATE_FIELDS.map((field) => (
              <DateField
                key={field}
                {...common}
                name={field}
                label={STATEMENT_DATE_LABELS[field]}
                error={errors[field]?.message}
              />
            ))}
            <ReadOnlyField label="موقف المستخلص">
              {status ? (
                <Badge variant="primary">{lists.statuses.nameOf(status) ?? status}</Badge>
              ) : (
                <span className="text-muted-foreground">يُحسب بعد الحفظ</span>
              )}
            </ReadOnlyField>
          </div>
        </FormSection>

        <FormSection title="الخصومات والصرف">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <DecimalField {...common} name="ironQuantity" label="كمية الحديد" decimals={3} error={errors.ironQuantity?.message} />
            <DecimalField {...common} name="ironUnitPrice" label="سعر وحدة الحديد" decimals={2} error={errors.ironUnitPrice?.message} />
            <ReadOnlyField label="قيمة الحديد"><AmountText value={amountFromCents(iron)} /></ReadOnlyField>
            <DecimalField {...common} name="cementQuantity" label="كمية الأسمنت" decimals={3} error={errors.cementQuantity?.message} />
            <DecimalField {...common} name="cementUnitPrice" label="سعر وحدة الأسمنت" decimals={2} error={errors.cementUnitPrice?.message} />
            <ReadOnlyField label="قيمة الأسمنت"><AmountText value={amountFromCents(cement)} /></ReadOnlyField>
          </div>

          {materialRows.fields.map((row, index) => {
            const rowErrors = errors.otherMaterials?.[index];
            return (
              <div key={row.id} className="grid grid-cols-1 items-end gap-4 rounded-lg border border-border p-3 sm:grid-cols-2 lg:grid-cols-5">
                <Input
                  label="اسم الخامة"
                  readOnly={saving}
                  maxLength={MAX_STATEMENT_MATERIAL_NAME}
                  error={rowErrors?.name?.message}
                  {...form.register(`otherMaterials.${index}.name`)}
                />
                <DecimalField {...common} name={`otherMaterials.${index}.quantity`} label="الكمية" decimals={3} error={rowErrors?.quantity?.message} />
                <DecimalField {...common} name={`otherMaterials.${index}.unitPrice`} label="سعر الوحدة" decimals={2} error={rowErrors?.unitPrice?.message} />
                <ReadOnlyField label="قيمة الخامة"><AmountText value={amountFromCents(otherValues[index] ?? null)} /></ReadOnlyField>
                <Button type="button" variant="secondary" disabled={saving} onClick={() => materialRows.remove(index)}>
                  <X size={16} aria-hidden="true" />
                  إزالة الخامة
                </Button>
              </div>
            );
          })}
          {(errors.otherMaterials?.message ?? errors.otherMaterials?.root?.message) && (
            <p role="alert" className="text-sm text-danger">
              {errors.otherMaterials?.message ?? errors.otherMaterials?.root?.message}
            </p>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={saving || materialRows.fields.length >= MAX_STATEMENT_OTHER_MATERIALS}
            onClick={() => materialRows.append({ name: "", quantity: "", unitPrice: "" })}
          >
            <Plus size={16} aria-hidden="true" />
            إضافة خامة
          </Button>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ReadOnlyField label="إجمالي الخامات">
              <AmountText value={materialsTotal} />
            </ReadOnlyField>
            <ReadOnlyField label="صافي الصرف">
              <AmountText value={netPayment} />
            </ReadOnlyField>
          </div>
        </FormSection>

        <FormSection title="أخرى">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(["insuranceStatus", "centralLetter", "coding"] as const).map((field) => (
              <Input
                key={field}
                label={STATEMENT_TEXT_LABELS[field]}
                autoComplete="off"
                readOnly={saving}
                error={errors[field]?.message}
                {...form.register(field)}
              />
            ))}
          </div>
          <Textarea
            label="ملاحظات"
            rows={2}
            readOnly={saving}
            error={errors.notes?.message}
            length={notes?.length ?? 0}
            maxChars={MAX_NOTES_LENGTH}
            {...form.register("notes")}
          />
          <div className="flex flex-col gap-2">
            <AttachmentUploadField label="المرفقات" files={newFiles} disabled={saving} pickButtonRef={pickButtonRef} />
            {statementId && existing && (
              <SavedAttachments
                attachments={existing}
                baseUrl={statementAttachmentsUrl(statementId)}
                onRemove={(attachment) => removeAttachment({ id: statementId, attachmentId: attachment.id })}
                disabled={saving}
                fallbackFocusRef={pickButtonRef}
                heading={<p className="text-xs font-semibold text-muted-foreground">المرفقات المحفوظة</p>}
              />
            )}
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}
