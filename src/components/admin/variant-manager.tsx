"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { PencilIcon, PlusIcon } from "lucide-react";
import { saveVariantAction } from "@/app/admin/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { Badge } from "@/components/ui/badge";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { variantSchema, type VariantFormValues, type VariantInput } from "@/validators/catalog";
import { ActiveBadge } from "./status-badge";
import { useServerAction } from "@/components/forms/use-server-action";

export type VariantView = {
  id: string;
  sku: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  offerCount: number;
  values: Record<string, string>;
};

export function VariantManager({ productId, variants }: { productId: string; variants: VariantView[] }) {
  const t = useTranslations("admin");
  const [editing, setEditing] = useState<VariantView | "new" | null>(null);

  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("variants.sku")}</TableHead>
              <TableHead>{t("variants.name")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              <TableHead className="text-right">{t("variants.offers")}</TableHead>
              <TableHead className="text-right">{t("common.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {variants.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="font-mono text-xs">{v.sku}</TableCell>
                <TableCell>
                  {v.name}{" "}
                  {v.isDefault ? (
                    <Badge variant="info" className="ml-1">
                      {t("variants.isDefault")}
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell>
                  <ActiveBadge active={v.isActive} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{v.offerCount}</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(v)}
                    aria-label={`${t("common.edit")}: ${v.sku}`}
                  >
                    <PencilIcon aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="mt-3">
        <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden="true" />
          {t("variants.new")}
        </Button>
      </div>
      {editing !== null ? (
        <VariantDialog
          key={editing === "new" ? "new" : editing.id}
          productId={productId}
          variant={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

function VariantDialog({
  productId,
  variant,
  onClose,
}: {
  productId: string;
  variant: VariantView | null;
  onClose: () => void;
}) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VariantFormValues, unknown, VariantInput>({
    resolver: zodResolver(variantSchema),
    defaultValues: {
      sku: variant?.sku ?? "",
      name: variant?.name ?? "",
      isDefault: variant?.isDefault ?? false,
      isActive: variant?.isActive ?? true,
    },
  });

  async function onSubmit(values: VariantInput) {
    await runAction(() => saveVariantAction(productId, variant?.id ?? null, values), {
      success: t("common.saved"),
      setError,
      onSuccess: onClose,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{variant ? t("variants.edit") : t("variants.new")}</DialogTitle>
        </DialogHeader>
        <form id="variant-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <FormField id="v-sku" label={t("variants.sku")} error={errors.sku?.message}>
            <Input
              className="font-mono uppercase"
              {...fieldAria("v-sku", errors.sku?.message)}
              {...register("sku")}
            />
          </FormField>
          <FormField id="v-name" label={t("variants.name")} error={errors.name?.message}>
            <Input {...fieldAria("v-name", errors.name?.message)} {...register("name")} />
          </FormField>
          <Controller
            control={control}
            name="isDefault"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="v-default"
                  checked={field.value ?? false}
                  disabled={variant?.isDefault === true}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
                <Label htmlFor="v-default">{t("variants.isDefault")}</Label>
              </div>
            )}
          />
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="v-active"
                  checked={field.value ?? true}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
                <Label htmlFor="v-active">{t("variants.isActive")}</Label>
              </div>
            )}
          />
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="variant-form" disabled={isSubmitting}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
