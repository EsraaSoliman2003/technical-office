import { z } from "zod";
import { codeText, dateText, notesText, optionalText } from "./codeText";

export const MAX_LETTER_SUBJECT_LENGTH = 4000;
export const MAX_LETTER_NUMBER_LENGTH = 100;
export const MAX_COMMITMENT_OFFICER_LENGTH = 200;

export const getLetterSchema = () => {
  return (
    z
      .object({
        /** A date input's "yyyy-MM-dd". */
        date: z
          .string()
          .min(1, { message: "التاريخ مطلوب" })
          .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "تاريخ غير صحيح" }),
        /** "" until chosen. */
        direction: z.enum(["", "Outgoing", "Incoming"]).refine((value) => value !== "", {
          message: "حقل صادر / وارد مطلوب",
        }),
        projectId: z.string().min(1, { message: "اختر المشروع" }),
        /** Arabic-Indic digits → Latin, trimmed. */
        letterNumber: codeText(MAX_LETTER_NUMBER_LENGTH, "رقم المكاتبة"),
        agencyId: z.string(),
        fromSectorId: z.string(),
        toSectorId: z.string(),
        /** بخصوص: required, trimmed (inner line breaks kept), at most 4000. */
        subject: z
          .string()
          .trim()
          .min(1, { message: "حقل بخصوص مطلوب" })
          .max(MAX_LETTER_SUBJECT_LENGTH, { message: `حقل بخصوص يجب ألا يزيد عن ${MAX_LETTER_SUBJECT_LENGTH} حرف` }),
        followUp: z.boolean(),
        replyDate: dateText,
        followUpNumber: codeText(MAX_LETTER_NUMBER_LENGTH, "رقم المتابعة"),
        notes: notesText(),
        hasCommitment: z.boolean(),
        commitmentOfficer: optionalText(
          MAX_COMMITMENT_OFFICER_LENGTH,
          `اسم الظابط المكلف يجب ألا يزيد عن ${MAX_COMMITMENT_OFFICER_LENGTH} حرف`
        ),
        commitmentDate: dateText,
      })
      // Without الالتزام its fields are not sent (the dialog also clears them when it is unticked).
      .transform((values) => (values.hasCommitment ? values : { ...values, commitmentOfficer: "", commitmentDate: "" }))
  );
};

/** Form values (what the fields hold). */
export type LetterFormValues = z.input<ReturnType<typeof getLetterSchema>>;
/** Validated values (trimmed, Latin digits). */
export type LetterSchemaType = z.output<ReturnType<typeof getLetterSchema>>;
