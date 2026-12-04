"use client";

import { useId, useMemo, useRef, useState, type RefObject } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle, X } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploadField } from "@/components/attachments/AttachmentUploadField";
import { CategoryAttachmentsField, uploadCategoryFiles } from "@/components/attachments/categories";
import { SavedAttachments } from "@/components/attachments/SavedAttachments";
import {
  usePendingFiles,
  useWindowFileDropGuard,
  type PendingFiles,
} from "@/components/attachments/usePendingFiles";
import { ComboboxField } from "@/components/form/fields";
import { applyServerFieldErrors, isInTopDialog, useSaveShortcut } from "@/components/list/formHelpers";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { useOptionList } from "@/components/options/useOptionList";
import { Button, Input, Modal } from "@/components/ui";
import { uploadAttachments } from "@/lib/attachmentTransfer";
import { cn } from "@/lib/cn";
import { checkDecimal, formatAmount, parseDecimal } from "@/lib/numbers";
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES } from "@/lib/projectStatus";
import {
  companyApi,
  companyAttachmentsUrl,
  companyAttachmentTags,
  useCompanyOptionsQuery,
  useCreateCompanyMutation,
  useGetCompanyQuery,
  useRemoveCompanyAttachmentMutation,
  useUpdateCompanyMutation,
} from "@/rtk/endpoints/companyApi";
import { useDelegationOptionsQuery } from "@/rtk/endpoints/delegationApi";
import {
  projectApi,
  projectAttachmentsUrl,
  projectAttachmentTags,
  useCreateProjectMutation,
  useGetProjectQuery,
  useMaterialOptionsQuery,
  useRemoveProjectAttachmentMutation,
  useUpdateProjectMutation,
} from "@/rtk/endpoints/projectApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { CompanyInput } from "@/types/company";
import type {
  MaterialOption,
  ProjectAttachmentCategory,
  ProjectListItemDto,
  SaveProjectRequest,
} from "@/types/project";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE, type ApiFailure } from "@/utils/apiFailure";
import { normalizeMobile } from "@/validation/companySchema";
import { getProjectSchema, type ProjectSchemaType } from "@/validation/projectSchema";
import { PROJECT_ATTACHMENT_CATEGORIES, PROJECT_ATTACHMENT_LABELS } from "./attachmentCategories";
import { ProjectMaterialsField } from "./ProjectMaterialsField";

type ProjectFormDialogProps = {
  /** Project to edit; omit to add a new one. */
  project?: ProjectListItemDto;
  onClose: () => void;
  /** Called after the project was created (also when an upload then failed). */
  onCreated?: () => void;
};

const FORM_FIELDS = [
  "name",
  "allocatedAmount",
  "status",
  "progressPercent",
  "startDate",
  "completionDate",
  "companyId",
  "delegationId",
] as const;

/** `/api/companies` error keys → the company fields of this form. */
const COMPANY_FIELDS = {
  name: "companyName",
  commercialRegister: "companyCommercialRegister",
  mobile: "companyMobile",
} as const;

/** The company fields as `/api/companies` takes them (`name`: the new company's, or the chosen one's). */
function companyInputOf(values: ProjectSchemaType, name: string): CompanyInput {
  return {
    name,
    commercialRegister: values.companyCommercialRegister || null,
    mobile: values.companyMobile ? normalizeMobile(values.companyMobile) : null,
  };
}

const sameCompany = (a: CompanyInput, b: CompanyInput) =>
  a.name === b.name && a.commercialRegister === b.commercialRegister && a.mobile === b.mobile;

function toRequest(values: ProjectSchemaType, companyId: string | null): SaveProjectRequest {
  return {
    name: values.name,
    allocatedAmount: parseDecimal(values.allocatedAmount) ?? 0,
    status: values.status,
    progressPercent: parseDecimal(values.progressPercent) ?? 0,
    startDate: values.startDate || null,
    completionDate: values.completionDate || null,
    materials: values.materials.map((row) => ({ materialId: row.materialId, value: parseDecimal(row.value) ?? 0 })),
    companyId,
    delegationId: values.delegationId || null,
  };
}

function savedRequestOf(project: ProjectListItemDto): SaveProjectRequest {
  return {
    name: project.name,
    allocatedAmount: project.allocatedAmount,
    status: project.status,
    progressPercent: project.progressPercent,
    startDate: project.startDate,
    completionDate: project.completionDate,
    materials: project.materials.map(({ materialId, value }) => ({ materialId, value })),
    companyId: project.companyId,
    delegationId: project.delegationId,
  };
}

/** On blur: "220000000" → "220,000,000.00" (only when the value is valid). */
function formatOnBlur(form: ReturnType<typeof useForm<ProjectSchemaType>>, name: "allocatedAmount" | "progressPercent") {
  const value = form.getValues(name);
  if (checkDecimal(value) === "ok") form.setValue(name, formatAmount(parseDecimal(value) ?? 0));
}

/**
 * Add/edit a project: fields, الخامات rows, and attachments in two categories (خامات / العروض).
 * Save (button, Enter or F2): create/update the project, then upload each category's new files
 * (one request per category). If an upload fails, the dialog stays open in edit mode so it can be
 * retried; the project is never created twice. Esc closes. Mount it only while open.
 */
export default function ProjectFormDialog({ project, onClose, onCreated }: ProjectFormDialogProps) {
  const formId = useId();
  const statusId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const dispatch = useAppDispatch();
  const listFallbackFocusRef = useListFallbackFocus();
  useWindowFileDropGuard();

  // The project being edited; set after a create (ref: read synchronously by onSubmit).
  const [projectId, setProjectId] = useState<string | null>(project?.id ?? null);
  const projectIdRef = useRef<string | null>(project?.id ?? null);
  const savedRequestRef = useRef<SaveProjectRequest | null>(project ? savedRequestOf(project) : null);

  const { currentData: details } = useGetProjectQuery(projectId ?? skipToken);
  const [removeAttachment] = useRemoveProjectAttachmentMutation();
  const [createProject] = useCreateProjectMutation();
  const [updateProject] = useUpdateProjectMutation();

  // Options + the project's own materials (so names show before the options have loaded).
  const optionsQuery = useMaterialOptionsQuery();
  const materialOptions = useMemo<MaterialOption[]>(() => {
    const list = [...(optionsQuery.currentData ?? [])];
    for (const material of project?.materials ?? []) {
      if (!list.some((option) => option.id === material.materialId)) {
        list.push({ id: material.materialId, name: material.materialName });
      }
    }
    return list;
  }, [optionsQuery.currentData, project]);

  const form = useForm<ProjectSchemaType>({
    resolver: zodResolver(getProjectSchema()),
    defaultValues: {
      name: project?.name ?? "",
      allocatedAmount: project ? formatAmount(project.allocatedAmount) : "",
      status: project?.status ?? "Study",
      progressPercent: project ? formatAmount(project.progressPercent) : "0",
      startDate: project?.startDate ?? "",
      completionDate: project?.completionDate ?? "",
      materials: (project?.materials ?? []).map((material) => ({
        materialId: material.materialId,
        value: formatAmount(material.value),
      })),
      newCompany: false,
      companyId: project?.companyId ?? "",
      companyName: "",
      companyCommercialRegister: project?.companyCommercialRegister ?? "",
      companyMobile: project?.companyMobile ?? "",
      delegationId: project?.delegationId ?? "",
    },
  });
  const { errors } = form.formState;
  const [newCompany, companyId] = useWatch({ control: form.control, name: ["newCompany", "companyId"] });

  // ---- The company (الشركة): saved through /api/companies before the project ----
  // The last saved fields of a company (skip its PUT when they didn't change); also its name for that PUT.
  const savedCompanyRef = useRef<{ id: string; input: CompanyInput } | null>(
    project?.companyId
      ? {
          id: project.companyId,
          input: {
            name: project.companyName ?? "",
            commercialRegister: project.companyCommercialRegister,
            mobile: project.companyMobile,
          },
        }
      : null
  );
  // A company created by this dialog (so its name shows before the options refetch).
  const [createdCompany, setCreatedCompany] = useState<{ id: string; name: string } | null>(null);
  const companies = useOptionList(
    useCompanyOptionsQuery(),
    createdCompany?.id ?? project?.companyId,
    createdCompany?.name ?? project?.companyName
  );
  const { currentData: companyDetails } = useGetCompanyQuery(companyId || skipToken);
  const companyAttachments = companyDetails?.id === companyId ? companyDetails.attachments : undefined;
  const [createCompany] = useCreateCompanyMutation();
  const [updateCompany] = useUpdateCompanyMutation();
  const [removeCompanyAttachment] = useRemoveCompanyAttachmentMutation();
  const companyPickRef = useRef<HTMLButtonElement>(null);

  // التفويض: this project's delegations (none before the project is saved).
  const delegations = useOptionList(
    useDelegationOptionsQuery(projectId ?? skipToken),
    project?.delegationId,
    project?.delegationNumber
  );

  /** Fills السجل التجاري / الموبايل with the picked company's (empty when cleared). */
  const pickCompany = async (id: string) => {
    form.setValue("companyCommercialRegister", "");
    form.setValue("companyMobile", "");
    form.clearErrors(["companyCommercialRegister", "companyMobile"]);
    if (!id) return;
    const result = await dispatch(companyApi.endpoints.getCompany.initiate(id, { subscribe: false }));
    // Another company may have been picked meanwhile.
    if (!result.data || form.getValues("companyId") !== id) return;
    const { name, commercialRegister, mobile } = result.data;
    form.setValue("companyCommercialRegister", commercialRegister ?? "");
    form.setValue("companyMobile", mobile ?? "");
    savedCompanyRef.current = { id, input: { name, commercialRegister, mobile } };
  };

  /** Switches between choosing an existing company and typing a new one. */
  const setNewCompany = (value: boolean) => {
    form.setValue("newCompany", value);
    form.setValue("companyId", "");
    form.setValue("companyName", "");
    void pickCompany("");
  };
  const startDate = useWatch({ control: form.control, name: "startDate" });
  const completionDate = useWatch({ control: form.control, name: "completionDate" });

  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const existingOf = (category: ProjectAttachmentCategory) =>
    details?.attachments.filter((attachment) => attachment.category === category);
  const materialsFiles = usePendingFiles({
    existingCount: existingOf("materials")?.length ?? project?.attachmentCounts.materials ?? 0,
    disabled: saving,
  });
  const offersFiles = usePendingFiles({
    existingCount: existingOf("offers")?.length ?? project?.attachmentCounts.offers ?? 0,
    disabled: saving,
  });
  const filesOf: Record<ProjectAttachmentCategory, PendingFiles> = { materials: materialsFiles, offers: offersFiles };
  const companyFiles = usePendingFiles({
    existingCount:
      companyAttachments?.length ?? (companyId && companyId === project?.companyId ? project.companyAttachmentCount : 0),
    disabled: saving,
  });
  const materialsPickRef = useRef<HTMLButtonElement>(null);
  const offersPickRef = useRef<HTMLButtonElement>(null);
  const pickRefOf: Record<ProjectAttachmentCategory, RefObject<HTMLButtonElement | null>> = {
    materials: materialsPickRef,
    offers: offersPickRef,
  };

  // ---- Save ----
  /** 400/409: under the fields and the الخامات rows; returns false if nothing could be shown. */
  const showFieldErrors = (failure: ApiFailure) => {
    const topLevelShown = applyServerFieldErrors(failure, FORM_FIELDS, (field, message, focus) =>
      form.setError(field, { type: "server", message }, { shouldFocus: focus })
    );
    let shown = topLevelShown;
    const entries = Object.entries(failure.fieldErrors);
    // The list-level error first: setting "materials" replaces the whole entry, row errors are added after.
    const listMessages = entries.filter(([key]) => /^materials$/i.test(key)).flatMap(([, messages]) => messages);
    if (listMessages.length > 0) {
      form.setError("materials", { type: "server", message: listMessages.join(" ") });
      shown = true;
    }
    // Row errors in screen order (row, then material before value); the first one gets focus
    // unless a field above the materials already has it.
    const rowErrors = entries
      .flatMap(([key, messages]) => {
        const row = /^materials\[(\d+)\]\.(materialId|value)$/i.exec(key);
        if (!row) return [];
        const field = row[2].toLowerCase() === "value" ? ("value" as const) : ("materialId" as const);
        return [{ index: Number(row[1]), field, message: messages.join(" ") }];
      })
      .sort((a, b) => a.index - b.index || (a.field === b.field ? 0 : a.field === "materialId" ? -1 : 1));
    rowErrors.forEach(({ index, field, message }, order) => {
      form.setError(
        `materials.${index}.${field}`,
        { type: "server", message },
        { shouldFocus: !topLevelShown && order === 0 }
      );
      shown = true;
    });
    return shown;
  };

  const showSaveError = (failure: ApiFailure | undefined) => {
    if (failure && (failure.status === 400 || failure.status === 409) && showFieldErrors(failure)) return;
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  /** A failed company save: under its fields (name: the new company's name, or the الشركة dropdown). */
  const showCompanyError = (failure: ApiFailure | undefined, isNew: boolean) => {
    if (failure && (failure.status === 400 || failure.status === 409)) {
      const shown = applyServerFieldErrors(failure, Object.keys(COMPANY_FIELDS) as (keyof typeof COMPANY_FIELDS)[], (key, message, focus) =>
        form.setError(
          key === "name" && !isNew ? "companyId" : COMPANY_FIELDS[key],
          { type: "server", message },
          { shouldFocus: focus }
        )
      );
      if (shown) return;
    }
    toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
  };

  /**
   * Creates the new company, or saves the chosen one's changed fields. Returns its id (null = none), or undefined
   * when the save failed (the errors are shown).
   */
  const saveCompany = async (values: ProjectSchemaType): Promise<string | null | undefined> => {
    if (values.newCompany) {
      const result = await createCompany(companyInputOf(values, values.companyName));
      if ("error" in result) {
        showCompanyError(isApiFailure(result.error) ? result.error : undefined, true);
        return undefined;
      }
      const { id, name, commercialRegister, mobile } = result.data;
      savedCompanyRef.current = { id, input: { name, commercialRegister, mobile } };
      // From now on it is the chosen company (a retry updates it instead of creating it again).
      setCreatedCompany({ id, name });
      form.setValue("newCompany", false);
      form.setValue("companyId", id);
      form.setValue("companyName", "");
      return id;
    }
    const id = values.companyId;
    if (!id) return null;
    const saved = savedCompanyRef.current?.id === id ? savedCompanyRef.current.input : null;
    const input = companyInputOf(values, saved?.name ?? companies.nameOf(id) ?? "");
    if (saved && sameCompany(input, saved)) return id;
    const result = await updateCompany({ id, body: input });
    if ("error" in result) {
      showCompanyError(isApiFailure(result.error) ? result.error : undefined, false);
      return undefined;
    }
    savedCompanyRef.current = { id, input };
    return id;
  };

  /** Uploads the company's new files; returns the reason when it failed. */
  const uploadCompanyFiles = async (id: string): Promise<string | null> => {
    if (companyFiles.files.length === 0) return null;
    companyFiles.setProgress(0);
    const sent = companyFiles.files;
    try {
      await uploadAttachments(companyAttachmentsUrl(id), sent, { onProgress: companyFiles.setProgress });
      companyFiles.clear();
      return null;
    } catch (error) {
      const failure = isApiFailure(error) ? error : undefined;
      const hasFileErrors = companyFiles.showServerErrors(failure, sent);
      return failure?.status === 403
        ? `مرفقات الشركة (${NO_PERMISSION_MESSAGE})`
        : hasFileErrors
          ? "مرفقات الشركة"
          : `مرفقات الشركة (${getFailureMessage(failure)})`;
    } finally {
      companyFiles.setProgress(undefined);
      dispatch(companyApi.util.invalidateTags(companyAttachmentTags(id)));
    }
  };

  /** Uploads each category's new files; returns the Arabic reasons of the categories that failed. */
  const uploadPending = async (id: string) => {
    const failures = await uploadCategoryFiles({
      url: projectAttachmentsUrl(id),
      categories: PROJECT_ATTACHMENT_CATEGORIES,
      filesOf,
      labels: PROJECT_ATTACHMENT_LABELS,
    });
    dispatch(projectApi.util.invalidateTags(projectAttachmentTags(id)));
    return failures;
  };

  const onSubmit = async (values: ProjectSchemaType) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setUploadError(null);
    try {
      const companyIdToSave = await saveCompany(values);
      if (companyIdToSave === undefined) return;
      const request = toRequest(values, companyIdToSave);
      let id = projectIdRef.current;

      if (!id || JSON.stringify(request) !== JSON.stringify(savedRequestRef.current)) {
        const result = id ? await updateProject({ id, body: request }) : await createProject(request);
        if ("error" in result) {
          showSaveError(isApiFailure(result.error) ? result.error : undefined);
          return;
        }
        savedRequestRef.current = request;
        if (!id) {
          id = result.data.id;
          projectIdRef.current = id;
          setProjectId(id);
          onCreated?.();
        }
      }

      const failures = await uploadPending(id);
      const companyFailure = companyIdToSave ? await uploadCompanyFiles(companyIdToSave) : null;
      if (companyFailure) failures.push(companyFailure);
      if (failures.length > 0) {
        setUploadError(
          `تم حفظ بيانات المشروع، لكن تعذر رفع مرفقات: ${failures.join("، ")}. يمكنك إعادة المحاولة بالضغط على «حفظ».`
        );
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

  const amountField = form.register("allocatedAmount");
  const percentField = form.register("progressPercent");
  const isEdit = projectId !== null;

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "تعديل مشروع" : "إضافة مشروع"}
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
        className="space-y-5"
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

        <Input
          label="المشروع"
          required
          autoComplete="off"
          data-autofocus
          readOnly={saving}
          error={errors.name?.message}
          {...form.register("name")}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="المخصص"
            required
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            readOnly={saving}
            error={errors.allocatedAmount?.message}
            {...amountField}
            onBlur={(event) => {
              void amountField.onBlur(event);
              formatOnBlur(form, "allocatedAmount");
            }}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor={statusId} className="text-sm font-semibold text-foreground">
              موقف المشروع
              <span className="ms-1 text-danger" aria-hidden="true">
                *
              </span>
            </label>
            <select
              id={statusId}
              disabled={saving}
              aria-invalid={errors.status ? true : undefined}
              className={cn(
                "h-11 w-full rounded-lg border bg-surface px-3 text-sm text-foreground shadow-sm",
                "focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60",
                errors.status ? "border-danger" : "border-border"
              )}
              {...form.register("status")}
            >
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            {errors.status && <p className="text-xs text-danger">{errors.status.message}</p>}
          </div>

          <Input
            label="نسبة التنفيذ %"
            required
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            readOnly={saving}
            error={errors.progressPercent?.message}
            {...percentField}
            onBlur={(event) => {
              void percentField.onBlur(event);
              formatOnBlur(form, "progressPercent");
            }}
          />

          <div className="flex items-end gap-2">
            <Input
              label="تاريخ البداية"
              type="date"
              dir="ltr"
              readOnly={saving}
              error={errors.startDate?.message}
              containerClassName="min-w-0 flex-1"
              {...form.register("startDate")}
            />
            {startDate && (
              <Button
                variant="ghost"
                onClick={() => form.setValue("startDate", "", { shouldDirty: true })}
                disabled={saving}
                aria-label="مسح تاريخ البداية"
                title="مسح التاريخ"
                className={cn("h-11 px-3", errors.startDate && "mb-6")}
              >
                <X size={16} aria-hidden="true" />
              </Button>
            )}
          </div>

          <div className="flex items-end gap-2">
            <Input
              label="تاريخ النهو"
              type="date"
              dir="ltr"
              readOnly={saving}
              error={errors.completionDate?.message}
              containerClassName="min-w-0 flex-1"
              {...form.register("completionDate")}
            />
            {completionDate && (
              <Button
                variant="ghost"
                onClick={() => form.setValue("completionDate", "", { shouldDirty: true })}
                disabled={saving}
                aria-label="مسح تاريخ النهو"
                title="مسح التاريخ"
                className={cn("h-11 px-3", errors.completionDate && "mb-6")}
              >
                <X size={16} aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <ComboboxField
            control={form.control}
            name="delegationId"
            label="التفويض"
            list={delegations}
            disabled={saving || !projectId}
            error={errors.delegationId?.message}
          />
          {!projectId && (
            <p className="text-xs text-muted-foreground">يمكن اختيار التفويض بعد حفظ المشروع وإضافة تفاويضه.</p>
          )}
        </div>

        <fieldset className="space-y-4 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold text-foreground">الشركة</legend>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              {newCompany ? (
                <Input
                  label="اسم الشركة الجديدة"
                  required
                  autoComplete="off"
                  readOnly={saving}
                  error={errors.companyName?.message}
                  {...form.register("companyName")}
                />
              ) : (
                <ComboboxField
                  control={form.control}
                  name="companyId"
                  label="الشركة"
                  list={companies}
                  disabled={saving}
                  error={errors.companyId?.message}
                  onValueChange={(value) => void pickCompany(value)}
                />
              )}
            </div>
            <Button
              variant="secondary"
              onClick={() => setNewCompany(!newCompany)}
              disabled={saving}
              className={cn("h-11 shrink-0", (newCompany ? errors.companyName : errors.companyId) && "mb-6")}
            >
              {newCompany ? "اختيار شركة موجودة" : "شركة جديدة"}
            </Button>
          </div>

          {(newCompany || companyId) && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="السجل التجاري"
                  dir="ltr"
                  autoComplete="off"
                  readOnly={saving}
                  error={errors.companyCommercialRegister?.message}
                  {...form.register("companyCommercialRegister")}
                />
                <Input
                  label="الموبايل"
                  type="tel"
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="off"
                  readOnly={saving}
                  error={errors.companyMobile?.message}
                  {...form.register("companyMobile")}
                />
              </div>
              {!newCompany && (
                <p className="text-xs text-muted-foreground">
                  تعديل بيانات الشركة هنا يغيّرها في كل المشاريع والعقود المرتبطة بها.
                </p>
              )}
              <div className="flex flex-col gap-2">
                <AttachmentUploadField
                  label="مرفقات الشركة"
                  files={companyFiles}
                  disabled={saving}
                  pickButtonRef={companyPickRef}
                />
                {companyId && companyAttachments && (
                  <SavedAttachments
                    attachments={companyAttachments}
                    baseUrl={companyAttachmentsUrl(companyId)}
                    onRemove={(attachment) => removeCompanyAttachment({ companyId, attachmentId: attachment.id })}
                    disabled={saving}
                    fallbackFocusRef={companyPickRef}
                    heading={<p className="text-xs font-semibold text-muted-foreground">مرفقات الشركة المحفوظة</p>}
                  />
                )}
              </div>
            </>
          )}
        </fieldset>

        <ProjectMaterialsField
          form={form}
          options={materialOptions}
          loading={optionsQuery.isLoading}
          loadError={optionsQuery.isError ? "تعذر تحميل قائمة الخامات" : undefined}
          disabled={saving}
        />

        {PROJECT_ATTACHMENT_CATEGORIES.map((category) => (
          <CategoryAttachmentsField
            key={category}
            label={PROJECT_ATTACHMENT_LABELS[category]}
            files={filesOf[category]}
            pickButtonRef={pickRefOf[category]}
            existing={existingOf(category)}
            baseUrl={projectId ? projectAttachmentsUrl(projectId) : null}
            onRemove={(attachment) => removeAttachment({ projectId: projectId ?? "", attachmentId: attachment.id })}
            disabled={saving}
          />
        ))}
      </form>
    </Modal>
  );
}
