import { formatAmount } from "@/lib/numbers";
import type { AdvanceSheetItem } from "@/types/advanceSheet";

/** Name of a sheet in aria-labels and confirmations: "سلفة العقد 123 (1,000.00)". */
export function advanceSheetLabel(item: Pick<AdvanceSheetItem, "contractNumber" | "requestedAmount">) {
  const amount = item.requestedAmount === null ? "" : ` (${formatAmount(item.requestedAmount)})`;
  return `سلفة العقد ${item.contractNumber}${amount}`;
}
