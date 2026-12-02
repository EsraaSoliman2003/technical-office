"use client";

import { useId, useRef, useState, type ComponentProps } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploadField } from "@/components/attachments/AttachmentUploadField";
import { SavedAttachments } from "@/components/attachments/SavedAttachments";
import { usePendingFiles, useWindowFileDropGuard } from "@/components/attachments/usePendingFiles";
import { ComboboxField, DateField, SelectField } from "@/components/form/fields";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { todayText } from "@/components/minutes/labels";
import { Button, Input, Modal, Textarea } from "@/components/ui";
import { uploadAttachments } from "@/lib/attachmentTransfer";
import {
  letterApi,
  letterAttachmentsUrl,
  letterAttachmentTags,
  MAX_LETTER_ATTACHMENTS,
  useCreateLetterMutation,
  useGetLetterQuery,
  useRemoveLetterAttachmentMutation,
  useUpdateLetterMutation,
} from "@/rtk/endpoints/letterApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { LetterDirection, LetterItem, SaveLetterRequest } from "@/types/letter";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import { MAX_NOTES_LENGTH } from "@/validation/codeText";
import {
  getLetterSchema,
  MAX_LETTER_SUBJECT_LENGTH,
  type LetterFormValues,
  type LetterSchemaType,
} from "@/validation/letterSchema";
import { LETTER_DIRECTION_LIST } from "./labels";
import { useLetterLists } from "./useLetterLists";

type LetterFormDialogProps = {
  /** Letter to edit; omit to add a new one. */
  item?: LetterItem;
  /** When adding: the list's project filter (exactly one chosen) pre-fills المشروع. */
  prefillProjectId?: string;
  onClose: () => void;
  /** Called after the letter was created (also when its upload then failed). */
  onCreated?: () => void;
};

const FORM_FIELDS = [
  "date",
  "direction",
  "projectId",
  "letterNumber",
  "agencyId",
  "fromSectorId",
  "toSectorId",
  "subject",
  "followUp",
  "replyDate",
  "followUpNumber",
  "notes",
  "hasCommitment",
  "commitmentOfficer",
  "commitmentDate",
] as const;

const orNull = (value: string) => value || null;

function toRequest(values: LetterSchemaType): SaveLetterRequest {
  return {
    date: values.date,
    direction: values.direction as LetterDirection,
    projectId: values.projectId,
    letterNumber: orNull(values.letterNumber),
    agencyId: orNull(values.agencyId),
    fromSectorId: orNull(values.fromSectorId),
    toSectorId: orNull(values.toSectorId),
    subject: values.subject,
    followUp: values.followUp,
    replyDate: orNull(values.replyDate),
    followUpNumber: orNull(values.followUpNumber),
    notes: orNull(values.notes),
    hasCommitment: values.hasCommitment,
    // Unticked الالتزام sends null for both.
    commitmentOfficer: values.hasCommitment ? orNull(values.commitmentOfficer) : null,
    commitmentDate: values.hasCommitment ? orNull(values.commitmentDate) : null,
  };
}

function savedRequestOf(item: LetterItem): SaveLetterRequest {
  return {
    date: item.date,
    direction: item.direction,
    projectId: item.projectId,
    letterNumber: item.letterNumber,
    agencyId: item.agencyId,
    fromSectorId: item.fromSectorId,
    toSectorId: item.toSectorId,
    subject: item.subject,
    followUp: item.followUp,
    replyDate: item.replyDate,
    followUpNumber: item.followUpNumber,
    notes: item.notes,
    hasCommitment: item.hasCommitment,
    commitmentOfficer: item.commitmentOfficer,
    commitmentDate: item.commitmentDate,
  };
}

/**
 * A labelled checkbox (متابعة / الالتزام). `locked` (while saving) ignores clicks instead of `disabled`, which
 * would drop the value from the form data.
 */
function CheckboxRow({ label, locked, ...props }: { label: string; locked: boolean } & ComponentProps<"input">) {
  return (
    <label className="flex h-11 cursor-pointer items-center gap-2 self-end text-sm font-semibold text-foreground">
      <input
        type="checkbox"
        aria-disabled={locked || undefined}
        onClickCapture={(event) => {
          if (locked) event.preventDefault();
        }}
        className="h-4 w-4 accent-primary"
        {...props}
      />
      {label}
    </label>
  );
}

/**
 * Add/edit a letter (جواب) with its attachments (max 10). الالتزام shows الظابط المكلف and تاريخ الالتزام;
 * unticking it clears them (sent as null). Save (button, Enter in the single-line fields, or F2 — Enter in
 * بخصوص / ملاحظات makes a new line): create/update, then upload the new files in one request. If the upload
 * fails, the dialog stays open in edit mode so it can be retried; the letter is never created twice. Esc
 * closes. Mount it only while open.
 */
export default function LetterFormDialog({ item, prefillProjectId, onClose, onCreated }: LetterFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const pickButtonRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  // The edited letter's own names show even before the lists load.
  const lists = useLetterLists(item);
  useWindowFileDropGuard();

  // The letter being edited; set after a create (ref: read synchronously by onSubmit).
  const [recordId, setRecordId] = useState<string | null>(item?.id ?? null);
  const recordIdRef = useRef<string | null>(item?.id ?? null);
  // Last values saved on the server (skip the PUT when only files are added).
  const savedRequestRef = useRef<SaveLetterRequest | null>(item ? savedRequestOf(item) : null);

  const { currentData: details } = useGetLetterQuery(recordId ?? skipToken);
  const existing = details?.attachments;
  const [removeAttachment] = useRemoveLetterAttachmentMutation();
  const [createRecord] = useCreateLetterMutation();
  const [updateRecord] = useUpdateLetterMutation();

  const form = useForm<LetterFormValues, unknown, LetterSchemaType>({
    resolver: zodResolver(getLetterSchema()),
    defaultValues: {
      date: item?.date ?? todayText(),
      direction: item?.direction ?? "",
      projectId: item?.projectId ?? prefillProjectId ?? "",
      letterNumber: item?.letterNumber ?? "",
      agencyId: item?.agencyId ?? "",
      fromSectorId: item?.fromSectorId ?? "",
      toSectorId: item?.toSectorId ?? "",
      subject: item?.subject ?? "",
      followUp: item?.followUp ?? false,
      replyDate: item?.replyDate ?? "",
      followUpNumber: item?.followUpNumber ?? "",
      notes: item?.notes ?? "",
      hasCommitment: item?.hasCommitment ?? false,
      commitmentOfficer: item?.commitmentOfficer ?? "",
      commitmentDate: item?.commitmentDate ?? "",
    },
  });
  const { errors } = form.formState;
  const [subject, notes, hasCommitment] = useWatch({
    control: form.control,
    name: ["subject", "notes", "hasCommitment"],
  });

  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const newFiles = usePendingFiles({
    existingCount: existing?.length ?? item?.attachmentCount ?? 0,
    maxCount: MAX_LETTER_ATTACHMENTS,
    disabled: saving,
  });

  // ---- Save ----
  const showSaveError = (failure: ApiFailure | undefined) => {
    if (failure?.status === 400) {
      const shown = applyServerFieldErrors(failure, FORM_FIELDS, (field, message, focus) =>
        form.setError(field, { type: "server", message }, { shouldFocus: focus })
      );
      if (shown) return;
    }
    // 404: the letter was deleted meanwhile; refresh the list.
    const id = recordIdRef.current;
    if (failure?.status === 404 && id) dispatch(letterApi.util.invalidateTags(letterAttachmentTags(id)));
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  const showUploadError = (failure: ApiFailure | undefined, sent: File[]) => {
    const hasFileErrors = newFiles.showServerErrors(failure, sent);
    const reason = failure?.status === 403 ? NO_PERMISSION_MESSAGE : hasFileErrors ? null : getFailureMessage(failure);
    setUploadError(
      `تم حفظ بيانات الجواب، لكن تعذر رفع المرفقات${reason ? `: ${reason}` : "."} يمكنك إعادة المحاولة بالضغط على «حفظ».`
    );
  };

  const onSubmit = async (values: LetterSchemaType) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setUploadError(null);
    try {
      const request = toRequest(values);
      let id = recordIdRef.current;

      if (!id || JSON.stringify(request) !== JSON.stringify(savedRequestRef.current)) {
        const result = id ? await updateRecord({ id, body: request }) : await createRecord(request);
        if ("error" in result) {
          showSaveError(isApiFailure(result.error) ? result.error : undefined);
          return;
        }
        savedRequestRef.current = request;
        if (!id) {
          id = result.data.id;
          recordIdRef.current = id;
          setRecordId(id);
          onCreated?.();
        }
      }

      if (newFiles.files.length > 0) {
        newFiles.setProgress(0);
        const sent = newFiles.files;
        try {
          await uploadAttachments(letterAttachmentsUrl(id), sent, { onProgress: newFiles.setProgress });
        } catch (error) {
          showUploadError(isApiFailure(error) ? error : undefined, sent);
          return;
        } finally {
          newFiles.setProgress(undefined);
          dispatch(letterApi.util.invalidateTags(letterAttachmentTags(id)));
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

  // Not while a confirmation (deleting a saved attachment) is open over this dialog.
  useSaveShortcut(() => {
    if (!savingRef.current && isInTopDialog(formRef.current)) formRef.current?.requestSubmit();
  });

  const commitment = form.register("hasCommitment");
  const isEdit = recordId !== null;
  const common = { control: form.control, disabled: saving };

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "تعديل جواب" : "إضافة جواب"}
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
        className="space-y-4"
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DateField {...common} name="date" label="التاريخ" error={errors.date?.message} />
          <SelectField
            {...common}
            name="direction"
            label="صادر / وارد"
            list={LETTER_DIRECTION_LIST}
            emptyLabel="اختر"
            error={errors.direction?.message}
          />
          <ComboboxField
            {...common}
            name="projectId"
            label="المشروع"
            list={lists.projects}
            required
            error={errors.projectId?.message}
          />
          <Input
            label="رقم المكاتبة"
            dir="ltr"
            autoComplete="off"
            readOnly={saving}
            error={errors.letterNumber?.message}
            {...form.register("letterNumber")}
          />
          <ComboboxField
            {...common}
            name="agencyId"
            label="الجهة"
            list={lists.agencies}
            error={errors.agencyId?.message}
          />
          <CheckboxRow label="متابعة" locked={saving} {...form.register("followUp")} />
        </div>

        <Textarea
          label="بخصوص"
          required
          rows={5}
          dir="auto"
          readOnly={saving}
          error={errors.subject?.message}
          length={subject?.length ?? 0}
          maxChars={MAX_LETTER_SUBJECT_LENGTH}
          {...form.register("subject")}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ComboboxField
            {...common}
            name="fromSectorId"
            label="من"
            list={lists.fromSectors}
            error={errors.fromSectorId?.message}
          />
          <ComboboxField
            {...common}
            name="toSectorId"
            label="الى"
            list={lists.toSectors}
            error={errors.toSectorId?.message}
          />
          <DateField {...common} name="replyDate" label="تاريخ الرد" error={errors.replyDate?.message} />
          <Input
            label="رقم المتابعة"
            dir="ltr"
            autoComplete="off"
            readOnly={saving}
            error={errors.followUpNumber?.message}
            {...form.register("followUpNumber")}
          />
        </div>

        <Textarea
          label="ملاحظات"
          rows={2}
          dir="auto"
          readOnly={saving}
          error={errors.notes?.message}
          length={notes?.length ?? 0}
          maxChars={MAX_NOTES_LENGTH}
          {...form.register("notes")}
        />

        <div className="grid grid-cols-1 gap-4 rounded-lg border border-border p-3 sm:grid-cols-3">
          <CheckboxRow
            label="الالتزام"
            locked={saving}
            {...commitment}
            onChange={(event) => {
              void commitment.onChange(event);
              // Unticked: the officer and date are hidden and sent as null.
              if (!event.target.checked) {
                form.setValue("commitmentOfficer", "");
                form.setValue("commitmentDate", "");
                form.clearErrors(["commitmentOfficer", "commitmentDate"]);
              }
            }}
          />
          {hasCommitment && (
            <>
              <Input
                label="الظابط المكلف"
                autoComplete="off"
                readOnly={saving}
                error={errors.commitmentOfficer?.message}
                {...form.register("commitmentOfficer")}
              />
              <DateField
                {...common}
                name="commitmentDate"
                label="تاريخ الالتزام"
                error={errors.commitmentDate?.message}
              />
            </>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <AttachmentUploadField label="المرفقات" files={newFiles} disabled={saving} pickButtonRef={pickButtonRef} />
          {recordId && existing && (
            <SavedAttachments
              attachments={existing}
              baseUrl={letterAttachmentsUrl(recordId)}
              onRemove={(attachment) => removeAttachment({ id: recordId, attachmentId: attachment.id })}
              disabled={saving}
              fallbackFocusRef={pickButtonRef}
              heading={<p className="text-xs font-semibold text-muted-foreground">المرفقات المحفوظة</p>}
            />
          )}
        </div>
      </form>
    </Modal>
  );
}
