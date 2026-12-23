import type { BadgeVariant } from "@/components/ui";
import { CONTRACT_VALUE_LABELS } from "@/components/contracts/labels";
import { formatAmount } from "@/lib/numbers";
import type { ContractItem } from "@/types/contract";
import type { StatementDateField, StatementItem, StatementStatus, StatementTextField } from "@/types/statement";

/** مسار المستخلص's dates' labels (in `STATEMENT_DATE_FIELDS` order). */
export const STATEMENT_DATE_LABELS: Record<StatementDateField, string> = {
  managementDate: "تاريخ الادارة",
  authorityDate: "تاريخ الهيئة",
  centralDate: "ادارة مركزية",
  completionReturnDate: "تاريخ الرجوع (استيفاء)",
  paymentDate: "تاريخ الصرف",
};

export const STATEMENT_TEXT_LABELS: Record<StatementTextField, string> = {
  specialist: "المختص",
  insuranceStatus: "موقف التامينات",
  centralLetter: "جواب مركزية",
  coding: "التكويد",
};

/** دفعة of a contract's first statement: جاري 1. */
export const DEFAULT_INSTALLMENT = "Current1";

export const STATEMENT_STATUS_VARIANTS: Record<StatementStatus, BadgeVariant> = { Paid: "success", Unpaid: "neutral" };

/** Same rule as the server (which decides on save), for the form's preview. */
export function statementStatusOf(paymentDate: string): StatementStatus {
  return paymentDate ? "Paid" : "Unpaid";
}

/** The calculated `paymentPercent`: قيمة المستخلص as a percentage of the contract value. */
export const PAYMENT_PERCENT_LABEL = "نسبة المستخلص من قيمة العقد";

/** نسب المنصرف: all the contract's paid statements as a percentage of each of its values. */
export const SPENT_PERCENT_LABELS = {
  spentOfContractPercent: "نسبة المنصرف من العقد",
  spentOfExecutedPercent: "نسبة المنصرف من المنفذ على الطبيعة من العقد",
  spentOfFinalInventoryPercent: "نسبة المنصرف من الحصر الختامي للعقد",
} as const;
export const SPENT_PERCENT_FIELDS = Object.keys(SPENT_PERCENT_LABELS) as (keyof typeof SPENT_PERCENT_LABELS)[];

/** Name of a statement in aria-labels and confirmations: "مستخلص العقد 123 بقيمة 1,000.00". */
export function statementLabel(item: Pick<StatementItem, "contractNumber" | "amount">) {
  return `مستخلص العقد ${item.contractNumber} بقيمة ${formatAmount(item.amount)}`;
}

/** Money compared in cents, so sums of decimals don't differ by a rounding error. */
const cents = (value: number) => Math.round(value * 100);

/**
 * Like the server: all the contract's statements together can't exceed its قيمة المنفذ على الطبيعة or قيمة الحصر الختامي
 * (each only when entered). The message for the amount field, or undefined.
 */
export function overContractValueMessage(
  total: number,
  contract: Pick<ContractItem, "executedValue" | "finalInventoryValue">
) {
  const field = (["executedValue", "finalInventoryValue"] as const).find((name) => {
    const limit = contract[name];
    return limit !== null && cents(total) > cents(limit);
  });
  if (!field) return undefined;
  return `إجمالي مستخلصات العقد (${formatAmount(total)}) يتجاوز ${CONTRACT_VALUE_LABELS[field]} (${formatAmount(contract[field] ?? 0)})`;
}
