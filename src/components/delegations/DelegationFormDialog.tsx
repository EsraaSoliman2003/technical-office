"use client";

import { useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ComboboxField, DateField, QuantityField, SelectField } from "@/components/form/fields";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { Button, Input, Modal } from "@/components/ui";
import { formatQuantity, parseDecimal } from "@/lib/numbers";
import { useCreateDelegationMutation, useUpdateDelegationMutation } from "@/rtk/endpoints/delegationApi";
import type { DelegationItem, DelegationStatus, SaveDelegationRequest } from "@/types/delegation";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import {
  getDelegationSchema,
  type DelegationFormValues,
  type DelegationSchemaType,
} from "@/validation/delegationSchema";
import { useDelegationLists } from "./useDelegationLists";

type DelegationFormDialogProps = {
  /** Delegation to edit; omit to add a new one. */
  item?: DelegationItem;
  /** When adding: the list's project filter (exactly one chosen) pre-fills اسم المشروع. */
  prefillProjectId?: string;
  onClose: () => void;
  /** Called after the delegation was created. */
  onCreated?: () => void;
};

const FORM_FIELDS = [
  "projectId",
  "projectCode",
  "projectItem",
  "delegationDate",
  "materialType",
  "contractId",
  "delegationNumber",
  "quantity",
  "factoryId",
  "transportCompanyId",
  "status",
  "subUnit",
] as const;

function toRequest(values: DelegationSchemaType): SaveDelegationRequest {
  return {
    projectId: values.projectId,
    projectCode: values.projectCode || null,
    projectItem: values.projectItem || null,
    delegationDate: values.delegationDate || null,
    materialType: values.materialType || null,
    contractId: values.contractId,
    delegationNumber: values.delegationNumber,
    quantity: parseDecimal(values.quantity) ?? 0,
    factoryId: values.factoryId,
    transportCompanyId: values.transportCompanyId,
    status: values.status as DelegationStatus,
    subUnit: values.subUnit || null,
  };
}

/**
 * Add/edit a delegation (تفويض). رقم أمر التوريد lists the chosen project's contracts only; changing the project
 * clears it. Save (button, Enter or F2): create/update. Esc closes. Mount it only while open.
 */
export default function DelegationFormDialog({
  item,
  prefillProjectId,
  onClose,
  onCreated,
}: DelegationFormDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const listFallbackFocusRef = useListFallbackFocus();
  const [createRecord] = useCreateDelegationMutation();
  const [updateRecord] = useUpdateDelegationMutation();

  const form = useForm<DelegationFormValues, unknown, DelegationSchemaType>({
    resolver: zodResolver(getDelegationSchema()),
    defaultValues: {
      projectId: item?.projectId ?? prefillProjectId ?? "",
      projectCode: item?.projectCode ?? "",
      projectItem: item?.projectItem ?? "",
      delegationDate: item?.delegationDate ?? "",
      materialType: item?.materialType ?? "",
      contractId: item?.contractId ?? "",
      delegationNumber: item?.delegationNumber ?? "",
      quantity: item ? formatQuantity(item.quantity) : "",
      factoryId: item?.factoryId ?? "",
      transportCompanyId: item?.transportCompanyId ?? "",
      status: item?.status ?? "",
      subUnit: item?.subUnit ?? "",
    },
  });
  const { errors } = form.formState;
  const projectId = useWatch({ control: form.control, name: "projectId" });
  // The edited delegation's own names show even before the lists load.
  const lists = useDelegationLists(item, projectId);

  const [saving, setSaving] = useState(false);

  const showSaveError = (failure: ApiFailure | undefined) => {
    if (failure?.status === 400) {
      const shown = applyServerFieldErrors(failure, FORM_FIELDS, (field, message, focus) =>
        form.setError(field, { type: "server", message }, { shouldFocus: focus })
      );
      if (shown) return;
    }
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  const onSubmit = async (values: DelegationSchemaType) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const request = toRequest(values);
      const result = item ? await updateRecord({ id: item.id, body: request }) : await createRecord(request);
      if ("error" in result) {
        showSaveError(isApiFailure(result.error) ? result.error : undefined);
        return;
      }
      if (!item) onCreated?.();
      toast.success("تم الحفظ بنجاح");
      onClose();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  useSaveShortcut(() => {
    if (!savingRef.current && isInTopDialog(formRef.current)) formRef.current?.requestSubmit();
  });

  const common = { control: form.control, disabled: saving };

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? "تعديل تفويض" : "إضافة تفويض"}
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
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <Input
          label="كود المشروع"
          dir="ltr"
          autoComplete="off"
          readOnly={saving}
          error={errors.projectCode?.message}
          {...form.register("projectCode")}
        />
        <ComboboxField
          {...common}
          name="projectId"
          label="اسم المشروع"
          list={lists.projects}
          required
          error={errors.projectId?.message}
          onValueChange={(value) => {
            // أمر التوريد belongs to a project: choose it again for the new one.
            if (value !== projectId) {
              form.setValue("contractId", "", { shouldDirty: true });
              form.clearErrors("contractId");
            }
          }}
        />
        <Input
          label="المنطقة أو القطاع"
          autoComplete="off"
          readOnly={saving}
          error={errors.projectItem?.message}
          {...form.register("projectItem")}
        />
        <ComboboxField
          {...common}
          disabled={saving || !projectId}
          name="contractId"
          label="رقم أمر التوريد"
          list={lists.contracts}
          placeholder={projectId ? "ابحث برقم أمر التوريد أو اسم العقد" : "اختر المشروع أولًا"}
          emptyText={lists.contracts.options.length ? undefined : "لا توجد أوامر توريد لهذا المشروع"}
          required
          error={errors.contractId?.message}
        />
        <Input
          label="رقم التفويض"
          required
          dir="ltr"
          autoComplete="off"
          readOnly={saving}
          error={errors.delegationNumber?.message}
          {...form.register("delegationNumber")}
        />
        <DateField {...common} name="delegationDate" label="تاريخ التفويض" error={errors.delegationDate?.message} />
        <SelectField
          {...common}
          name="materialType"
          label="نوع الخامة"
          list={lists.materialTypes}
          emptyLabel="اختر"
          error={errors.materialType?.message}
        />
        <QuantityField {...common} name="quantity" label="كمية التفويض" error={errors.quantity?.message} />
        <ComboboxField
          {...common}
          name="factoryId"
          label="اسم المصنع"
          list={lists.factories}
          required
          error={errors.factoryId?.message}
        />
        <ComboboxField
          {...common}
          name="transportCompanyId"
          label="شركة النقل"
          list={lists.transportCompanies}
          required
          error={errors.transportCompanyId?.message}
        />
        <SelectField
          {...common}
          name="status"
          label="موقف التفويض"
          list={lists.statuses}
          emptyLabel="اختر"
          error={errors.status?.message}
        />
        <Input
          label="الوحدة الفرعية"
          autoComplete="off"
          readOnly={saving}
          error={errors.subUnit?.message}
          {...form.register("subUnit")}
        />
      </form>
    </Modal>
  );
}
