import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ADMIN_PRODUCT_SORTS, PRODUCT_STATUSES, type AdminProductQuery } from "@/validators/catalog";

type Option = { id: string; name: string };

/** Plain GET form: works without JavaScript and keeps the filter state in the URL. */
export function ProductFilters({
  query,
  categories,
  brands,
}: {
  query: AdminProductQuery;
  categories: Option[];
  brands: Option[];
}) {
  const t = useTranslations("admin");
  return (
    <form
      method="get"
      className="mb-4 grid gap-3 rounded-xl border bg-card p-4 shadow-card sm:grid-cols-2 lg:grid-cols-6"
    >
      <div className="grid gap-1.5 lg:col-span-2">
        <Label htmlFor="f-q">{t("common.search")}</Label>
        <Input id="f-q" name="q" defaultValue={query.q ?? ""} placeholder={t("products.searchPlaceholder")} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="f-category">{t("products.category")}</Label>
        <NativeSelect id="f-category" name="categoryId" defaultValue={query.categoryId ?? ""}>
          <option value="">{t("common.all")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="f-brand">{t("products.brand")}</Label>
        <NativeSelect id="f-brand" name="brandId" defaultValue={query.brandId ?? ""}>
          <option value="">{t("common.all")}</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="f-status">{t("common.status")}</Label>
        <NativeSelect id="f-status" name="status" defaultValue={query.status ?? ""}>
          <option value="">{t("common.all")}</option>
          {PRODUCT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`products.statuses.${s}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="f-sort">{t("products.sort")}</Label>
        <NativeSelect id="f-sort" name="sort" defaultValue={query.sort}>
          {ADMIN_PRODUCT_SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`products.sorts.${s}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6 lg:justify-end">
        <Button type="submit">{t("common.filter")}</Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/products">{t("common.clear")}</Link>
        </Button>
      </div>
    </form>
  );
}
