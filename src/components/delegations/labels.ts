import type { BadgeVariant } from "@/components/ui";
import type { DelegationItem, DelegationStatus } from "@/types/delegation";

export const DELEGATION_STATUS_VARIANTS: Record<DelegationStatus, BadgeVariant> = {
  InProgress: "primary",
  Completed: "success",
};

/** Same rule as the server: منتهي once the whole quantity was withdrawn, else جاري. */
export function delegationStatusOf(quantity: number, issued: number): DelegationStatus {
  return issued >= quantity ? "Completed" : "InProgress";
}

/** a − b of quantities (3 decimals), without a floating-point rest. */
export function subtractQuantity(a: number, b: number) {
  return Math.round((a - b) * 1000) / 1000;
}

/** Name of a delegation in aria-labels and confirmations: "التفويض رقم 123 - مشروع". */
export function delegationLabel(item: Pick<DelegationItem, "delegationNumber" | "projectName">) {
  return `التفويض رقم ${item.delegationNumber} - ${item.projectName}`;
}
