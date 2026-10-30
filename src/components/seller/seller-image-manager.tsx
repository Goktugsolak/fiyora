"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ImagePlusIcon, Trash2Icon } from "lucide-react";
import { useServerAction } from "@/components/forms/use-server-action";
import { ProductImage } from "@/components/shop/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { removeSellerImageAction, uploadSellerImageAction } from "@/server/actions/seller-image";

type ImageView = { id: string; url: string; alt: string; isPlaceholder: boolean; mine: boolean };

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 5 * 1024 * 1024;

/** Upload and remove the signed-in seller's photos of one product; services authorize every call. */
export function SellerImageManager({
  productId,
  images,
  limits,
}: {
  productId: string;
  images: ImageView[];
  limits: { perSeller: number; perProduct: number };
}) {
  const t = useTranslations("sellerPanel.images");
  const tProduct = useTranslations("shop.product");
  const runAction = useServerAction();
  const formRef = useRef<HTMLFormElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const [removing, startRemove] = useTransition();

  const mine = images.filter((i) => i.mine).length;
  const full = mine >= limits.perSeller || images.length >= limits.perProduct;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) return setFileError(t("chooseFile"));
    if (file.size > MAX_BYTES) return setFileError(t("tooLarge"));
    setFileError(null);
    startUpload(async () => {
      await runAction(() => uploadSellerImageAction(productId, data), {
        success: t("uploaded"),
        onSuccess: () => formRef.current?.reset(),
      });
    });
  }

  return (
    <div className="grid gap-8">
      <section aria-labelledby="images-heading" className="grid gap-3">
        <h2 id="images-heading" className="text-lg font-semibold">
          {t("current", { count: images.length })}
        </h2>
        {images.length === 0 ? (
          <EmptyState description={t("empty")} />
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {images.map((img) => (
              <li key={img.id} className="overflow-hidden rounded-xl border bg-card">
                <ProductImage
                  src={img.url}
                  alt={img.alt}
                  isPlaceholder={img.isPlaceholder}
                  placeholderLabel={tProduct("placeholder")}
                  className="aspect-square"
                />
                <div className="flex items-center justify-between gap-2 p-2">
                  <Badge variant={img.mine ? "success" : "outline"}>
                    {img.mine ? t("mine") : t("notMine")}
                  </Badge>
                  {img.mine ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={removing}
                      aria-label={t("remove", { alt: img.alt })}
                      onClick={() =>
                        startRemove(async () => {
                          await runAction(() => removeSellerImageAction(img.id), { success: t("removed") });
                        })
                      }
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="upload-heading"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-card"
      >
        <h2 id="upload-heading" className="text-lg font-semibold">
          {t("uploadTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("rules", { perSeller: limits.perSeller, mine })}</p>
        {full ? (
          <p role="status" className="text-sm font-medium">
            {t("limitReached")}
          </p>
        ) : (
          <form ref={formRef} onSubmit={onSubmit} className="grid max-w-lg gap-4" noValidate>
            <div className="grid gap-1.5">
              <Label htmlFor="file">{t("file")}</Label>
              <Input
                id="file"
                name="file"
                type="file"
                accept={ACCEPT}
                required
                aria-invalid={fileError ? true : undefined}
                aria-describedby={fileError ? "file-error" : "file-hint"}
              />
              {fileError ? (
                <p id="file-error" role="alert" className="text-sm text-destructive">
                  {fileError}
                </p>
              ) : (
                <p id="file-hint" className="text-xs text-muted-foreground">
                  {t("fileHint")}
                </p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="alt">{t("alt")}</Label>
              <Input id="alt" name="alt" maxLength={160} placeholder={t("altPlaceholder")} />
            </div>
            <Button type="submit" disabled={uploading} className="justify-self-start">
              <ImagePlusIcon aria-hidden="true" />
              {uploading ? t("uploading") : t("upload")}
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
