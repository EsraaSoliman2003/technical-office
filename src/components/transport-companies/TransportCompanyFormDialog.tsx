"use client";

import { useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ComboboxField } from "@/components/form/fields";
import { applyServerFieldErrors, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import type { OptionList } from "@/components/options/useOptionList";
import { Button, Input, Modal } from "@/components/ui";
import {
  useCreateTransportCompanyMutation,
  useUpdateTransportCompanyMutation,
} from "@/rtk/endpoints/transportCompanyApi";
import type { TransportCompanyDto } from "@/types/transportCompany";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE } from "@/utils/apiFailure";
import { getLookupSchema } from "@/validation/lookupSchema";

const getSchema = () => getLookupSchema().extend({ materialId: z.string() });
type FormValues = z.infer<ReturnType<typeof getSchema>>;

const FORM_FIELDS = ["name", "materialId"] as const;

type TransportCompanyFormDialogProps = {
  /** Company to edit; omit to add a new one. */
  item?: TransportCompanyDto;
  /** الخامات (with the edited row's own material). */
  materials: OptionList;
  onClose: () => void;
  /** Called after a successful create (not after an edit). */
  onCreated?: () => void;
};

/** Add/edit a transport company: its name and نوع الخامة (optional). Save: button, Enter or F2. Esc closes. */
export default function TransportCompanyFormDialog({
  item,
  materials,
  onClose,
  onCreated,
}: TransportCompanyFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const listFallbackFocusRef = useListFallbackFocus();
  const [createRecord] = useCreateTransportCompanyMutation();
  const [updateRecord] = useUpdateTransportCompanyMutation();
  const [saving, setSaving] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(getSchema()),
    defaultValues: { name: item?.name ?? "", materialId: item?.materialId ?? "" },
  });
  const { errors } = form.formState;

  const onSubmit = async (values: FormValues) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const body = { name: values.name, materialId: values.materialId || null };
      const result = item ? await updateRecord({ id: item.id, body }) : await createRecord(body);
      if ("error" in result) {
        const failure = isApiFailure(result.error) ? result.error : undefined;
        if (failure && (failure.status === 400 || failure.status === 409)) {
          applyServerFieldErrors(
            failure,
            FORM_FIELDS,
            (field, message, focus) => form.setError(field, { type: "server", message }, { shouldFocus: focus }),
            "name"
          );
        } else {
          toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
        }
        return;
      }
      toast.success("تم الحفظ بنجاح");
      onClose();
      if (!item) onCreated?.();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  useSaveShortcut(() => {
    if (!savingRef.current) formRef.current?.requestSubmit();
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? "تعديل شركة النقل" : "إضافة شركة النقل"}
      size="sm"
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
        <Input
          label="شركة النقل"
          required
          autoComplete="off"
          data-autofocus
          readOnly={saving}
          error={errors.name?.message}
          {...form.register("name")}
        />
        <ComboboxField
          control={form.control}
          name="materialId"
          label="نوع الخامة"
          list={materials}
          portalList
          disabled={saving}
          error={errors.materialId?.message}
        />
      </form>
    </Modal>
  );
}
