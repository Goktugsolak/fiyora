"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { deleteCategoryAction, saveCategoryAction } from "@/app/admin/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminCategoryRow } from "@/server/services/category";
import { categorySchema, type CategoryFormValues, type CategoryInput } from "@/validators/catalog";
import { ActiveBadge } from "./status-badge";
import { useServerAction } from "@/components/forms/use-server-action";

export function CategoryManager({ categories }: { categories: AdminCategoryRow[] }) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const [editing, setEditing] = useState<AdminCategoryRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCategoryRow | null>(null);
  const [pending, startTransition] = useTransition();
  const nameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden="true" />
          {t("categories.new")}
        </Button>
      </div>

      {categories.length === 0 ? (
        <EmptyState description={t("common.empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("common.slug")}</TableHead>
                <TableHead>{t("categories.parent")}</TableHead>
                <TableHead className="text-right">{t("categories.sortOrder")}</TableHead>
                <TableHead className="text-right">{t("categories.products")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{c.slug}</TableCell>
                  <TableCell>{c.parentId ? nameById.get(c.parentId) : t("common.none")}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.sortOrder}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.productCount}</TableCell>
                  <TableCell>
                    <ActiveBadge active={c.isActive} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditing(c)}
                        aria-label={`${t("common.edit")}: ${c.name}`}
                      >
                        <PencilIcon aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleting(c)}
                        aria-label={`${t("common.delete")}: ${c.name}`}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {editing !== null ? (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("common.delete")}</DialogTitle>
            <DialogDescription>
              {t("categories.deleteConfirm", { name: deleting?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("common.cancel")}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                deleting &&
                startTransition(async () => {
                  await runAction(() => deleteCategoryAction(deleting.id), {
                    success: t("common.deleted"),
                    onSuccess: () => setDeleting(null),
                  });
                })
              }
            >
              {t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CategoryDialog({
  category,
  categories,
  onClose,
}: {
  category: AdminCategoryRow | null;
  categories: AdminCategoryRow[];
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
  } = useForm<CategoryFormValues, unknown, CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? "",
      slug: category?.slug ?? "",
      parentId: category?.parentId ?? "",
      sortOrder: category?.sortOrder ?? 0,
      isActive: category?.isActive ?? true,
    },
  });

  async function onSubmit(values: CategoryInput) {
    await runAction(() => saveCategoryAction(category?.id ?? null, values), {
      success: t("common.saved"),
      setError,
      onSuccess: onClose,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? t("categories.edit") : t("categories.new")}</DialogTitle>
        </DialogHeader>
        <form id="category-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <FormField id="category-name" label={t("common.name")} error={errors.name?.message}>
            <Input {...fieldAria("category-name", errors.name?.message)} {...register("name")} />
          </FormField>
          <FormField
            id="category-slug"
            label={t("common.slug")}
            error={errors.slug?.message}
            hint={t("common.slugHint")}
          >
            <Input
              className="font-mono"
              {...fieldAria("category-slug", errors.slug?.message, t("common.slugHint"))}
              {...register("slug")}
            />
          </FormField>
          <FormField id="category-parent" label={t("categories.parent")} error={errors.parentId?.message}>
            <NativeSelect
              {...fieldAria("category-parent", errors.parentId?.message)}
              {...register("parentId")}
            >
              <option value="">{t("categories.noParent")}</option>
              {categories
                .filter((c) => c.id !== category?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <FormField id="category-sort" label={t("categories.sortOrder")} error={errors.sortOrder?.message}>
            <Input
              type="number"
              min={0}
              {...fieldAria("category-sort", errors.sortOrder?.message)}
              {...register("sortOrder")}
            />
          </FormField>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="category-active"
                  checked={field.value ?? true}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
                <Label htmlFor="category-active">{t("categories.isActive")}</Label>
              </div>
            )}
          />
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="category-form" disabled={isSubmitting}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
