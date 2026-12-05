import { z } from "zod";
import { codeText, notesText, optionalText } from "./codeText";
import { checkDecimal, parseDecimal } from "@/lib/numbers";
import { optionalDecimalText, quantityText } from "./decimalText";

export { MAX_NOTES_LENGTH } from "./codeText";

export const getCompanyMaterialSchema = () => {
  return z.object({
    /** Optional; Arabic-Indic digits are converted to Latin. */
    loadingPermitNumber: codeText(50, "رقم البوليصة"),
    delegationId: z.string(),
    shippingCompanyId: z.string(),
    ironDiameter: z.string(),
    ironPackageQuantity: optionalDecimalText(3).refine(
      (v) => checkDecimal(v, 3) !== "ok" || (parseDecimal(v) ?? 0) > 0,
      { message: "الكمية بالطرد يجب أن تكون أكبر من صفر" }
    ),
    cementType: z.enum(["", "Bulk", "Packaged"]),
    cementStationId: z.string(),
    cementSource: z.enum(["", "Delegation", "SupplyOrder"]),
    projectId: z.string().min(1, { message: "اختر المشروع" }),
    materialId: z.string().min(1, { message: "اختر الخامة" }),
    companyId: z.string().min(1, { message: "اختر الشركة المنفذة" }),
    /** > 0, up to 3 decimals (kept as text, parse with `parseDecimal`). */
    quantity: quantityText(),
    receivingEngineer: optionalText(200, "اسم المهندس المستلم يجب ألا يزيد عن 200 حرف"),
    notes: notesText(),
  }).superRefine((values, context) => {
    if (values.cementType === "Bulk" && !values.cementStationId) {
      context.addIssue({ code: "custom", path: ["cementStationId"], message: "اختر محطة الأسمنت السائب" });
    }
    if (values.cementSource === "Delegation" && !values.delegationId) {
      context.addIssue({ code: "custom", path: ["delegationId"], message: "اختر رقم التفويض عند الصرف من تفاويض" });
    }
  });
};

/** Form values (what the fields hold). */
export type CompanyMaterialFormValues = z.input<ReturnType<typeof getCompanyMaterialSchema>>;
/** Validated values (trimmed, Latin digits). */
export type CompanyMaterialSchemaType = z.output<ReturnType<typeof getCompanyMaterialSchema>>;
