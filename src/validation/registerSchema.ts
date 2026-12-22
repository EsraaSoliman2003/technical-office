import { z } from "zod";
import { EGYPT_MOBILE, normalizeMobile } from "./companySchema";

/** Same limits as the API. */
export const getRegisterSchema = () => {
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(1, { message: "الاسم بالكامل مطلوب" })
        .max(200, { message: "الاسم يجب ألا يزيد عن 200 حرف" }),
      email: z
        .string()
        .trim()
        .min(1, { message: "البريد الإلكتروني مطلوب" })
        .max(256, { message: "البريد الإلكتروني غير صالح" })
        .email({ message: "البريد الإلكتروني غير صالح" }),
      mobile: z
        .string()
        .trim()
        .min(1, { message: "رقم الموبايل مطلوب" })
        .refine((value) => value === "" || EGYPT_MOBILE.test(normalizeMobile(value)), {
          message: "رقم الموبايل غير صحيح (يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015 ويتكون من 11 رقمًا)",
        }),
      jobTitle: z.string().trim().max(200, { message: "الوظيفة يجب ألا تزيد عن 200 حرف" }),
      password: z
        .string()
        .min(8, { message: "كلمة المرور يجب ألا تقل عن 8 أحرف" })
        .max(100, { message: "كلمة المرور يجب ألا تزيد عن 100 حرف" })
        .refine((value) => value.trim() !== "", { message: "كلمة المرور غير صالحة" }),
      confirmPassword: z.string().min(1, { message: "تأكيد كلمة المرور مطلوب" }),
    })
    .refine((values) => values.password === values.confirmPassword, {
      path: ["confirmPassword"],
      message: "كلمتا المرور غير متطابقتين",
      // Compare as soon as both are typed, even while other fields are still invalid.
      when: ({ value }) => {
        const { password, confirmPassword } = value as { password?: string; confirmPassword?: string };
        return Boolean(password && confirmPassword);
      },
    });
};

export type RegisterSchemaType = z.infer<ReturnType<typeof getRegisterSchema>>;
