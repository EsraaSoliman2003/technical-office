export type PagedResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

export type SortDir = "asc" | "desc";

/** Query string of a paged list endpoint (`?search=&page=&pageSize=&sortBy=&sortDir=`). */
export type ListParams<TSortBy extends string> = {
  search?: string;
  page: number;
  pageSize: number;
  sortBy: TSortBy;
  sortDir: SortDir;
};

/** Audit fields every list item from the API has (ISO UTC dates). */
export type AuditFields = {
  createdAt: string;
  createdByName: string | null;
  updatedAt: string | null;
  updatedByName: string | null;
};

/**
 * Column-header filters sent with a list / export request (backend task 015): one value, or several sent as
 * repeated keys (`?status=A&status=B`, matched with OR). Built by `columnFilters` on the page.
 */
export type ColumnFilterParams = { [key: string]: string | number | readonly string[] | undefined };
