import type { ContractMetaItem } from "./contract";
import type { AuditFields, ListParams, PagedResult } from "./paged";

/** `/api/advance-sheets/meta`: الاسعار values. */
export type AdvanceSheetMeta = { prices: ContractMetaItem[] };

/** The editable values (the save body). */
export type SaveAdvanceSheetRequest = {
  contractId: string;
  /** قيمة السلفة: saved on the contract (null = none). */
  requestedAmount: number | null;
  /** موقف السلفة (contracts meta `advanceStatuses`): saved on the contract. */
  advanceStatus: string;
  /** تاريخ استلام الموقع ("yyyy-MM-dd"). */
  siteReceiptDate: string | null;
  /** الاسعار (a meta `prices` value). */
  prices: string | null;
  /** مدة التنفيذ (text). */
  executionDuration: string | null;
};

/** A sheet from the API (list item and detail have the same shape). */
export type AdvanceSheetItem = AuditFields &
  SaveAdvanceSheetRequest & {
    id: string;
    contractNumber: string;
    contractName: string;
    projectName: string;
    companyName: string;
    companyCommercialRegister: string | null;
    contractValue: number | null;
  };

export type AdvanceSheetSortBy = "contractNumber" | "requestedAmount" | "advanceStatus" | "createdAt" | "updatedAt";

export type AdvanceSheetFilters = { advanceStatus?: string };

export type AdvanceSheetListParams = ListParams<AdvanceSheetSortBy> & AdvanceSheetFilters;

/** `/export`: same filters and sort, no paging. */
export type AdvanceSheetExportParams = Omit<AdvanceSheetListParams, "page" | "pageSize">;

export type AdvanceSheetPage = PagedResult<AdvanceSheetItem> & {
  /** إجمالي السلف. */
  totalRequested: number;
  /** The موقف السلفة counter buttons, for all filters except advanceStatus. */
  statusCounts: { all: number; statuses: { status: string; count: number }[] };
};
