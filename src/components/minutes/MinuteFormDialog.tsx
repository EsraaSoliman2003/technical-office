"use client";

import { useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploadField } from "@/components/attachments/AttachmentUploadField";
import { SavedAttachments } from "@/components/attachments/SavedAttachments";
import { usePendingFiles, useWindowFileDropGuard } from "@/components/attachments/usePendingFiles";
import { ComboboxField, DateField } from "@/components/form/fields";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { useOptionList } from "@/components/options/useOptionList";
import { Button, Modal, Textarea } from "@/components/ui";
import { uploadAttachments } from "@/lib/attachmentTransfer";
import {
  MAX_MINUTE_ATTACHMENTS,
  minuteApi,
  minuteAttachmentsUrl,
  minuteAttachmentTags,
  useCreateMinuteMutation,
  useGetMinuteQuery,
  useRemoveMinuteAttachmentMutation,
  useUpdateMinuteMutation,
} from "@/rtk/endpoints/minuteApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { MinuteItem, SaveMinuteRequest } from "@/types/minute";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import { MAX_NOTES_LENGTH } from "@/validation/codeText";
import {
  getMinuteSchema,
  MAX_MINUTE_SUBJECT_LENGTH,
  type MinuteFormValues,
  type MinuteSchemaType,
} from "@/validation/minuteSchema";
import { todayText } from "./labels";

type MinuteFormDialogProps = {
  /** Minute to edit; omit to add a new one. */
  item?: MinuteItem;
  /** When adding: the list's project filter pre-fills المشروع. */
  prefillProjectId?: string;
  onClose: () => void;
  /** Called after the minute was created (also when its upload then failed). */
  onCreated?: () => void;
};

const FORM_FIELDS = ["date", "projectId", "subject", "notes"] as const;

function toRequest(values: MinuteSchemaType): SaveMinuteRequest {
  return { date: values.date, projectId: values.projectId, subject: values.subject, notes: values.notes || null };
}

function savedRequestOf(item: MinuteItem): SaveMinuteRequest {
  return { date: item.date, projectId: item.projectId, subject: item.subject, notes: item.notes };
}

/**
 * Add/edit a minute (محضر) with its attachments (max 10). Save (button, Enter in التاريخ, or F2 —
 * Enter in بخصوص / ملاحظات makes a new line): create/update, then upload the new files in one
 * request. If the upload fails, the dialog stays open in edit mode so it can be retried; the
 * minute is never created twice. Esc closes. Mount it only while open.
 */
export default function MinuteFormDialog({ item, prefillProjectId, onClose, onCreated }: MinuteFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const pickButtonRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  // The edited minute's own project name shows even before the list loads.
  const projects = useOptionList(useProjectOptionsQuery(), item?.projectId, item?.projectName);
  useWindowFileDropGuard();

  // The minute being edited; set after a create (ref: read synchronously by onSubmit).
  const [recordId, setRecordId] = useState<string | null>(item?.id ?? null);
  const recordIdRef = useRef<string | null>(item?.id ?? null);
  // Last values saved on the server (skip the PUT when only files are added).
  const savedRequestRef = useRef<SaveMinuteRequest | null>(item ? savedRequestOf(item) : null);

  const { currentData: details } = useGetMinuteQuery(recordId ?? skipToken);
  const existing = details?.attachments;
  const [removeAttachment] = useRemoveMinuteAttachmentMutation();
  const [createRecord] = useCreateMinuteMutation();
  const [updateRecord] = useUpdateMinuteMutation();

  const form = useForm<MinuteFormValues, unknown, MinuteSchemaType>({
    resolver: zodResolver(getMinuteSchema()),
    defaultValues: {
      date: item?.date ?? todayText(),
      projectId: item?.projectId ?? prefillProjectId ?? "",
      subject: item?.subject ?? "",
      notes: item?.notes ?? "",
    },
  });
  const { errors } = form.formState;
  const [subject, notes] = useWatch({ control: form.control, name: ["subject", "notes"] });

  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const newFiles = usePendingFiles({
    existingCount: existing?.length ?? item?.attachmentCount ?? 0,
    maxCount: MAX_MINUTE_ATTACHMENTS,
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
    // 404: the minute was deleted meanwhile; refresh the list.
    const id = recordIdRef.current;
    if (failure?.status === 404 && id) dispatch(minuteApi.util.invalidateTags(minuteAttachmentTags(id)));
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  const showUploadError = (failure: ApiFailure | undefined, sent: File[]) => {
    const hasFileErrors = newFiles.showServerErrors(failure, sent);
    const reason = failure?.status === 403 ? NO_PERMISSION_MESSAGE : hasFileErrors ? null : getFailureMessage(failure);
    setUploadError(
      `تم حفظ بيانات المحضر، لكن تعذر رفع المرفقات${reason ? `: ${reason}` : "."} يمكنك إعادة المحاولة بالضغط على «حفظ».`
    );
  };

  const onSubmit = async (values: MinuteSchemaType) => {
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
          await uploadAttachments(minuteAttachmentsUrl(id), sent, { onProgress: newFiles.setProgress });
        } catch (error) {
          showUploadError(isApiFailure(error) ? error : undefined, sent);
          return;
        } finally {
          newFiles.setProgress(undefined);
          dispatch(minuteApi.util.invalidateTags(minuteAttachmentTags(id)));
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

  const isEdit = recordId !== null;

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "تعديل محضر" : "إضافة محضر"}
      size="lg"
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DateField
            control={form.control}
            name="date"
            label="التاريخ"
            disabled={saving}
            error={errors.date?.message}
          />
          <ComboboxField
            control={form.control}
            name="projectId"
            label="المشروع"
            list={projects}
            required
            disabled={saving}
            error={errors.projectId?.message}
          />
        </div>

        <Textarea
          label="بخصوص"
          required
          rows={6}
          dir="auto"
          readOnly={saving}
          error={errors.subject?.message}
          length={subject?.length ?? 0}
          maxChars={MAX_MINUTE_SUBJECT_LENGTH}
          {...form.register("subject")}
        />

        <Textarea
          label="ملاحظات"
          rows={3}
          dir="auto"
          readOnly={saving}
          error={errors.notes?.message}
          length={notes?.length ?? 0}
          maxChars={MAX_NOTES_LENGTH}
          {...form.register("notes")}
        />

        <div className="flex flex-col gap-2">
          <AttachmentUploadField label="المرفقات" files={newFiles} disabled={saving} pickButtonRef={pickButtonRef} />
          {recordId && existing && (
            <SavedAttachments
              attachments={existing}
              baseUrl={minuteAttachmentsUrl(recordId)}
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
