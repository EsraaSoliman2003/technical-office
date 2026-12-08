import { z } from "zod";
import { codeText, dateText, optionalText } from "./codeText";
import { quantityText } from "./decimalText";

export const MAX_DELEGATION_NUMBER_LENGTH = 50;
export const MAX_SUB_UNIT_LENGTH = 200;
export const MAX_PROJECT_CODE_LENGTH = 50;
export const MAX_PROJECT_ITEM_LENGTH = 200;

export const getDelegationSchema = () => {
  return z.object({
    projectId: z.string().min(1, { message: "اختر المشروع" }),
    projectCode: codeText(MAX_PROJECT_CODE_LENGTH, "كود المشروع"),
    projectItem: optionalText(MAX_PROJECT_ITEM_LENGTH, "المنطقة أو القطاع يجب ألا يزيد عن 200 حرف"),
    delegationDate: dateText,
    materialType: z.enum(["", "Iron", "Cement"]),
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
    subUnit: optionalText(MAX_SUB_UNIT_LENGTH, `الوحدة الفرعية يجب ألا تزيد عن ${MAX_SUB_UNIT_LENGTH} حرف`),
  });
};

/** Form values (what the fields hold). */
export type DelegationFormValues = z.input<ReturnType<typeof getDelegationSchema>>;
/** Validated values (trimmed, Latin digits). */
export type DelegationSchemaType = z.output<ReturnType<typeof getDelegationSchema>>;
