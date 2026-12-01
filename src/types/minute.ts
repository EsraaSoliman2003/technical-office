import type { AttachmentDto } from "./attachment";
import type { AuditFields, ListParams, PagedResult } from "./paged";

/** المحاضر: a dated record about a project. */
export type MinuteItem = AuditFields & {
  id: string;
  /** "yyyy-MM-dd". */
  date: string;
  projectId: string;
  /** Still shown after the project is deleted. */
  projectName: string;
  /** بخصوص: long, often several lines mixing Arabic, Latin words and numbers. */
  subject: string;
  notes: string | null;
  attachmentCount: number;
};

export type MinuteDto = MinuteItem & { attachments: AttachmentDto[] };

export type MinuteSortBy = "date" | "projectName" | "createdAt" | "updatedAt";

/** The list filters (`?projectId=&dateFrom=&dateTo=`, the dates inclusive). */
export type MinuteFilters = {
  projectId?: string;
  dateFrom?: string;
  dateTo?: string;
};

export type MinuteListParams = ListParams<MinuteSortBy> & MinuteFilters;

/** `/export`: same filters and sort, no paging. */
export type MinuteExportParams = Omit<MinuteListParams, "page" | "pageSize">;

export type MinutePage = PagedResult<MinuteItem>;

export type SaveMinuteRequest = {
  date: string;
  projectId: string;
  subject: string;
  notes: string | null;
};
