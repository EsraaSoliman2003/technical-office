"use client";

import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploadField } from "@/components/attachments/AttachmentUploadField";
import { SavedAttachments } from "@/components/attachments/SavedAttachments";
import { usePendingFiles, useWindowFileDropGuard } from "@/components/attachments/usePendingFiles";
import { ContractNumberField, ContractSummaryFields, useContractSummary } from "@/components/contracts/ContractSummary";
import { CONTRACT_VALUE_LABELS } from "@/components/contracts/labels";
import { ComboboxField, DateField, DecimalField, SelectField } from "@/components/form/fields";
import { FormSection, ReadOnlyField } from "@/components/form/FormSection";
import { AmountText, PercentText } from "@/components/list/cells";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { Badge, Button, Input, Modal, Textarea } from "@/components/ui";
import { uploadAttachments } from "@/lib/attachmentTransfer";
import { cn } from "@/lib/cn";
import { checkDecimal, formatAmount, formatQuantity, parseDecimal, percentOf } from "@/lib/numbers";
import { useGetContractQuery } from "@/rtk/endpoints/contractApi";
import {
  statementApi,
  statementAttachmentsUrl,
  statementAttachmentTags,
  useCreateStatementMutation,
  useGetStatementQuery,
  useListContractStatementsQuery,
  useRemoveStatementAttachmentMutation,
  useUpdateStatementMutation,
} from "@/rtk/endpoints/statementApi";
import { useAppDispatch } from "@/rtk/hooks";
import {
  STATEMENT_DATE_FIELDS,
  STATEMENT_TEXT_FIELDS,
  type SaveStatementRequest,
  type StatementDateField,
  type StatementItem,
  type StatementLegacyMaterial,
  type StatementMaterialLine,
  type StatementTextField,
} from "@/types/statement";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import { MAX_NOTES_LENGTH } from "@/validation/codeText";
import {
  getStatementSchema,
  type StatementFormValues,
  type StatementSchemaType,
} from "@/validation/statementSchema";
import {
  DEFAULT_INSTALLMENT,
  overContractValueMessage,
  PAYMENT_PERCENT_LABEL,
  SPENT_PERCENT_FIELDS,
  SPENT_PERCENT_LABELS,
  STATEMENT_DATE_LABELS,
  STATEMENT_STATUS_VARIANTS,
  STATEMENT_TEXT_LABELS,
  statementStatusOf,
} from "./labels";
import { installmentOrderMessage, nextInstallment } from "./installmentOrder";
import { amountFromCents, materialCents, netPaymentCents } from "./materialPricing";
import { overEstimateMessage, StatementMaterialsField, type StatementMaterialChoice } from "./StatementMaterialsField";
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
  "installment",
  "notes",
  ...STATEMENT_DATE_FIELDS,
  "materials",
  ...STATEMENT_TEXT_FIELDS,
] as const;

// تاريخ الرجوع isn't edited here; a saved one is sent back unchanged.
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
    installment: values.installment,
    notes: orNull(values.notes),
    materials: values.materials.map(({ materialId, quantity }) => ({ materialId, quantity: parseDecimal(quantity)! })),
    ...(Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, orNull(values[field])])) as Record<
      StatementDateField,
      string | null
    >),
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
    installment: statement.installment,
    notes: statement.notes,
    materials: (statement.materials ?? []).map(({ materialId, quantity }) => ({ materialId, quantity })),
    ...(Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, statement[field]])) as Record<
      StatementDateField,
      string | null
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
    installment: statement?.installment ?? DEFAULT_INSTALLMENT,
    notes: statement?.notes ?? "",
    materials: (statement?.materials ?? []).map(({ materialId, quantity }) => ({
      materialId,
      quantity: formatQuantity(quantity),
    })),
    ...(Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, statement?.[field] ?? ""])) as Record<
      StatementDateField,
      string
    >),
    ...(Object.fromEntries(STATEMENT_TEXT_FIELDS.map((field) => [field, statement?.[field] ?? ""])) as Record<
      StatementTextField,
      string
    >),
  };
}

/** What the server last saved: the contract, its lines (their kept prices) and the خامات سابقة. */
type SavedMaterials = { contractId: string | null; lines: StatementMaterialLine[]; legacy: StatementLegacyMaterial[] };

const savedMaterialsOf = (statement?: StatementItem): SavedMaterials => ({
  contractId: statement?.contractId ?? null,
  lines: statement?.materials ?? [],
  legacy: statement?.legacyMaterials ?? [],
});

/** A price as the text materialCents reads. */
const priceText = (value: number) => value.toFixed(2);

/**
 * What this statement last saved: `percent` (نسبة المستخلص من قيمة العقد, valid while the amount and contract stay the
 * same), its part of the contract's totals (`paid`: also of إجمالي المنصرف) and its دفعة.
 */
type SavedAmount = { percent: number | null; amount: number; contractId: string; paid: boolean; installment: string };

const savedAmountOf = (statement: StatementItem): SavedAmount => ({
  percent: statement.paymentPercent,
  amount: statement.amount,
  contractId: statement.contractId,
  paid: statement.paymentDate !== null,
  installment: statement.installment,
});

/**
 * Add/edit a statement (المستخلص) in sections: بيانات العقد (from the chosen contract), حساب قيمة
 * المستخلص, مسار المستخلص, الخصومات والصرف and أخرى (with attachments). موقف المستخلص and نسبة
 * المستخلص من قيمة العقد are calculated by the server (live previews until saved). Save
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
  // نسبة المستخلص من قيمة العقد, the lines and totals: the saved values, then the server's after each save.
  const [savedMaterials, setSavedMaterials] = useState(() => savedMaterialsOf(statement));
  const [savedAmount, setSavedAmount] = useState(() => (statement ? savedAmountOf(statement) : null));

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
  const [contractId, amount, notes, materialRows, paymentDate, installment] = useWatch({
    control: form.control,
    name: ["contractId", "amount", "notes", "materials", "paymentDate", "installment"],
  });
  const status = statementStatusOf(paymentDate);

  // ---- بيانات العقد: from the chosen contract (the edited statement's own copy until it loads) ----
  const contractInfo = useContractSummary(contractId, statement);

  // ---- الخامات: picked from the contract's خامات العقد at its prices. A line the statement already has (same
  // contract) keeps its saved price, as the server does; another contract prices every line afresh. ----
  const contractQuery = useGetContractQuery(contractId || skipToken);
  const materialChoices = useMemo<StatementMaterialChoice[]>(() => {
    const keep = savedMaterials.contractId === contractId ? savedMaterials.lines : [];
    const fromContract = (contractQuery.currentData?.materials ?? []).map((material) => {
      const saved = keep.find((line) => line.materialId === material.materialId);
      return {
        materialId: material.materialId,
        name: material.materialName,
        unitPrice: saved?.unitPrice ?? material.unitPrice,
        maxQuantity: material.estimatedQuantity,
        savedQuantity: saved?.quantity ?? null,
      };
    });
    const keptOnly = keep
      .filter((line) => !fromContract.some((choice) => choice.materialId === line.materialId))
      .map((line) => ({
        materialId: line.materialId,
        name: line.materialName,
        unitPrice: line.unitPrice,
        maxQuantity: null,
        savedQuantity: line.quantity,
      }));
    return [...fromContract, ...keptOnly];
  }, [contractQuery.currentData, contractId, savedMaterials]);
  // Another contract: its materials differ, so the rows are cleared.
  const rowsContractRef = useRef(contractId);
  useEffect(() => {
    if (rowsContractRef.current === contractId) return;
    rowsContractRef.current = contractId;
    form.setValue("materials", []);
  }, [contractId, form]);

  // ---- دفعة: the contract's statements are added in order; a new one starts at the next one ----
  const { currentData: contractStatements } = useListContractStatementsQuery(contractId || skipToken);
  const otherInstallments = useMemo(
    () => contractStatements?.filter((item) => item.id !== statementId).map((item) => item.installment),
    [contractStatements, statementId]
  );
  const installmentTouched = Boolean(form.formState.dirtyFields.installment);
  useEffect(() => {
    if (statementId || installmentTouched || !otherInstallments) return;
    form.resetField("installment", { defaultValue: nextInstallment(otherInstallments) ?? DEFAULT_INSTALLMENT });
  }, [statementId, installmentTouched, otherInstallments, form]);

  // ---- Live values ----
  const amountValue = amountOf(amount);
  const own = savedAmount?.contractId === contractId ? savedAmount : null;
  const percent = own && own.amount === amountValue ? own.percent : percentOf(amountValue, contractInfo.value);
  // نسب المنصرف and the limits: the contract's totals with this statement as it is now in the form.
  const contract = contractInfo.contract;
  const spentTotal = contract && contract.spentTotal - (own?.paid ? own.amount : 0) + (paymentDate ? (amountValue ?? 0) : 0);
  const spentPercents = {
    spentOfContractPercent: percentOf(spentTotal, contract?.contractValue),
    spentOfExecutedPercent: percentOf(spentTotal, contract?.executedValue),
    spentOfFinalInventoryPercent: percentOf(spentTotal, contract?.finalInventoryValue),
  };
  const installmentError =
    otherInstallments &&
    installmentOrderMessage(
      installment,
      otherInstallments,
      (value) => lists.installments.nameOf(value) ?? value,
      own?.installment
    );
  // Shown while typing; the server decides. An amount that isn't raised is accepted even over the limit.
  const amountLimitError =
    contract && amountValue !== null && !(own && amountValue <= own.amount)
      ? overContractValueMessage(contract.statementsTotal - (own?.amount ?? 0) + amountValue, contract)
      : undefined;
  const lineCents = (materialRows ?? []).map((row) => {
    const choice = materialChoices.find((item) => item.materialId === row.materialId);
    return choice ? materialCents(row.quantity, priceText(choice.unitPrice)) : null;
  });
  // الكمية can't exceed the contract's الكمية التقديرية (shown while typing; the save is refused too).
  const limitErrors = (materialRows ?? []).map((row) =>
    overEstimateMessage(
      row.quantity,
      materialChoices.find((item) => item.materialId === row.materialId)
    )
  );
  const legacyCents = savedMaterials.legacy.map((line) => materialCents("", "", line.value));
  const totalCents = [...lineCents, ...legacyCents].reduce<bigint>(
    (total, value) => total + (value ?? BigInt(0)),
    BigInt(0)
  );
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
      const rowFields = (materialRows ?? []).flatMap((_, index) =>
        (["materialId", "quantity"] as const).map((field) => `materials.${index}.${field}` as const)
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
    if (installmentError) {
      form.setFocus("installment");
      return;
    }
    const overLimit = limitErrors.findIndex(Boolean);
    if (overLimit >= 0) {
      form.setFocus(`materials.${overLimit}.quantity`);
      return;
    }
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
        setSavedMaterials(savedMaterialsOf(result.data));
        setSavedAmount(savedAmountOf(result.data));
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
              error={errors.amount?.message ?? amountLimitError}
            />
            <ReadOnlyField label={PAYMENT_PERCENT_LABEL}>
              <span className="font-semibold text-foreground">
                <PercentText value={percent} />
              </span>
            </ReadOnlyField>
            <SelectField
              {...common}
              name="installment"
              label="دفعة"
              list={lists.installments}
              required
              error={installmentError ?? errors.installment?.message}
            />
            <Input
              label={STATEMENT_TEXT_LABELS.specialist}
              autoComplete="off"
              readOnly={saving}
              error={errors.specialist?.message}
              {...form.register("specialist")}
            />
          </div>
        </FormSection>

        <FormSection title="نسب المنصرف من العقد">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["إجمالي المستخلصات المصروفة", spentTotal],
                [CONTRACT_VALUE_LABELS.executedValue, contract?.executedValue],
                [CONTRACT_VALUE_LABELS.finalInventoryValue, contract?.finalInventoryValue],
              ] as const
            ).map(([label, value]) => (
              <ReadOnlyField key={label} label={label}>
                {contract ? <AmountText value={value ?? null} /> : contractInfo.text(null)}
              </ReadOnlyField>
            ))}
            {SPENT_PERCENT_FIELDS.map((field) => (
              <ReadOnlyField key={field} label={SPENT_PERCENT_LABELS[field]}>
                <span className="font-semibold text-foreground">
                  {contract ? <PercentText value={spentPercents[field]} /> : contractInfo.text(null)}
                </span>
              </ReadOnlyField>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            تُحسب من إجمالي مستخلصات العقد التي لها تاريخ صرف، بما فيها هذا المستخلص.
          </p>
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
              <Badge variant={STATEMENT_STATUS_VARIANTS[status]}>{lists.statuses.nameOf(status) ?? "—"}</Badge>
            </ReadOnlyField>
          </div>
          <p className="text-xs text-muted-foreground">
            يتحدد الموقف تلقائيًا من تاريخ الصرف: عند تسجيله يصبح المستخلص «تم الصرف»، وبدونه «لم يتم الصرف».
          </p>
        </FormSection>

        <FormSection title="الخصومات والصرف">
          <StatementMaterialsField
            form={form}
            choices={materialChoices}
            values={lineCents.map(amountFromCents)}
            limitErrors={limitErrors}
            legacy={savedMaterials.legacy}
            total={materialsTotal}
            contractChosen={Boolean(contractId)}
            loading={contractQuery.isFetching && !contractQuery.currentData}
            loadError={contractQuery.isError ? "تعذر تحميل خامات العقد" : undefined}
            disabled={saving}
          />

          {/* الصرف: the totals as tiles; صافي الصرف is red when the materials exceed the amount. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-muted/40 px-4 py-3">
              <p className="text-xs text-muted-foreground">إجمالي الخامات</p>
              <p className="mt-1 text-base font-semibold text-foreground">
                <AmountText value={materialsTotal} />
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/40 px-4 py-3">
              <p className="text-xs text-muted-foreground">صافي الصرف</p>
              <p
                className={cn(
                  "mt-1 text-xl font-bold",
                  netPayment !== null && netPayment < 0 ? "text-danger" : "text-foreground"
                )}
              >
                <AmountText value={netPayment} />
              </p>
            </div>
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
