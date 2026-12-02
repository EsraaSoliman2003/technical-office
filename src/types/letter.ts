import type { AttachmentDto } from "./attachment";
import type { AuditFields, ColumnFilterParams, ListParams, PagedResult } from "./paged";

/** صادر | وارد (the labels are in the frontend: `LETTER_DIRECTION_LABELS`). */
export type LetterDirection = "Outgoing" | "Incoming";

/** الجوابات: official correspondence about a project. Related names still show after the record is deleted. */
export type LetterItem = AuditFields & {
  id: string;
  /** "yyyy-MM-dd". */
  date: string;
  direction: LetterDirection;
  projectId: string;
  projectName: string;
  /** رقم المكاتبة. */
  letterNumber: string | null;
  /** رقم المتابعة. */
  followUpNumber: string | null;
  /** الجهة. */
  agencyId: string | null;
  agencyName: string | null;
  /** من / الى (القطاعات). */
  fromSectorId: string | null;
  fromSectorName: string | null;
  toSectorId: string | null;
  toSectorName: string | null;
  /** بخصوص: long, often several lines mixing Arabic, Latin words and numbers. */
  subject: string;
  /** متابعة. */
  followUp: boolean;
  /** تاريخ الرد. */
  replyDate: string | null;
  notes: string | null;
  /** الالتزام, with the officer and date (null unless hasCommitment). */
  hasCommitment: boolean;
  commitmentOfficer: string | null;
  commitmentDate: string | null;
  attachmentCount: number;
};

export type LetterDto = LetterItem & { attachments: AttachmentDto[] };

export type LetterSortBy =
  "date" | "projectName" | "letterNumber" | "replyDate" | "commitmentDate" | "createdAt" | "updatedAt";

/**
 * The counter buttons: `all` ignores both counter filters; followUp / noFollowUp ignore `followUp` (but apply
 * `hasCommitment`); commitment / noCommitment ignore `hasCommitment` (but apply `followUp`).
 */
export type LetterCounts = {
  all: number;
  followUp: number;
  noFollowUp: number;
  commitment: number;
  noCommitment: number;
};

/**
 * The column / toolbar filters (backend task 016): `projectId` / `agencyId` / `fromSectorId` / `toSectorId` /
 * `direction` (several), `dateFrom/To`, `replyDateFrom/To`, `commitmentDateFrom/To`, `letterNumber` /
 * `followUpNumber` / `commitmentOfficer` (contains), `hasAttachments`, and the counters `followUp` / `hasCommitment`.
 */
export type LetterListParams = ListParams<LetterSortBy> & ColumnFilterParams;

/** `/export`: same filters and sort, no paging. */
export type LetterExportParams = Omit<ListParams<LetterSortBy>, "page" | "pageSize"> & ColumnFilterParams;

export type LetterPage = PagedResult<LetterItem> & { counts: LetterCounts };

export type SaveLetterRequest = {
  date: string;
  direction: LetterDirection;
  projectId: string;
  letterNumber: string | null;
  agencyId: string | null;
  fromSectorId: string | null;
  toSectorId: string | null;
  subject: string;
  followUp: boolean;
  replyDate: string | null;
  followUpNumber: string | null;
  notes: string | null;
  hasCommitment: boolean;
  /** null unless hasCommitment. */
  commitmentOfficer: string | null;
  commitmentDate: string | null;
};
