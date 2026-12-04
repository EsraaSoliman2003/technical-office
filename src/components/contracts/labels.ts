import type {
  ContractAttachmentCategory,
  ContractDateField,
  ContractItem,
  ContractValueField,
} from "@/types/contract";

/** The attachment categories, in display order. */
export const CONTRACT_ATTACHMENT_CATEGORIES: readonly ContractAttachmentCategory[] = [
  "consultantReview",
  "approvedQuantities",
];

export const CONTRACT_ATTACHMENT_LABELS: Record<ContractAttachmentCategory, string> = {
  consultantReview: "مراجعة استشاري",
  approvedQuantities: "الحصر المعتمد",
};

/** The journey dates' labels (in `CONTRACT_DATE_FIELDS` order). */
export const CONTRACT_DATE_LABELS: Record<ContractDateField, string> = {
  boqSubmissionDate: "تاريخ التسليم",
  authoritySubmissionDate: "تاريخ تسليم الهيئة",
  authorityReturnForCompletionDate: "تاريخ الرجوع من الهيئة (استيفاء)",
};

export const CONTRACT_VALUE_LABELS: Record<ContractValueField, string> = {
  battalionValue: "قيمة الكتيبة",
  managementValue: "قيمة الادارة",
  authorityValue: "قيمة الهيئة",
  ironRate: "فئة الحديد",
  cementRate: "فئة الاسمنت",
};

/** Name of a contract in aria-labels and confirmations: "العقد 123 (اسم العقد)". */
export function contractLabel(item: Pick<ContractItem, "contractNumber" | "name">) {
  return `العقد ${item.contractNumber} (${item.name})`;
}

/** قيمة العقد: الهيئة ?? الادارة ?? الكتيبة (like the server). */
export function contractValueOf(values: Partial<Record<ContractValueField, number | null>>): number | null {
  return values.authorityValue ?? values.managementValue ?? values.battalionValue ?? null;
}

/** The advance statuses shown as السلفة counters (like the old screen); labels come from `/meta`. */
export const ADVANCE_COUNTER_STATUSES: readonly string[] = ["Brigade", "Management", "Authority", "Central", "Completion"];
