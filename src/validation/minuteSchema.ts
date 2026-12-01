import { z } from "zod";
import { notesText } from "./codeText";

export const MAX_MINUTE_SUBJECT_LENGTH = 4000;

export const getMinuteSchema = () => {
  return z.object({
    /** A date input's "yyyy-MM-dd". */
    date: z
      .string()
      .min(1, { message: "التاريخ مطلوب" })
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "تاريخ غير صحيح" }),
    projectId: z.string().min(1, { message: "اختر المشروع" }),
    /** بخصوص: required, trimmed (inner line breaks kept), at most 4000. */
    subject: z
      .string()
      .trim()
      .min(1, { message: "حقل بخصوص مطلوب" })
      .max(MAX_MINUTE_SUBJECT_LENGTH, {
        message: `حقل بخصوص يجب ألا يزيد عن ${MAX_MINUTE_SUBJECT_LENGTH} حرف`,
      }),
    notes: notesText(),
  });
};

/** Form values (what the fields hold). */
export type MinuteFormValues = z.input<ReturnType<typeof getMinuteSchema>>;
/** Validated values (trimmed). */
export type MinuteSchemaType = z.output<ReturnType<typeof getMinuteSchema>>;
