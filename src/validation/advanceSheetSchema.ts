import { z } from "zod";
import { dateText, optionalText } from "./codeText";
import { optionalDecimalText } from "./decimalText";

export const MAX_EXECUTION_DURATION_LENGTH = 50;

export const getAdvanceSheetSchema = () => {
  return z.object({
    contractId: z.string().min(1, { message: "اختر العقد" }),
    /** قيمة السلفة: optional, ≥ 0, 2 decimals. */
    requestedAmount: optionalDecimalText(2),
    advanceStatus: z.string().min(1, { message: "موقف السلفة مطلوب" }),
    siteReceiptDate: dateText,
    /** الاسعار: "" = none. */
    prices: z.string(),
    executionDuration: optionalText(
      MAX_EXECUTION_DURATION_LENGTH,
      `مدة التنفيذ يجب ألا تزيد عن ${MAX_EXECUTION_DURATION_LENGTH} حرف`
    ),
  });
};

/** Form values (what the fields hold). */
export type AdvanceSheetFormValues = z.input<ReturnType<typeof getAdvanceSheetSchema>>;
/** Validated values (trimmed). */
export type AdvanceSheetSchemaType = z.output<ReturnType<typeof getAdvanceSheetSchema>>;
