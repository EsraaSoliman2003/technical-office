import type { AuditFields, ColumnFilterParams, ListParams } from "./paged";

/** شركات النقل: a name and the material type it transports (نوع الخامة, optional). */
export type TransportCompanyDto = AuditFields & {
  id: string;
  name: string;
  /** نوع الخامة; the name still shows after the material is deleted. */
  materialId: string | null;
  materialName: string | null;
};

export type TransportCompanySortBy = "name" | "materialName" | "createdAt" | "updatedAt";

/** Column filters (backend task 019): `name` (contains), `materialId` (several), `hasMaterial`. */
export type TransportCompanyListParams = ListParams<TransportCompanySortBy> & ColumnFilterParams;

export type SaveTransportCompanyRequest = {
  name: string;
  materialId: string | null;
};
