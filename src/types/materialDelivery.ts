import type { CementType } from "./companyMaterial";
import type { AttachmentDto } from "./attachment";
import type { AuditFields, ColumnFilterParams, ListParams, PagedResult } from "./paged";

/** One delivery (one bill of lading / truck) of a material to a project. Dates are "yyyy-MM-dd". */
export type MaterialDeliveryItem = AuditFields & {
  id: string;
  authorizationNumber: string | null;
  delegationId: string | null;
  ironDiameter: number | null;
  ironPackageQuantity: number | null;
  cementType: CementType | null;
  cementStationId: string | null;
  cementStationName: string | null;
  isSiteAged: boolean;
  billOfLadingNumber: string | null;
  billDate: string | null;
  projectTypeId: string | null;
  projectTypeName: string | null;
  projectId: string;
  projectName: string;
  materialId: string;
  materialName: string;
  quantity: number;
  loadingPermitNumber: string | null;
  salesOrderNumber: string | null;
  vehicleNumber: string | null;
  driverName: string | null;
  factoryId: string | null;
  factoryName: string | null;
  mixerId: string | null;
  mixerName: string | null;
  transportCompanyId: string | null;
  transportCompanyName: string | null;
  receivedDate: string | null;
  exitDate: string | null;
  notes: string | null;
  attachmentCount: number;
};

export type MaterialDeliveryDto = MaterialDeliveryItem & { attachments: AttachmentDto[] };

export type MaterialDeliverySortBy =
  | "authorizationNumber"
  | "billOfLadingNumber"
  | "billDate"
  | "projectName"
  | "materialName"
  | "quantity"
  | "createdAt"
  | "updatedAt";

/** The list filters: رقم التفويض and رقم البوليصة are exact matches. */
export type MaterialDeliveryFilters = {
  authorizationNumber?: string;
  projectId?: string;
  materialId?: string;
  billOfLadingNumber?: string;
};

/**
 * Plus the header filters: `authorizationNumber`, `billOfLadingNumber` (exact), `projectId` / `materialId` /
 * `factoryId` (several), `billDateFrom/To`, `vehicleNumber` (contains), `quantityMin/Max`, `hasAttachments`.
 */
export type MaterialDeliveryListParams = ListParams<MaterialDeliverySortBy> & ColumnFilterParams;

/** `/export`: same filters and sort, no paging. */
export type MaterialDeliveryExportParams = Omit<ListParams<MaterialDeliverySortBy>, "page" | "pageSize"> &
  ColumnFilterParams;

/** The page plus the total quantity of all rows matching the filters. */
export type MaterialDeliveryPage = PagedResult<MaterialDeliveryItem> & { totalQuantity: number };

/** `/totals`: the project's approved quantity of the material (null = not set) and what was dispensed. */
export type MaterialDeliveryTotals = { approved: number | null; dispensed: number };

export type MaterialDeliveryTotalsParams = { projectId: string; materialId: string; excludeId?: string };

/** `/status` (موقف الخامات): one material over the filtered projects. */
export type MaterialStatusItem = {
  materialId: string;
  materialName: string;
  /** null = no project lists the material. */
  approved: number | null;
  dispensed: number;
  deliveryCount: number;
  projectCount: number;
  /** Projects that received more than their own approved quantity. */
  overrunProjects: number;
};

export type MaterialStatusParams = { projectId?: string[]; materialId?: string[] };

export type SaveMaterialDeliveryRequest = Omit<
  MaterialDeliveryItem,
  | keyof AuditFields
  | "id"
  | "authorizationNumber"
  | "projectTypeId"
  | "projectTypeName"
  | "loadingPermitNumber"
  | "salesOrderNumber"
  | "vehicleNumber"
  | "driverName"
  | "receivedDate"
  | "exitDate"
  | "cementStationName"
  | "isSiteAged"
  | "projectName"
  | "materialName"
  | "factoryName"
  | "mixerName"
  | "transportCompanyName"
  | "attachmentCount"
> & { preserveLegacyFields: true };
