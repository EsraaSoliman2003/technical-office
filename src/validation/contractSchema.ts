import { z } from "zod";
import { CONTRACT_DATE_FIELDS, CONTRACT_VALUE_FIELDS } from "@/types/contract";
import { codeText, dateText, notesText } from "./codeText";
import { decimalText, optionalDecimalText } from "./decimalText";

export const MAX_CONTRACT_NAME_LENGTH = 500;
/** خامات العقد: at most 50 lines (server limit). */
export const MAX_CONTRACT_MATERIALS = 50;

const dates = Object.fromEntries(CONTRACT_DATE_FIELDS.map((field) => [field, dateText])) as Record<
  (typeof CONTRACT_DATE_FIELDS)[number],
  typeof dateText
>;
const values = Object.fromEntries(CONTRACT_VALUE_FIELDS.map((field) => [field, optionalDecimalText(2)])) as Record<
  (typeof CONTRACT_VALUE_FIELDS)[number],
  ReturnType<typeof optionalDecimalText>
>;

export const getContractSchema = () => {
  return z.object({
    /** Required; Arabic-Indic digits are converted to Latin. */
    contractNumber: codeText(50, "رقم العقد").pipe(z.string().min(1, { message: "رقم العقد مطلوب" })),
    name: z
      .string()
      .trim()
      .min(1, { message: "اسم العقد مطلوب" })
      .max(MAX_CONTRACT_NAME_LENGTH, { message: `اسم العقد يجب ألا يزيد عن ${MAX_CONTRACT_NAME_LENGTH} حرف` }),
    documentType: z.string().min(1, { message: "نوع المستند مطلوب" }),
    projectId: z.string().min(1, { message: "اختر المشروع" }),
    companyId: z.string().min(1, { message: "اختر الشركة المنفذة" }),
    stage: z.string().min(1, { message: "مرحلة العقد مطلوبة" }),
    status: z.string().min(1, { message: "موقف العقد مطلوب" }),
    advanceStatus: z.string().min(1, { message: "موقف السلفة مطلوب" }),
    notes: notesText(),
    ...dates,
    ...values,
    /** قيمة السلفة: optional, ≥ 0, 2 decimals. */
    advanceValue: optionalDecimalText(2),
    /** خامات العقد: a material (once), its سعر الوحدة (required, ≥ 0, 2 decimals) and الكمية التقديرية (optional, 3). */
    materials: z
      .array(
        z.object({
          materialId: z.string().min(1, { message: "اختر الخامة" }),
          unitPrice: decimalText("سعر الوحدة مطلوب"),
          estimatedQuantity: optionalDecimalText(3),
        })
      )
      .max(MAX_CONTRACT_MATERIALS, { message: `لا يمكن إضافة أكثر من ${MAX_CONTRACT_MATERIALS} خامة` })
      .superRefine((rows, ctx) => {
        const seen = new Set<string>();
        rows.forEach((row, index) => {
          if (!row.materialId) return;
          if (seen.has(row.materialId)) {
            ctx.addIssue({ code: "custom", path: [index, "materialId"], message: "هذه الخامة مضافة من قبل" });
          }
          seen.add(row.materialId);
        });
      }),
  });
};

/** Form values (what the fields hold). */
export type ContractFormValues = z.input<ReturnType<typeof getContractSchema>>;
/** Validated values (trimmed, Latin digits). */
export type ContractSchemaType = z.output<ReturnType<typeof getContractSchema>>;
