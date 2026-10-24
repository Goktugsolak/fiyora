"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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
import { safeRedirectPath } from "@/lib/safe-redirect";
import { registerSchema, type RegisterInput } from "@/validators/auth";
import { authErrorKey } from "./auth-error";

export function RegisterForm() {
  const t = useTranslations("auth");
  const translate = useTranslateKey();
  const router = useRouter();
  const next = safeRedirectPath(useSearchParams().get("next"));
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: RegisterInput) {
    setFormError(null);
    // Only name/email/password are sent; the server assigns the CUSTOMER role.
    const { error } = await authClient.signUp.email({
      name: values.name,
      email: values.email,
      password: values.password,
    });
    if (error) {
      setFormError(authErrorKey(error, "auth.register.failed"));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      {formError ? <FormAlert tone="error">{translate(formError)}</FormAlert> : null}

      <FormField id="name" label={t("fields.name")} error={errors.name?.message}>
        <Input autoComplete="name" {...fieldAria("name", errors.name?.message)} {...register("name")} />
      </FormField>

      <FormField id="email" label={t("fields.email")} error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          inputMode="email"
          {...fieldAria("email", errors.email?.message)}
          {...register("email")}
        />
      </FormField>

      <FormField id="password" label={t("fields.password")} error={errors.password?.message}>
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

      <p className="text-xs text-muted-foreground">{t("register.roleNote")}</p>

      <Button type="submit" size="lg" disabled={isSubmitting}>
        {t("register.submit")}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {t("register.haveAccount")}{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          {t("register.loginLink")}
        </Link>
      </p>
    </form>
  );
}
