import type {
  ContractAttachmentCategory,
  ContractDateField,
  ContractItem,
  ContractMetaItem,
  ContractStageStatuses,
  ContractValueField,
} from "@/types/contract";

/** The attachment categories, in display order. */
export const CONTRACT_ATTACHMENT_CATEGORIES: readonly ContractAttachmentCategory[] = [
  "consultantReview",
  "approvedQuantities",
  "contractNotice",
];

export const CONTRACT_ATTACHMENT_LABELS: Record<ContractAttachmentCategory, string> = {
  consultantReview: "مراجعة استشاري",
  approvedQuantities: "الحصر المعتمد",
  contractNotice: "إخطار العقد",
};

/** The calculated value's label (the server's `contractValue`). */
export const LAST_STAGE_VALUE_LABEL = "قيمة آخر موقف للعقد";

/** The journey dates' labels (in `CONTRACT_DATE_FIELDS` order). */
export const CONTRACT_DATE_LABELS: Record<ContractDateField, string> = {
  boqSubmissionDate: "تاريخ التسليم",
  authoritySubmissionDate: "تاريخ تسليم الهيئة",
  authorityReturnForCompletionDate: "تاريخ الرجوع من الهيئة",
};

export const CONTRACT_VALUE_LABELS: Record<ContractValueField, string> = {
  battalionValue: "قيمة الكتيبة",
  managementValue: "قيمة الادارة",
  authorityValue: "قيمة الهيئة",
  executedValue: "قيمة المنفذ على الطبيعة من العقد",
  finalInventoryValue: "قيمة الحصر الختامي للعقد",
};

/** The calculated percentages of the contract value. */
export const EXECUTED_PERCENT_LABEL = "نسبة المنفذ على الطبيعة من العقد";
export const FINAL_INVENTORY_PERCENT_LABEL = "نسبة الحصر الختامي من العقد";

/** Name of a contract in aria-labels and confirmations: "العقد 123 (اسم العقد)". */
export function contractLabel(item: Pick<ContractItem, "contractNumber" | "name">) {
  return `العقد ${item.contractNumber} (${item.name})`;
}

/** قيمة آخر موقف للعقد: الهيئة ?? الادارة ?? الكتيبة (like the server). */
export function contractValueOf(values: Partial<Record<ContractValueField, number | null>>): number | null {
  return values.authorityValue ?? values.managementValue ?? values.battalionValue ?? null;
}

/**
 * The موقف العقد counters: the statuses that can be chosen now, plus an older one while some contract still has it (or
 * it is the active filter), so every contract stays counted.
 */
export function counterStatusOptions(
  options: ContractMetaItem[],
  stageStatuses: ContractStageStatuses[] | undefined,
  countOf: ((status: string) => number) | undefined,
  selected?: string | null
) {
  const offered = new Set(stageStatuses?.flatMap((entry) => entry.statuses));
  return options.filter(({ value }) => offered.has(value) || value === selected || (countOf?.(value) ?? 0) > 0);
}

/** The advance statuses shown as السلفة counters (/advances and the home page); labels come from `/meta`. */
export const ADVANCE_COUNTER_STATUSES: readonly string[] = ["Brigade", "Management", "Authority", "Central", "Completion"];
