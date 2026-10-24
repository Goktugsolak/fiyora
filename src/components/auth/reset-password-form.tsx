"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { resetPasswordSchema, type ResetPasswordInput } from "@/validators/auth";

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const params = useSearchParams();
  const token = params.get("token");
  // Better Auth redirects here with ?error=INVALID_TOKEN for expired/used links.
  const linkError = params.get("error");
  const [status, setStatus] = useState<"idle" | "done" | "invalid">(linkError ? "invalid" : "idle");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  if (!token && status === "idle") {
    return <FormAlert tone="error">{t("reset.missingToken")}</FormAlert>;
  }

  async function onSubmit(values: ResetPasswordInput) {
    if (!token) return;
    const { error } = await authClient.resetPassword({ newPassword: values.password, token });
    setStatus(error ? "invalid" : "done");
  }

  if (status === "done") {
    return (
      <div className="grid gap-4">
        <FormAlert tone="success">{t("reset.success")}</FormAlert>
        <Button asChild size="lg">
          <Link href="/login">{t("login.submit")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      {status === "invalid" ? (
        <FormAlert tone="error">
          {t("reset.invalidToken")}{" "}
          <Link href="/forgot-password" className="font-medium underline">
            {t("forgot.submit")}
          </Link>
        </FormAlert>
      ) : null}

      <FormField id="password" label={t("fields.newPassword")} error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="new-password"
          {...fieldAria("password", errors.password?.message)}
          {...register("password")}
        />
      </FormField>

      <FormField
        id="confirmPassword"
        label={t("fields.confirmPassword")}
        error={errors.confirmPassword?.message}
      >
        <Input
          type="password"
          autoComplete="new-password"
          {...fieldAria("confirmPassword", errors.confirmPassword?.message)}
          {...register("confirmPassword")}
        />
      </FormField>

      <Button type="submit" size="lg" disabled={isSubmitting || !token}>
        {t("reset.submit")}
      </Button>
    </form>
  );
}
