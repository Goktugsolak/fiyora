"use client";

import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { saveAddressAction } from "@/app/(site)/addresses/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AddressView } from "@/server/services/address";
import { addressSchema, type AddressFormValues, type AddressInput } from "@/validators/account";

type Props = {
  address: AddressView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const textFields = [
  { name: "title", autoComplete: "off", span: false },
  { name: "fullName", autoComplete: "name", span: false },
  { name: "phone", autoComplete: "tel", span: false, type: "tel" },
  { name: "city", autoComplete: "address-level1", span: false },
  { name: "district", autoComplete: "address-level2", span: false },
  { name: "neighborhood", autoComplete: "address-level3", span: false },
  { name: "line", autoComplete: "street-address", span: true },
  { name: "postalCode", autoComplete: "postal-code", span: false, inputMode: "numeric" },
] as const;

export function AddressFormDialog({ address, open, onOpenChange }: Props) {
  const t = useTranslations("account.addresses");
  const translate = useTranslateKey();
  const router = useRouter();

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues, unknown, AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      title: address?.title ?? "",
      fullName: address?.fullName ?? "",
      phone: address?.phone ?? "",
      city: address?.city ?? "",
      district: address?.district ?? "",
      neighborhood: address?.neighborhood ?? "",
      line: address?.line ?? "",
      postalCode: address?.postalCode ?? "",
      isDefault: address?.isDefault ?? false,
    },
  });

  async function onSubmit(values: AddressInput) {
    const result = await saveAddressAction(address?.id ?? null, values);
    if (!result.ok) {
      for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof AddressFormValues, { message: messages[0] });
      }
      toast.error(translate(`errors.${result.messageKey}`));
      return;
    }
    toast.success(t("saved"));
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{address ? t("edit") : t("add")}</DialogTitle>
        </DialogHeader>
        <form
          id="address-form"
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          {textFields.map((f) => {
            const error = errors[f.name]?.message;
            const id = `address-${f.name}`;
            return (
              <FormField
                key={f.name}
                id={id}
                label={t(`fields.${f.name}`)}
                error={error}
                className={f.span ? "sm:col-span-2" : undefined}
              >
                <Input
                  type={"type" in f ? f.type : "text"}
                  autoComplete={f.autoComplete}
                  inputMode={"inputMode" in f ? f.inputMode : undefined}
                  placeholder={f.name === "title" ? t("fields.titlePlaceholder") : undefined}
                  {...fieldAria(id, error)}
                  {...register(f.name)}
                />
              </FormField>
            );
          })}
          <Controller
            control={control}
            name="isDefault"
            render={({ field }) => (
              <div className="flex items-center gap-2 sm:col-span-2">
                <Checkbox
                  id="address-isDefault"
                  checked={field.value ?? false}
                  disabled={address?.isDefault === true}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
                <Label htmlFor="address-isDefault">{t("fields.isDefault")}</Label>
              </div>
            )}
          />
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="address-form" disabled={isSubmitting}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
