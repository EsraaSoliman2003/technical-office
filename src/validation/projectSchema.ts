import { z } from "zod";
import { checkDecimal, parseDecimal } from "@/lib/numbers";
import { PROJECT_STATUSES } from "@/lib/projectStatus";
import { getCompanySchema } from "./companySchema";
import { decimalText } from "./decimalText";

export const MAX_PROJECT_MATERIALS = 50;

export const getProjectSchema = () => {
  // The company's own rules (الشركات), for its fields in the project form.
  const company = getCompanySchema().shape;
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { message: "الاسم مطلوب" })
      .max(200, { message: "الاسم يجب ألا يزيد عن 200 حرف" }),
    allocatedAmount: decimalText("المخصص مطلوب"),
    status: z.enum(PROJECT_STATUSES, { message: "اختر موقف المشروع" }),
    progressPercent: decimalText("نسبة التنفيذ مطلوبة").refine(
      (value) => checkDecimal(value) !== "ok" || (parseDecimal(value) ?? 0) <= 100,
      { message: "نسبة التنفيذ يجب أن تكون بين 0 و 100" }
    ),
    /** "yyyy-MM-dd" from the date input, or "" (no date). */
    startDate: z.string().refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), {
      message: "تاريخ غير صحيح",
    }),
    /** "yyyy-MM-dd" from the date input, or "" (no date). */
    completionDate: z.string().refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), {
      message: "تاريخ غير صحيح",
    }),
    materials: z
      .array(
        z.object({
          materialId: z.string().min(1, { message: "اختر الخامة" }),
          value: decimalText("القيمة مطلوبة"),
        })
      )
      .max(MAX_PROJECT_MATERIALS, { message: `لا يمكن إضافة أكثر من ${MAX_PROJECT_MATERIALS} خامة` })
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
    /** true: a new company typed in the form (companyName); false: an existing one (companyId) or none. */
    newCompany: z.boolean(),
    companyId: z.string(),
    companyName: z.string(),
    /** The chosen (or new) company's fields; "" when there is no company. */
    companyCommercialRegister: company.commercialRegister,
    companyMobile: company.mobile,
    /** التفويض: one of this project's delegations, "" = none. */
    delegationId: z.string(),
    })
    // A new company needs its name (same rules as the الشركات form).
    .superRefine((values, ctx) => {
      if (!values.newCompany) return;
      const name = company.name.safeParse(values.companyName);
      if (!name.success) ctx.addIssue({ code: "custom", path: ["companyName"], message: name.error.issues[0].message });
    })
    // The start can't be after the completion (same rule as the API).
    .refine((values) => !values.startDate || !values.completionDate || values.startDate <= values.completionDate, {
      path: ["startDate"],
      message: "تاريخ البداية يجب ألا يكون بعد تاريخ النهو",
    });
};

export type ProjectSchemaType = z.infer<ReturnType<typeof getProjectSchema>>;
