"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheck, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import AuthCard from "@/components/auth/AuthCard";
import PasswordInput from "@/components/auth/PasswordInput";
import { applyServerFieldErrors } from "@/components/list/formHelpers";
import { Button, Input } from "@/components/ui";
import { useRegisterMutation } from "@/rtk/endpoints/registrationRequestApi";
import { getFailureMessage, isApiFailure } from "@/utils/apiFailure";
import { normalizeMobile } from "@/validation/companySchema";
import { getRegisterSchema, type RegisterSchemaType } from "@/validation/registerSchema";

const SERVER_FIELDS = ["fullName", "email", "mobile", "jobTitle", "password"] as const;

/** Public registration: sends a request that an admin reviews; no account until it is approved. */
export default function RegisterPage() {
  const [sendRequest, { isLoading }] = useRegisterMutation();
  const [requestError, setRequestError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const form = useForm<RegisterSchemaType>({
    resolver: zodResolver(getRegisterSchema()),
    mode: "onTouched",
    defaultValues: { fullName: "", email: "", mobile: "", jobTitle: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = async (values: RegisterSchemaType) => {
    setRequestError(null);
    const result = await sendRequest({
      fullName: values.fullName,
      email: values.email,
      mobile: normalizeMobile(values.mobile),
      jobTitle: values.jobTitle || null,
      password: values.password,
    });
    if (!("error" in result)) {
      setSent(true);
      return;
    }
    const failure = isApiFailure(result.error) ? result.error : undefined;
    const shown =
      failure !== undefined &&
      applyServerFieldErrors(failure, SERVER_FIELDS, (field, message, focus) =>
        form.setError(field, { type: "server", message }, { shouldFocus: focus })
      );
    if (!shown) setRequestError(getFailureMessage(failure));
  };

  if (sent) {
    return (
      <AuthCard subtitle="طلب تسجيل جديد">
        <div role="status" className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
            <CircleCheck size={30} aria-hidden="true" />
          </span>
          <h2 className="text-lg font-bold text-foreground">تم إرسال طلب التسجيل</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            طلبك الآن قيد المراجعة من الإدارة. بعد الموافقة يمكنك تسجيل الدخول بالبريد الإلكتروني وكلمة المرور التي
            أدخلتها، وإذا حاولت الدخول قبل ذلك ستظهر لك حالة الطلب.
          </p>
          <Link
            href="/login/"
            className="mt-2 inline-flex h-12 w-full items-center justify-center rounded-lg bg-primary px-6 font-semibold text-primary-foreground shadow-sm hover:bg-primary-hover"
          >
            العودة لتسجيل الدخول
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      subtitle="أدخل بياناتك لإرسال طلب التسجيل إلى الإدارة"
      error={requestError}
      footer={
        <>
          لديك حساب؟{" "}
          <Link href="/login/" className="rounded font-semibold text-primary-text hover:underline">
            تسجيل الدخول
          </Link>
        </>
      }
    >
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <Input
          label="الاسم بالكامل"
          required
          autoComplete="name"
          error={errors.fullName?.message}
          {...form.register("fullName")}
        />
        <Input
          label="البريد الإلكتروني"
          required
          type="email"
          autoComplete="username"
          inputMode="email"
          dir="ltr"
          className="text-left"
          error={errors.email?.message}
          {...form.register("email")}
        />
        <Input
          label="رقم الموبايل"
          required
          type="tel"
          autoComplete="tel-national"
          inputMode="tel"
          dir="ltr"
          className="text-left"
          error={errors.mobile?.message}
          {...form.register("mobile")}
        />
        <Input
          label="الوظيفة"
          autoComplete="organization-title"
          error={errors.jobTitle?.message}
          {...form.register("jobTitle")}
        />
        <PasswordInput
          label="كلمة المرور"
          required
          autoComplete="new-password"
          hint="8 أحرف على الأقل"
          error={errors.password?.message}
          {...form.register("password", { deps: ["confirmPassword"] })}
        />
        <PasswordInput
          label="تأكيد كلمة المرور"
          required
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...form.register("confirmPassword")}
        />

        <Button type="submit" size="lg" loading={isLoading} className="mt-1 w-full">
          {!isLoading && <Send size={18} className="-scale-x-100" aria-hidden="true" />}
          إرسال الطلب
        </Button>
      </form>
    </AuthCard>
  );
}
