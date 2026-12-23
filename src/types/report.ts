import type { ColumnFilterParams } from "./paged";
import type { ProjectStatus } from "./project";

/** Filters of a report (the matching list's own filters; no paging or sorting: every matching row comes back). */
export type ReportParams = ColumnFilterParams & { search?: string };

/** Money totals of a set of contracts (server). `remainingValue` and the percentages: contracts with a value only. */
export type ContractReportTotals = {
  count: number;
  contractValue: number;
  executedValue: number;
  finalInventoryValue: number;
  statementsTotal: number;
  /** المنصرف: paid statements. */
  spentTotal: number;
  unpaidTotal: number;
  remainingValue: number;
  executedPercent: number | null;
  spentPercent: number | null;
};

export type ContractReportItem = {
  id: string;
  contractNumber: string;
  name: string;
  documentType: string | null;
  projectId: string;
  projectName: string;
  companyId: string;
  companyName: string;
  stage: string | null;
  status: string;
  contractValue: number | null;
  executedValue: number | null;
  finalInventoryValue: number | null;
  advanceValue: number | null;
  advanceStatus: string;
  statementCount: number;
  statementsTotal: number;
  spentTotal: number;
  unpaidStatementCount: number;
  unpaidTotal: number;
  /** Contract value − spent (null without a value). */
  remainingValue: number | null;
  executedPercent: number | null;
  spentPercent: number | null;
  /** The executed value, final inventory or statements' total is above the contract value. */
  isOverValue: boolean;
};

export type ContractReportGroup = { id: string; name: string; totals: ContractReportTotals };

/** `GET /api/contracts/report`. */
export type ContractReport = {
  summary: {
    totals: ContractReportTotals;
    statementCount: number;
    unpaidStatementCount: number;
    advanceCount: number;
    advanceTotal: number;
    advancePaidTotal: number;
    overValueCount: number;
    withUnpaidCount: number;
    withoutValueCount: number;
  };
  /** In display order; null = older contracts without a stage. */
  stages: { stage: string | null; totals: ContractReportTotals }[];
  /** Highest value first. */
  projects: ContractReportGroup[];
  companies: ContractReportGroup[];
  items: ContractReportItem[];
};

export type ProjectReportTotals = {
  count: number;
  allocatedAmount: number;
  contractValue: number;
  executedValue: number;
  statementsTotal: number;
  spentTotal: number;
  /** Contracts' value ÷ allocated (projects with an allocated amount only). */
  contractedPercent: number | null;
  /** Spent ÷ contracts' value. */
  spentPercent: number | null;
  averageProgress: number | null;
};

export type ProjectReportItem = {
  id: string;
  name: string;
  status: ProjectStatus;
  companyName: string | null;
  allocatedAmount: number;
  progressPercent: number;
  startDate: string | null;
  completionDate: string | null;
  /** المدة المنقضية: how much of start → completion has passed (0–100). */
  elapsedPercent: number | null;
  /** Days until the completion date; negative = days late; null when completed or without a date. */
  daysLeft: number | null;
  isLate: boolean;
  contractCount: number;
  contractValue: number;
  executedValue: number;
  statementsTotal: number;
  spentTotal: number;
  /** Allocated − contracts' value (null when nothing is allocated). */
  remainingAllocated: number | null;
  contractedPercent: number | null;
  spentPercent: number | null;
  isOverAllocated: boolean;
};

export type ProjectReportMaterial = {
  projectId: string;
  projectName: string;
  materialId: string;
  materialName: string;
  /** null = dispensed without being listed on the project. */
  approved: number | null;
  dispensed: number;
  remaining: number | null;
  dispensedPercent: number | null;
  isOver: boolean;
};

/** `GET /api/projects/report`. */
export type ProjectReport = {
  /** The day the schedule was calculated on ("yyyy-MM-dd", Egypt). */
  today: string;
  summary: {
    totals: ProjectReportTotals;
    contractCount: number;
    lateCount: number;
    overAllocatedCount: number;
    withoutContractsCount: number;
    overDispensedMaterialCount: number;
  };
  statuses: { status: ProjectStatus; totals: ProjectReportTotals }[];
  items: ProjectReportItem[];
  materials: ProjectReportMaterial[];
};
