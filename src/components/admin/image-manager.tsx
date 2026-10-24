"use client";

import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Trash2Icon } from "lucide-react";
import { addProductImageAction, removeProductImageAction } from "@/app/admin/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { ProductImage } from "@/components/shop/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { imageSchema, type ImageFormValues } from "@/validators/catalog";
import { useServerAction } from "@/components/forms/use-server-action";

type ImageView = { id: string; url: string; alt: string; isPlaceholder: boolean };

export function ImageManager({ productId, images }: { productId: string; images: ImageView[] }) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const [pending, startTransition] = useTransition();
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ImageFormValues>({
    resolver: zodResolver(imageSchema),
    defaultValues: { url: "", alt: "", isPlaceholder: true },
  });

  async function onSubmit(values: ImageFormValues) {
    await runAction(() => addProductImageAction(productId, values), {
      success: t("common.saved"),
      setError,
      onSuccess: () => reset(),
    });
  }

  return (
    <div className="grid gap-6">
      {images.length === 0 ? (
        <EmptyState description={t("images.empty")} />
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {images.map((img) => (
            <li key={img.id} className="overflow-hidden rounded-lg border">
              <ProductImage
                src={img.url}
                alt={img.alt}
                isPlaceholder={img.isPlaceholder}
                placeholderLabel={t("images.placeholderBadge")}
                className="aspect-square"
              />
              <div className="flex items-center justify-between gap-2 p-2">
                {img.isPlaceholder ? (
                  <Badge variant="outline">{t("images.placeholderBadge")}</Badge>
                ) : (
                  <span />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  className="text-destructive hover:text-destructive"
                  aria-label={`${t("images.remove")}: ${img.alt}`}
                  onClick={() =>
                    startTransition(async () => {
                      await runAction(() => removeProductImageAction(img.id), {
                        success: t("common.deleted"),
                      });
                    })
                  }
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="grid gap-4 rounded-lg border border-dashed p-4 sm:grid-cols-2"
      >
        <FormField
          id="img-url"
          label={t("images.url")}
          error={errors.url?.message}
          hint={t("images.urlHint")}
        >
          <Input
            placeholder="/placeholders/laptop.svg"
            {...fieldAria("img-url", errors.url?.message, t("images.urlHint"))}
            {...register("url")}
          />
        </FormField>
        <FormField id="img-alt" label={t("images.alt")} error={errors.alt?.message}>
          <Input {...fieldAria("img-alt", errors.alt?.message)} {...register("alt")} />
        </FormField>
        <Controller
          control={control}
          name="isPlaceholder"
          render={({ field }) => (
            <div className="flex items-center gap-2 sm:col-span-2">
              <Checkbox
                id="img-ph"
                checked={field.value ?? true}
                onCheckedChange={(v) => field.onChange(v === true)}
              />
              <Label htmlFor="img-ph">{t("images.isPlaceholder")}</Label>
            </div>
          )}
        />
        <div className="sm:col-span-2">
          <Button type="submit" variant="outline" disabled={isSubmitting}>
            {t("images.add")}
          </Button>
        </div>
      </form>
    </div>
  );
}
