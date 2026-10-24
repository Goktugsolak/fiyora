"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { PencilIcon, PlusIcon } from "lucide-react";
import { saveBrandAction } from "@/app/admin/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminBrandRow } from "@/server/services/brand";
import { brandSchema, type BrandFormValues, type BrandInput } from "@/validators/catalog";
import { ActiveBadge } from "./status-badge";
import { useServerAction } from "@/components/forms/use-server-action";

export function BrandManager({ brands }: { brands: AdminBrandRow[] }) {
  const t = useTranslations("admin");
  const [editing, setEditing] = useState<AdminBrandRow | "new" | null>(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden="true" />
          {t("brands.new")}
        </Button>
      </div>
      {brands.length === 0 ? (
        <EmptyState description={t("common.empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("common.slug")}</TableHead>
                <TableHead className="text-right">{t("brands.products")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {brands.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{b.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{b.slug}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.productCount}</TableCell>
                  <TableCell>
                    <ActiveBadge active={b.isActive} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditing(b)}
                      aria-label={`${t("common.edit")}: ${b.name}`}
                    >
                      <PencilIcon aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {editing !== null ? (
        <BrandDialog
          key={editing === "new" ? "new" : editing.id}
          brand={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

function BrandDialog({ brand, onClose }: { brand: AdminBrandRow | null; onClose: () => void }) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BrandFormValues, unknown, BrandInput>({
    resolver: zodResolver(brandSchema),
    defaultValues: { name: brand?.name ?? "", slug: brand?.slug ?? "", isActive: brand?.isActive ?? true },
  });

  async function onSubmit(values: BrandInput) {
    await runAction(() => saveBrandAction(brand?.id ?? null, values), {
      success: t("common.saved"),
      setError,
      onSuccess: onClose,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{brand ? t("brands.edit") : t("brands.new")}</DialogTitle>
        </DialogHeader>
        <form id="brand-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <FormField id="brand-name" label={t("common.name")} error={errors.name?.message}>
            <Input {...fieldAria("brand-name", errors.name?.message)} {...register("name")} />
          </FormField>
          <FormField
            id="brand-slug"
            label={t("common.slug")}
            error={errors.slug?.message}
            hint={t("common.slugHint")}
          >
            <Input
              className="font-mono"
              {...fieldAria("brand-slug", errors.slug?.message, t("common.slugHint"))}
              {...register("slug")}
            />
          </FormField>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="brand-active"
                  checked={field.value ?? true}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
                <Label htmlFor="brand-active">{t("brands.isActive")}</Label>
              </div>
            )}
          />
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="brand-form" disabled={isSubmitting}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
