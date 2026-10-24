"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/validators/auth";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const translate = useTranslateKey();
  const [status, setStatus] = useState<"idle" | "sent" | "rateLimited">("idle");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotPasswordInput) {
    const { error } = await authClient.requestPasswordReset({
      email: values.email,
      redirectTo: "/reset-password",
    });
    // Same message whether or not the account exists (no account enumeration).
    setStatus(error?.status === 429 ? "rateLimited" : "sent");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FormAlert tone="info">{t("forgot.demoNotice")}</FormAlert>
      {status === "sent" ? <FormAlert tone="success">{t("forgot.sent")}</FormAlert> : null}
      {status === "rateLimited" ? (
        <FormAlert tone="error">{translate("auth.login.rateLimited")}</FormAlert>
      ) : null}

      <FormField id="email" label={t("fields.email")} error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          inputMode="email"
          {...fieldAria("email", errors.email?.message)}
          {...register("email")}
        />
      </FormField>

      <Button type="submit" size="lg" disabled={isSubmitting}>
        {t("forgot.submit")}
      </Button>

      <p className="text-center text-sm">
        <Link href="/login" className="text-primary underline-offset-4 hover:underline">
          {t("forgot.backToLogin")}
        </Link>
      </p>
    </form>
  );
}
