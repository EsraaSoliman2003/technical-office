import { z } from "zod";
import { codeText, dateText, optionalText } from "./codeText";
import { quantityText } from "./decimalText";

export const MAX_DELEGATION_NUMBER_LENGTH = 50;
export const MAX_SUB_UNIT_LENGTH = 200;

export const getDelegationSchema = () => {
  return z.object({
    projectId: z.string().min(1, { message: "اختر المشروع" }),
    delegationDate: dateText,
    /** نوع الخامة: "" = none. */
    materialId: z.string(),
    contractId: z.string().min(1, { message: "اختر أمر التوريد" }),
    /** Required; Arabic-Indic digits → Latin, trimmed. */
    delegationNumber: codeText(MAX_DELEGATION_NUMBER_LENGTH, "رقم التفويض").refine((value) => value !== "", {
      message: "رقم التفويض مطلوب",
    }),
    /** > 0, up to 3 decimals (kept as text, parse with `parseDecimal`). */
    quantity: quantityText("كمية التفويض مطلوبة"),
    factoryId: z.string().min(1, { message: "اختر المصنع" }),
    transportCompanyId: z.string().min(1, { message: "اختر شركة النقل" }),
    /** "" until chosen. */
    status: z.string().min(1, { message: "موقف التفويض مطلوب" }),
    /** An agency's name; "" = none. */
    subUnit: optionalText(MAX_SUB_UNIT_LENGTH, `الوحدة الفرعية يجب ألا تزيد عن ${MAX_SUB_UNIT_LENGTH} حرف`),
  });
};

/** Form values (what the fields hold). */
export type DelegationFormValues = z.input<ReturnType<typeof getDelegationSchema>>;
/** Validated values (trimmed, Latin digits). */
export type DelegationSchemaType = z.output<ReturnType<typeof getDelegationSchema>>;
