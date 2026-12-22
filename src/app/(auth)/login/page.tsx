"use client";

import Link from "next/link";
import { LogIn } from "lucide-react";
import AuthCard from "@/components/auth/AuthCard";
import PasswordInput from "@/components/auth/PasswordInput";
import { Button, Input } from "@/components/ui";
import { useLoginForm } from "@/hooks/useLoginForm";

export default function LoginPage() {
  const { register, handleSubmit, formState, onSubmit, loading, requestError } = useLoginForm();
  const { errors } = formState;

  return (
    <AuthCard
      subtitle="سجّل الدخول للمتابعة"
      error={requestError}
      footer={
        <>
          ليس لديك حساب؟{" "}
          <Link href="/register/" className="rounded font-semibold text-primary-text hover:underline">
            طلب تسجيل جديد
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <Input
          label="البريد الإلكتروني"
          type="email"
          autoComplete="username"
          inputMode="email"
          dir="ltr"
          className="text-left"
          error={errors.email?.message}
          {...register("email")}
        />

        <PasswordInput
          label="كلمة المرور"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />

        <Button type="submit" size="lg" loading={loading} className="mt-1 w-full">
          {!loading && <LogIn size={18} className="rotate-180" aria-hidden="true" />}
          تسجيل الدخول
        </Button>
      </form>
    </AuthCard>
  );
}
