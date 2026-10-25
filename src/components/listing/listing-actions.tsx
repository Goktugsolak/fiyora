"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { PackagePlusIcon, TagIcon } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { formatMoney } from "@/lib/money";
import { adjustStockAction, changePriceAction, setLowStockThresholdAction } from "@/server/actions/listing";
import {
  MANUAL_STOCK_REASONS,
  lowStockThresholdSchema,
  priceChangeSchema,
  stockAdjustSchema,
  type PriceChangeFormValues,
  type PriceChangeInput,
  type StockAdjustFormValues,
  type StockAdjustInput,
} from "@/validators/inventory";

export type ListingActionTarget = {
  id: string;
  label: string;
  price: string;
  currency: string;
  stock: number;
  lowStockThreshold: number;
};

/** Price + stock buttons for one offer. Used by admin and seller panels; services authorize. */
export function ListingActions({ listing }: { listing: ListingActionTarget }) {
  const t = useTranslations("listing");
  const [open, setOpen] = useState<"price" | "stock" | null>(null);
  return (
    <div
      className="flex flex-wrap justify-end gap-1"
      aria-label={t("actionsFor", { name: listing.label })}
      role="group"
    >
      <Button variant="ghost" size="sm" onClick={() => setOpen("price")}>
        <TagIcon aria-hidden="true" />
        {t("changePrice")}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setOpen("stock")}>
        <PackagePlusIcon aria-hidden="true" />
        {t("adjustStock")}
      </Button>
      {open === "price" ? <PriceDialog listing={listing} onClose={() => setOpen(null)} /> : null}
      {open === "stock" ? <StockDialog listing={listing} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PriceDialog({ listing, onClose }: { listing: ListingActionTarget; onClose: () => void }) {
  const t = useTranslations("listing");
  const runAction = useServerAction();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PriceChangeFormValues, unknown, PriceChangeInput>({
    resolver: zodResolver(priceChangeSchema),
    defaultValues: { price: listing.price.replace(".", ",") },
  });

  async function onSubmit(values: PriceChangeInput) {
    const result = await runAction(() => changePriceAction(listing.id, values), {
      setError,
      onSuccess: onClose,
    });
    if (result) {
      toast.success(result.changed ? t("priceChanged") : t("priceUnchanged"));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("changePrice")}</DialogTitle>
          <DialogDescription>
            {listing.label} · {t("currentPrice")}: {formatMoney(listing.price, listing.currency)}
          </DialogDescription>
        </DialogHeader>
        <form id="price-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <FormField id="new-price" label={t("newPrice")} error={errors.price?.message}>
            <Input
              inputMode="decimal"
              autoFocus
              {...fieldAria("new-price", errors.price?.message)}
              {...register("price")}
            />
          </FormField>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="price-form" disabled={isSubmitting}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StockDialog({ listing, onClose }: { listing: ListingActionTarget; onClose: () => void }) {
  const t = useTranslations("listing");
  const runAction = useServerAction();
  const [threshold, setThreshold] = useState(String(listing.lowStockThreshold));
  const [thresholdError, setThresholdError] = useState<string | undefined>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<StockAdjustFormValues, unknown, StockAdjustInput>({
    resolver: zodResolver(stockAdjustSchema),
    defaultValues: { delta: "", reason: "RESTOCK", note: "" },
  });

  async function onSubmit(values: StockAdjustInput) {
    const result = await runAction(() => adjustStockAction(listing.id, values), {
      setError,
      onSuccess: onClose,
    });
    if (result) {
      toast.success(t("stockAdjusted", { quantity: result.quantity }));
    }
  }

  async function saveThreshold() {
    const parsed = lowStockThresholdSchema.safeParse({ threshold });
    if (!parsed.success) {
      setThresholdError(parsed.error.issues[0]?.message);
      return;
    }
    setThresholdError(undefined);
    await runAction(() => setLowStockThresholdAction(listing.id, parsed.data), {
      success: t("thresholdSaved"),
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adjustStock")}</DialogTitle>
          <DialogDescription>
            {listing.label} · {t("currentStock")}: {listing.stock}
          </DialogDescription>
        </DialogHeader>
        <form id="stock-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="stock-delta"
              label={t("delta")}
              error={errors.delta?.message}
              hint={t("deltaHint")}
            >
              <Input
                type="number"
                inputMode="numeric"
                autoFocus
                {...fieldAria("stock-delta", errors.delta?.message, t("deltaHint"))}
                {...register("delta")}
              />
            </FormField>
            <FormField id="stock-reason" label={t("reason")} error={errors.reason?.message}>
              <NativeSelect {...fieldAria("stock-reason", errors.reason?.message)} {...register("reason")}>
                {MANUAL_STOCK_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`reasons.${r}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField id="stock-note" label={t("note")} error={errors.note?.message}>
            <Input {...fieldAria("stock-note", errors.note?.message)} {...register("note")} />
          </FormField>
        </form>
        <div className="flex items-end gap-2 border-t pt-4">
          <FormField id="stock-threshold" label={t("threshold")} error={thresholdError} className="flex-1">
            <Input
              type="number"
              min={0}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              {...fieldAria("stock-threshold", thresholdError)}
            />
          </FormField>
          <Button type="button" variant="outline" onClick={saveThreshold}>
            {t("save")}
          </Button>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="stock-form" disabled={isSubmitting}>
            {t("adjustStock")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
