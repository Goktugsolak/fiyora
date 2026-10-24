"use client";

import { useRouter } from "next/navigation";
import { useForm, type UseFormRegister, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { createProductAction, updateProductAction } from "@/app/admin/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  PRODUCT_STATUSES,
  productCreateSchema,
  productSchema,
  type ProductCreateFormValues,
  type ProductCreateInput,
  type ProductFormValues,
  type ProductInput,
} from "@/validators/catalog";
import { useServerAction } from "@/components/forms/use-server-action";

type Option = { id: string; name: string };

/** Fields shared by create and edit forms. */
function ProductBasicsFields({
  register,
  errors,
  categories,
  brands,
}: {
  register: UseFormRegister<ProductFormValues>;
  errors: FieldErrors<ProductFormValues>;
  categories: Option[];
  brands: Option[];
}) {
  const t = useTranslations("admin");
  return (
    <>
      <FormField id="p-name" label={t("common.name")} error={errors.name?.message} className="sm:col-span-2">
        <Input {...fieldAria("p-name", errors.name?.message)} {...register("name")} />
      </FormField>
      <FormField
        id="p-slug"
        label={t("common.slug")}
        error={errors.slug?.message}
        hint={t("common.slugHint")}
        className="sm:col-span-2"
      >
        <Input
          className="font-mono"
          {...fieldAria("p-slug", errors.slug?.message, t("common.slugHint"))}
          {...register("slug")}
        />
      </FormField>
      <FormField id="p-category" label={t("products.category")} error={errors.categoryId?.message}>
        <NativeSelect {...fieldAria("p-category", errors.categoryId?.message)} {...register("categoryId")}>
          <option value="">{t("products.chooseCategory")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="p-brand" label={t("products.brand")} error={errors.brandId?.message}>
        <NativeSelect {...fieldAria("p-brand", errors.brandId?.message)} {...register("brandId")}>
          <option value="">{t("products.chooseBrand")}</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="p-status" label={t("common.status")} error={errors.status?.message}>
        <NativeSelect {...fieldAria("p-status", errors.status?.message)} {...register("status")}>
          {PRODUCT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`products.statuses.${s}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="p-warranty" label={t("products.warrantyMonths")} error={errors.warrantyMonths?.message}>
        <Input
          type="number"
          min={0}
          max={240}
          {...fieldAria("p-warranty", errors.warrantyMonths?.message)}
          {...register("warrantyMonths")}
        />
      </FormField>
      <FormField
        id="p-description"
        label={t("products.description")}
        error={errors.description?.message}
        className="sm:col-span-2"
      >
        <Textarea
          rows={5}
          {...fieldAria("p-description", errors.description?.message)}
          {...register("description")}
        />
      </FormField>
    </>
  );
}

export function ProductCreateForm({ categories, brands }: { categories: Option[]; brands: Option[] }) {
  const t = useTranslations("admin");
  const router = useRouter();
  const runAction = useServerAction();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProductCreateFormValues, unknown, ProductCreateInput>({
    resolver: zodResolver(productCreateSchema),
    defaultValues: {
      name: "",
      slug: "",
      description: "",
      categoryId: "",
      brandId: "",
      status: "DRAFT",
      warrantyMonths: "",
      defaultVariantSku: "",
      defaultVariantName: "Standart",
    },
  });

  async function onSubmit(values: ProductCreateInput) {
    const created = await runAction(() => createProductAction(values), {
      success: t("products.created"),
      setError,
      refresh: false,
    });
    if (created) router.push(`/admin/products/${created.id}`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
      <ProductBasicsFields
        register={register as unknown as UseFormRegister<ProductFormValues>}
        errors={errors}
        categories={categories}
        brands={brands}
      />
      <FormField id="p-sku" label={t("products.defaultVariantSku")} error={errors.defaultVariantSku?.message}>
        <Input
          className="font-mono uppercase"
          {...fieldAria("p-sku", errors.defaultVariantSku?.message)}
          {...register("defaultVariantSku")}
        />
      </FormField>
      <FormField
        id="p-vname"
        label={t("products.defaultVariantName")}
        error={errors.defaultVariantName?.message}
      >
        <Input
          {...fieldAria("p-vname", errors.defaultVariantName?.message)}
          {...register("defaultVariantName")}
        />
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {t("common.create")}
        </Button>
      </div>
    </form>
  );
}

export function ProductEditForm({
  productId,
  defaultValues,
  categories,
  brands,
}: {
  productId: string;
  defaultValues: ProductFormValues;
  categories: Option[];
  brands: Option[];
}) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProductFormValues, unknown, ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues,
  });

  async function onSubmit(values: ProductInput) {
    await runAction(() => updateProductAction(productId, values), {
      success: t("common.saved"),
      setError,
      onSuccess: () => reset(undefined, { keepValues: true }),
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
      <ProductBasicsFields register={register} errors={errors} categories={categories} brands={brands} />
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
