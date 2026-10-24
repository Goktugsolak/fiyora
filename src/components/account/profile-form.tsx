"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { updateProfileAction } from "@/app/(site)/profile/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { profileSchema, type ProfileFormValues, type ProfileInput } from "@/validators/account";

export function ProfileForm({ defaultValues }: { defaultValues: ProfileFormValues }) {
  const t = useTranslations("account.profile");
  const translate = useTranslateKey();
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues, unknown, ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues,
  });

  async function onSubmit(values: ProfileInput) {
    const result = await updateProfileAction(values);
    if (!result.ok) {
      for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof ProfileFormValues, { message: messages[0] });
      }
      toast.error(translate(`errors.${result.messageKey}`));
      return;
    }
    toast.success(t("saved"));
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid max-w-md gap-4">
      <FormField id="name" label={t("name")} error={errors.name?.message}>
        <Input autoComplete="name" {...fieldAria("name", errors.name?.message)} {...register("name")} />
      </FormField>
      <FormField id="phone" label={t("phone")} error={errors.phone?.message}>
        <Input
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder={t("phonePlaceholder")}
          {...fieldAria("phone", errors.phone?.message)}
          {...register("phone")}
        />
      </FormField>
      <div>
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
