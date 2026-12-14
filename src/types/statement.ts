import type { AttachmentDto } from "./attachment";
import type { ContractMetaItem } from "./contract";
import type { AuditFields, ListParams, PagedResult } from "./paged";

/** Statuses and دفعة values with their Arabic labels, in order (`/api/statements/meta`). */
export type StatementMeta = { statuses: ContractMetaItem[]; installments: ContractMetaItem[] };

/** مسار المستخلص: the dates ("yyyy-MM-dd" or null), in journey order. */
export const STATEMENT_DATE_FIELDS = [
  "managementDate",
  "authorityDate",
  "centralDate",
  "completionReturnDate",
  "paymentDate",
] as const;
export type StatementDateField = (typeof STATEMENT_DATE_FIELDS)[number];

/** A material line sent on save: a material from the contract's خامات العقد and its quantity (no price). */
export type StatementMaterialInput = { materialId: string; quantity: number };
/** A saved line: its price was the contract's when the line was added, and is kept on later edits. */
export type StatementMaterialLine = StatementMaterialInput & { materialName: string; unitPrice: number; value: number };
/** خامات سابقة: an amount from before task 025 (flat الحديد / الأسمنت, old «خامات أخرى»); read-only, still counted. */
export type StatementLegacyMaterial = { name: string; value: number };

/** Short optional texts (المختص, موقف التامينات, جواب مركزية, التكويد). المختص replaced الرتبة + الضابط (task 024). */
export const STATEMENT_TEXT_FIELDS = [
  "specialist",
  "insuranceStatus",
  "centralLetter",
  "coding",
] as const;
export type StatementTextField = (typeof STATEMENT_TEXT_FIELDS)[number];

export type StatementItem = AuditFields &
  Record<StatementDateField, string | null> &
  Record<StatementTextField, string | null> & {
    id: string;
    contractId: string;
    contractNumber: string;
    contractName: string;
    projectName: string;
    companyName: string;
    companyCommercialRegister: string | null;
    contractValue: number | null;
    /** قيمة المستخلص. */
    amount: number;
    /** نسبة التنفيذ % (0–100). */
    executionPercent: number | null;
    /** النسبة المؤوية للصرف: calculated by the server (never sent). */
    paymentPercent: number | null;
    /** دفعة (a meta `installments` value). */
    installment: string | null;
    netPayment: number | null;
    /** الخامات: lines by material name. */
    materials: StatementMaterialLine[];
    legacyMaterials: StatementLegacyMaterial[];
    /** Sum of the line and legacy values. */
    materialsTotal: number | null;
    notes: string | null;
    /** موقف المستخلص: calculated by the server from the dates (never sent). */
    status: string;
    attachmentCount: number;
  };

export type StatementDto = StatementItem & { attachments: AttachmentDto[] };

export type StatementSortBy = "status" | "completionReturnDate" | "createdAt" | "updatedAt";

export type StatementFilters = {
  contractId?: string;
  status?: string;
  installment?: string;
  completionReturnDateFrom?: string;
  completionReturnDateTo?: string;
};

export type StatementListParams = ListParams<StatementSortBy> & StatementFilters;

/** `/export`: same filters and sort, no paging. */
export type StatementExportParams = Omit<StatementListParams, "page" | "pageSize">;

export type StatementPage = PagedResult<StatementItem> & {
  totalAmount: number;
  totalNetPayment: number;
  /** The counter buttons: every status in journey order, for all filters except status. */
  statusCounts: { all: number; statuses: { status: string; count: number }[] };
};

/** Calculated or read-only fields are not sent. */
export type SaveStatementRequest = Omit<
  StatementItem,
  | keyof AuditFields
  | "id"
  | "contractNumber"
  | "contractName"
  | "projectName"
  | "companyName"
  | "companyCommercialRegister"
  | "contractValue"
  | "paymentPercent"
  | "netPayment"
  | "materials"
  | "legacyMaterials"
  | "materialsTotal"
  | "status"
  | "attachmentCount"
> & { materials: StatementMaterialInput[] };
