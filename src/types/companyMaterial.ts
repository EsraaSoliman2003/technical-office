import type { AttachmentDto } from "./attachment";
import type { AuditFields, ColumnFilterParams, ListParams, PagedResult } from "./paged";

export type CementType = "Bulk" | "Packaged";
export type CementSource = "Delegation" | "SupplyOrder";
export type CompanyMaterialKind = "Iron" | "Cement";

export type CompanyMaterialMeta = {
  materialKinds: { materialId: string; kind: CompanyMaterialKind }[];
  ironDiameters: number[];
  cementTypes: { value: CementType; label: string }[];
  cementSources: { value: CementSource; label: string }[];
};

type CompanyMaterialDetails = {
  shippingCompanyId: string | null;
  ironDiameter: number | null;
  ironPackageQuantity: number | null;
  cementType: CementType | null;
  cementStationId: string | null;
  cementSource: CementSource | null;
};

export type CompanyMaterialItem = AuditFields & CompanyMaterialDetails & {
  id: string;
  loadingPermitNumber: string | null;
  delegationId: string | null;
  projectId: string;
  projectName: string;
  materialId: string;
  materialName: string;
  companyId: string;
  companyName: string;
  quantity: number;
  receivingEngineer: string | null;
  notes: string | null;
  attachmentCount: number;
  delegationNumber: string | null;
  shippingCompanyName: string | null;
  cementStationName: string | null;
  isSiteAged: boolean;
};

export type CompanyMaterialDto = CompanyMaterialItem & { attachments: AttachmentDto[] };

export type CompanyMaterialSortBy =
  "loadingPermitNumber" | "projectName" | "materialName" | "companyName" | "quantity" | "createdAt" | "updatedAt";

/** The pre-filled choices of a new row (one project / material / company each). */
export type CompanyMaterialFilters = {
  projectId?: string;
  materialId?: string;
  companyId?: string;
};

/**
 * Plus the header filters: `projectId` / `materialId` / `companyId` (several), `loadingPermitNumber`,
 * `receivingEngineer` (contains), `quantityMin/Max`, `hasAttachments`.
 */
export type CompanyMaterialListParams = ListParams<CompanyMaterialSortBy> & ColumnFilterParams;

/** `/export`: same filters and sort, no paging. */
export type CompanyMaterialExportParams = Omit<ListParams<CompanyMaterialSortBy>, "page" | "pageSize"> &
  ColumnFilterParams;

/** The page plus the total quantity of all rows matching the filters. */
export type CompanyMaterialPage = PagedResult<CompanyMaterialItem> & { totalQuantity: number };

export type SaveCompanyMaterialRequest = CompanyMaterialDetails & {
  loadingPermitNumber: string | null;
  delegationId: string | null;
  projectId: string;
  materialId: string;
  companyId: string;
  quantity: number;
  receivingEngineer: string | null;
  notes: string | null;
};
