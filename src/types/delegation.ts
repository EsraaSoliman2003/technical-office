import type { AuditFields, ColumnFilterParams, ListParams, PagedResult } from "./paged";

/**
 * موقف التفويض (exact names; the Arabic labels come from `/api/delegations/meta`). Placeholder values until the
 * client gives the real list.
 */
export type DelegationStatus = "New" | "InProgress" | "Completed" | "Cancelled";

/** تفاويض: one delegation of a supply order (أمر توريد). Related names still show after the record is deleted. */
export type DelegationItem = AuditFields & {
  id: string;
  projectId: string;
  projectName: string;
  delegationDate: string | null;
  /** نوع الخامة: a material from the materials table (null = none); the name still shows after it is deleted. */
  materialId: string | null;
  materialName: string | null;
  /** رقم أمر التوريد. */
  contractId: string;
  contractNumber: string;
  contractName: string | null;
  /** رقم التفويض. */
  delegationNumber: string;
  /** كمية التفويض (up to 3 decimals). */
  quantity: number;
  issuedQuantity: number;
  remainingQuantity: number;
  /** اسم المصنع. */
  factoryId: string;
  factoryName: string;
  /** شركة النقل. */
  transportCompanyId: string;
  transportCompanyName: string;
  /** موقف التفويض. */
  status: DelegationStatus;
  /** الوحدة الفرعية: the name of an agency (الجهات); older rows may hold free text. */
  subUnit: string | null;
};

export type DelegationSortBy =
  | "createdAt"
  | "updatedAt"
  | "projectName"
  | "contractNumber"
  | "delegationNumber"
  | "quantity"
  | "status"
  | "materialName";

/**
 * The column / toolbar filters (backend task 017): `projectId` / `contractId` / `factoryId` / `transportCompanyId` /
 * `materialId` / `status` (several), `quantityMin/Max`, `delegationNumber` / `subUnit` (contains).
 */
export type DelegationListParams = ListParams<DelegationSortBy> & ColumnFilterParams;

/** `/export`: same filters and sort, no paging. */
export type DelegationExportParams = Omit<ListParams<DelegationSortBy>, "page" | "pageSize"> & ColumnFilterParams;

/** `totalQuantity`: the sum over all the filtered rows (not just the page). */
export type DelegationPage = PagedResult<DelegationItem> & { totalQuantity: number };

/** The statuses with their Arabic labels, in order. */
export type DelegationMeta = {
  statuses: { value: DelegationStatus; label: string }[];
};

export type SaveDelegationRequest = {
  projectId: string;
  delegationDate: string | null;
  materialId: string | null;
  contractId: string;
  delegationNumber: string;
  quantity: number;
  factoryId: string;
  transportCompanyId: string;
  status: DelegationStatus;
  subUnit: string | null;
};
