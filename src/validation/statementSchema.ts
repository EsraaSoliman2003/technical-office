import { z } from "zod";
import { checkDecimal, parseDecimal } from "@/lib/numbers";
import {
  STATEMENT_DATE_FIELDS,
  STATEMENT_TEXT_FIELDS,
  type StatementDateField,
  type StatementTextField,
} from "@/types/statement";
import { dateText, notesText, optionalText } from "./codeText";
import { decimalText, optionalDecimalText } from "./decimalText";

/** Max length of الضابط, موقف التامينات, جواب مركزية and التكويد. */
export const MAX_STATEMENT_TEXT_LENGTH = 200;
/** الرتبة is shorter on the server (100). */
const MAX_LENGTH_OF: Partial<Record<StatementTextField, number>> = { officerRank: 100 };

const dates = Object.fromEntries(STATEMENT_DATE_FIELDS.map((field) => [field, dateText])) as Record<
  StatementDateField,
  typeof dateText
>;
const texts = Object.fromEntries(
  STATEMENT_TEXT_FIELDS.map((field) => {
    const max = MAX_LENGTH_OF[field] ?? MAX_STATEMENT_TEXT_LENGTH;
    return [field, optionalText(max, `النص يجب ألا يزيد عن ${max} حرف`)];
  })
) as Record<StatementTextField, ReturnType<typeof optionalText>>;

/** A valid typed amount as a number (null when empty or invalid). */
const valueOf = (text: string) => (checkDecimal(text, 2) === "ok" ? parseDecimal(text) : null);

export const MAX_STATEMENT_OTHER_MATERIALS = 50;
export const MAX_STATEMENT_MATERIAL_NAME = 200;

export const getStatementSchema = () => {
  return z.object({
    contractId: z.string().min(1, { message: "اختر العقد" }),
    /** قيمة المستخلص: required, > 0. */
    amount: decimalText("قيمة المستخلص مطلوبة", 2).refine((value) => (valueOf(value) ?? 1) > 0, {
      message: "قيمة المستخلص يجب أن تكون أكبر من صفر",
    }),
    /** نسبة التنفيذ %: optional, 0–100. */
    executionPercent: optionalDecimalText(2).refine((value) => (valueOf(value) ?? 0) <= 100, {
      message: "النسبة يجب ألا تزيد عن 100",
    }),
    /** دفعة: "" = none. */
    installment: z.string(),
    notes: notesText(),
    ...dates,
    ironQuantity: optionalDecimalText(3),
    ironUnitPrice: optionalDecimalText(2),
    cementQuantity: optionalDecimalText(3),
    cementUnitPrice: optionalDecimalText(2),
    otherMaterials: z.array(z.object({
      name: z.string().trim()
        .min(1, "اسم الخامة مطلوب")
        .max(MAX_STATEMENT_MATERIAL_NAME, `اسم الخامة يجب ألا يزيد عن ${MAX_STATEMENT_MATERIAL_NAME} حرف`),
      quantity: decimalText("الكمية مطلوبة", 3),
      unitPrice: decimalText("سعر الوحدة مطلوب", 2),
    })).max(MAX_STATEMENT_OTHER_MATERIALS, `لا يمكن إضافة أكثر من ${MAX_STATEMENT_OTHER_MATERIALS} خامة إضافية`),
    ...texts,
  }).superRefine((values, context) => {
    const pairs = [["ironQuantity", "ironUnitPrice"], ["cementQuantity", "cementUnitPrice"]] as const;
    for (const [quantityField, priceField] of pairs) {
      const quantity = checkDecimal(values[quantityField], 3);
      const price = checkDecimal(values[priceField], 2);
      if (quantity === "empty" && price !== "empty") {
        context.addIssue({ code: "custom", path: [quantityField], message: "الكمية مطلوبة عند إدخال سعر الوحدة" });
      }
      if (quantity !== "empty" && price === "empty") {
        context.addIssue({ code: "custom", path: [priceField], message: "سعر الوحدة مطلوب عند إدخال الكمية" });
      }
    }
  });
};

/** Form values (what the fields hold). */
export type StatementFormValues = z.input<ReturnType<typeof getStatementSchema>>;
/** Validated values (trimmed). */
export type StatementSchemaType = z.output<ReturnType<typeof getStatementSchema>>;
