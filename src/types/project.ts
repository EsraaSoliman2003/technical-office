import type { AttachmentDto } from "./attachment";
import type { AuditFields, ColumnFilterParams, ListParams } from "./paged";

/** دراسة / جاري التنفيذ / منتهي */
export type ProjectStatus = "Study" | "InProgress" | "Completed";

/** The API also has "materials" (خامات): no longer shown or uploaded; files saved before stay on the server. */
export type ProjectAttachmentCategory = "offers";

export type ProjectMaterialDto = { materialId: string; materialName: string; value: number };

export type ProjectListItemDto = AuditFields & {
  id: string;
  name: string;
  allocatedAmount: number;
  status: ProjectStatus;
  progressPercent: number;
  /** تاريخ البداية, "yyyy-MM-dd" (date only) */
  startDate: string | null;
  /** "yyyy-MM-dd" (date only) */
  completionDate: string | null;
  materials: ProjectMaterialDto[];
  attachmentCounts: Record<ProjectAttachmentCategory, number>;
  /** الشركة (optional; names still show after it is deleted). */
  companyId: string | null;
  companyName: string | null;
  companyCommercialRegister: string | null;
  companyMobile: string | null;
  /** The company's attachments (0 without a company). */
  companyAttachmentCount: number;
  /** التفويض: one of this project's delegations (optional). */
  delegationId: string | null;
  delegationNumber: string | null;
};

export type ProjectAttachmentDto = AttachmentDto & { category: ProjectAttachmentCategory | "materials" };

export type ProjectDto = ProjectListItemDto & { attachments: ProjectAttachmentDto[] };

export type ProjectSortBy =
  | "name"
  | "companyName"
  | "allocatedAmount"
  | "progressPercent"
  | "startDate"
  | "completionDate"
  | "createdAt"
  | "updatedAt";

/**
 * Plus the header filters: `name` (contains), `status` (several), `allocatedAmountMin/Max`, `progressPercentMin/Max`,
 * `startDateFrom/To`, `completionDateFrom/To`.
 */
export type ProjectListParams = ListParams<ProjectSortBy> & ColumnFilterParams;

export type SaveProjectRequest = {
  name: string;
  allocatedAmount: number;
  status: ProjectStatus;
  progressPercent: number;
  /** Not after `completionDate` when both are given. */
  startDate: string | null;
  completionDate: string | null;
  /** PUT replaces the list. */
  materials: { materialId: string; value: number }[];
  companyId: string | null;
  delegationId: string | null;
};

export type MaterialOption = { id: string; name: string };
