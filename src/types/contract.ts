import type { AttachmentDto } from "./attachment";
import type { AuditFields, ColumnFilterParams, ListParams, PagedResult } from "./paged";

export type ContractAttachmentCategory = "consultantReview" | "approvedQuantities" | "contractNotice";

/** A stage or status from `/api/contracts/meta` (labels and order come from the server). */
export type ContractMetaItem = { value: string; label: string };
/** A stage that can be chosen now and the statuses (موقف العقد) it offers, in order. */
export type ContractStageStatuses = { stage: string; statuses: string[] };
export type ContractMeta = {
  /** Every stage and status, also the ones only older contracts have (`stageStatuses`: the ones to choose from). */
  stages: ContractMetaItem[];
  statuses: ContractMetaItem[];
  /** موقف السلفة values in journey order (None … Paid). */
  advanceStatuses: ContractMetaItem[];
  /** نوع المستند: عقد / أمر توريد. */
  documentTypes: ContractMetaItem[];
  stageStatuses: ContractStageStatuses[];
};

/** The journey dates ("yyyy-MM-dd" or null), in order. */
export const CONTRACT_DATE_FIELDS = [
  "boqSubmissionDate",
  "authoritySubmissionDate",
  "authorityReturnForCompletionDate",
] as const;
export type ContractDateField = (typeof CONTRACT_DATE_FIELDS)[number];

/** The money values (null = empty). */
export const CONTRACT_VALUE_FIELDS = [
  "battalionValue",
  "managementValue",
  "authorityValue",
  "executedValue",
  "finalInventoryValue",
] as const;
export type ContractValueField = (typeof CONTRACT_VALUE_FIELDS)[number];

export type ContractItem = AuditFields &
  Record<ContractDateField, string | null> &
  Record<ContractValueField, number | null> &
  {
    id: string;
    contractNumber: string;
    /** نوع المستند (null on contracts saved before it was added). */
    documentType: string | null;
    name: string;
    projectId: string;
    projectName: string;
    companyId: string;
    companyName: string;
    /** موقف العقد: one of the stage's statuses (older contracts: the old mirrored stage). */
    status: string;
    stage: string | null;
    notes: string | null;
    /** قيمة العقد: no longer shown; an edit sends the saved value back unchanged. */
    enteredValue: number | null;
    /** = authorityValue ?? managementValue ?? battalionValue (server). */
    contractValue: number | null;
    /** executedValue / finalInventoryValue as % of contractValue (server; null without both). */
    executedPercent: number | null;
    finalInventoryPercent: number | null;
    attachmentCounts: Record<ContractAttachmentCategory, number>;
    /** قيمة السلفة (null = none). */
    advanceValue: number | null;
    /** موقف السلفة: selected by the user. */
    advanceStatus: string;
    /** المستخلصات: how many, and the sum of their amounts (server). */
    statementCount: number;
    statementsTotal: number;
    /** إجمالي المنصرف: only the paid (تم الصرف) statements. */
    spentTotal: number;
  };

export type ContractAttachmentDto = AttachmentDto & { category: ContractAttachmentCategory };

/** One line of خامات العقد: a material, its contract price (سعر الوحدة) and الكمية التقديرية (null = none). */
export type ContractMaterial = {
  materialId: string;
  materialName: string;
  unitPrice: number;
  estimatedQuantity: number | null;
};

/** `GET /api/contracts/{id}` (and the save results): the item plus attachments and خامات العقد (not in the list). */
export type ContractDto = ContractItem & { attachments: ContractAttachmentDto[]; materials: ContractMaterial[] };

export type ContractSortBy =
  | "contractNumber"
  | "name"
  | "projectName"
  | "companyName"
  | "contractValue"
  | "status"
  | "boqSubmissionDate"
  | "advanceStatus"
  | "advanceValue"
  | "createdAt"
  | "updatedAt";

/** Single-value contract filters (the counter rows; رقم العقد exact) and the pre-filled choices of a new contract. */
export type ContractFilters = {
  contractNumber?: string;
  projectId?: string;
  companyId?: string;
  status?: string;
  stage?: string;
  /** موقف السلفة. */
  advanceStatus?: string;
};

/**
 * The single-value filters above, plus the header filters (backend task 015): `name` (contains), `projectId` /
 * `companyId` / `documentType` / `status` / `stage` / `advanceStatus` (several), `contractValueMin/Max`, `advanceValueMin/Max`,
 * `boqSubmissionDateFrom/To`.
 */
export type ContractListParams = ListParams<ContractSortBy> & ColumnFilterParams;

/** `/export`: same filters and sort, no paging. */
export type ContractExportParams = Omit<ListParams<ContractSortBy>, "page" | "pageSize"> & ColumnFilterParams;

/** The page plus the total value and the count per status ("all" = every status) for the other filters. */
/** One counter: how many, and their money value (قيمة آخر موقف للعقد / قيمة السلفة / قيمة المستخلص; none = 0). */
export type CounterEntry = { status: string; count: number; value: number };

/** The counter buttons (from the server): every status in journey order, for all filters except status. */
export type ContractStatusCounts = {
  all: number;
  /** Sum of every status's value. */
  allValue: number;
  statuses: CounterEntry[];
  /** The same contracts per مرحلة العقد, then per موقف inside it (older values only when used; null = no stage). */
  stages: { stage: string | null; count: number; value: number; statuses: CounterEntry[] }[];
};

/** The السلفة counter row (from the server): count and قيمة السلفة per advance status. */
export type ContractAdvanceCounts = {
  statuses: CounterEntry[];
};

export type ContractPage = PagedResult<ContractItem> & {
  totalValue: number;
  statusCounts: ContractStatusCounts;
  /** إجمالي السلف. */
  totalAdvanceValue: number;
  advanceCounts: ContractAdvanceCounts;
  /** The موقف المستخلص counter row: count and قيمة المستخلص per statement status. */
  statementCounts: { statuses: CounterEntry[] };
};

export type SaveContractRequest = Omit<
  ContractItem,
  | keyof AuditFields
  | "id"
  | "projectName"
  | "companyName"
  | "contractValue"
  | "executedPercent"
  | "finalInventoryPercent"
  | "attachmentCounts"
  | "statementCount"
  | "statementsTotal"
  | "spentTotal"
> & {
  /** خامات العقد: replaces the whole list. */
  materials: { materialId: string; unitPrice: number; estimatedQuantity: number | null }[];
};
