import type { DelegationItem } from "@/types/delegation";

/** Name of a delegation in aria-labels and confirmations: "التفويض رقم 123 - مشروع". */
export function delegationLabel(item: Pick<DelegationItem, "delegationNumber" | "projectName">) {
  return `التفويض رقم ${item.delegationNumber} - ${item.projectName}`;
}
