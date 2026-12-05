import { z } from "zod";
import { codeText, dateText, notesText } from "./codeText";
import { checkDecimal, parseDecimal } from "@/lib/numbers";
import { optionalDecimalText, quantityText } from "./decimalText";

/** Ids of the optional dropdowns: "" = none. */
const optionalId = z.string();

export const getMaterialDeliverySchema = () => {
  return z.object({
    projectId: z.string().min(1, { message: "اختر المشروع" }),
    billOfLadingNumber: codeText(50, "رقم البوليصة"),
    billDate: dateText,
    delegationId: optionalId,
    ironDiameter: z.string(),
    ironPackageQuantity: optionalDecimalText(3).refine(
      (v) => checkDecimal(v, 3) !== "ok" || (parseDecimal(v) ?? 0) > 0,
      { message: "الكمية بالطرد يجب أن تكون أكبر من صفر" }
    ),
    cementType: z.enum(["", "Bulk", "Packaged"]),
    cementStationId: optionalId,
    quantity: quantityText(),
    materialId: z.string().min(1, { message: "اختر الخامة" }),
    factoryId: optionalId,
    mixerId: optionalId,
    transportCompanyId: optionalId,
    notes: notesText(),
  }).superRefine((values, context) => {
    if (values.cementType === "Bulk" && !values.cementStationId) {
      context.addIssue({ code: "custom", path: ["cementStationId"], message: "اختر محطة الأسمنت السائب" });
    }
  });
};

/** Form values (what the fields hold). */
export type MaterialDeliveryFormValues = z.input<ReturnType<typeof getMaterialDeliverySchema>>;
/** Validated values (trimmed, Latin digits). */
export type MaterialDeliverySchemaType = z.output<ReturnType<typeof getMaterialDeliverySchema>>;
