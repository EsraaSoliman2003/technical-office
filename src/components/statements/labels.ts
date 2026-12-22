import { formatAmount } from "@/lib/numbers";
import type { StatementDateField, StatementItem, StatementTextField } from "@/types/statement";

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

/** Statement statuses shown as counters (/statements and the home page), in the order returned by metadata. */
const STATEMENT_COUNTER_STATUSES: readonly string[] = ["Battalion", "Brigade", "Management", "Authority", "Central", "Completion"];

export function isStatementCounterStatus({ value }: { value: string }) {
  return STATEMENT_COUNTER_STATUSES.includes(value);
}

/** The calculated `paymentPercent`: قيمة المستخلص as a percentage of the contract value. */
export const PAYMENT_PERCENT_LABEL = "نسبة المستخلص من قيمة العقد";

/** Name of a statement in aria-labels and confirmations: "مستخلص العقد 123 بقيمة 1,000.00". */
export function statementLabel(item: Pick<StatementItem, "contractNumber" | "amount">) {
  return `مستخلص العقد ${item.contractNumber} بقيمة ${formatAmount(item.amount)}`;
}

/**
 * نسبة المستخلص من قيمة العقد preview: amount / contract value × 100 (null without both). Per statement for
 * now; the server's value (maybe cumulative, to confirm with the client) replaces it after save.
 */
export function paymentPercentOf(amount: number | null, contractValue: number | null | undefined) {
  if (amount === null || !contractValue) return null;
  return (amount / contractValue) * 100;
}
