import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, PackageXIcon } from "lucide-react";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AttributeEditor } from "@/components/admin/attribute-editor";
import { ImageManager } from "@/components/admin/image-manager";
import { OffersTable } from "@/components/admin/offers-table";
import { AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { ProductEditForm } from "@/components/admin/product-forms";
import { RawAttributeImporter } from "@/components/admin/raw-attribute-importer";
import { ProductStatusBadge } from "@/components/admin/status-badge";
import { VariantManager } from "@/components/admin/variant-manager";
import { PriceHistoryChart } from "@/components/charts/price-history-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { NotFoundError } from "@/server/errors";
import { listBrandsAdmin } from "@/server/services/brand";
import { listCategoriesAdmin } from "@/server/services/category";
import { getProductPriceHistory, productHasSeedPriceData } from "@/server/services/price-history";
import { getProductAdmin } from "@/server/services/product";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.products");
  return { title: t("editTitle") };
}

type Params = PageProps<"/admin/products/[id]">["params"];

export default function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  const t = useTranslations("admin.products");
  return (
    <>
      <Link
        href="/admin/products"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToList")}
      </Link>
      <Suspense fallback={<AdminPageSkeleton />}>
        <EditProductContent params={params} />
      </Suspense>
    </>
  );
}

async function EditProductContent({ params }: { params: Params }) {
  const actor = await getAdminViewer("/admin/products");
  if (!actor) return <AdminAccessDenied />;
  const [{ id }, t] = await Promise.all([params, getTranslations("admin")]);

  let product: Awaited<ReturnType<typeof getProductAdmin>>;
  try {
    product = await getProductAdmin(actor, id);
  } catch (error) {
    // The response is already streaming (status sent), so show an explicit state instead of notFound().
    if (error instanceof NotFoundError) {
      return <EmptyState tone="error" icon={<PackageXIcon />} description={t("products.notFound")} />;
    }
    throw error;
  }
  const [categories, brands, priceHistory, hasSeedPrices, tHistory] = await Promise.all([
    listCategoriesAdmin(actor),
    listBrandsAdmin(actor),
    getProductPriceHistory(actor, product.id),
    productHasSeedPriceData(product.id),
    getTranslations("priceHistory"),
  ]);

  // Serializable view models (Decimal → string) for client components.
  const attributeDefs = product.category.attributes.map((ca) => ({
    id: ca.attribute.id,
    label: ca.attribute.label,
    dataType: ca.attribute.dataType,
    unit: ca.attribute.canonicalUnit,
    allowedValues: Array.isArray(ca.attribute.allowedValues)
      ? ca.attribute.allowedValues.filter((v): v is string => typeof v === "string")
      : [],
    isRequired: ca.isRequired,
  }));
  const variants = product.variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    name: v.name,
    isDefault: v.isDefault,
    isActive: v.isActive,
    offerCount: v.listings.length,
    values: Object.fromEntries(
      v.attributeValues.map((av) => [
        av.attributeId,
        av.valueNumber !== null
          ? av.valueNumber.toString()
          : av.valueBool !== null
            ? String(av.valueBool)
            : (av.valueText ?? ""),
      ]),
    ),
  }));
  const offers = product.variants.flatMap((v) =>
    v.listings.map((l) => ({
      id: l.id,
      sellerId: l.seller.id,
      sellerName: l.seller.name,
      variantName: v.name,
      price: l.price.toFixed(2),
      currency: l.currency,
      status: l.status,
      stock: l.inventory?.quantity ?? 0,
    })),
  );

  return (
    <>
      <AdminPageHeader
        title={product.name}
        description={`${product.category.name} · ${product.brand.name}`}
        actions={<ProductStatusBadge status={product.status} />}
      />
      <div className="grid gap-6">
        <AdminSection title={t("products.basics")}>
          <ProductEditForm
            productId={product.id}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            brands={brands.map((b) => ({ id: b.id, name: b.name }))}
            defaultValues={{
              name: product.name,
              slug: product.slug,
              description: product.description,
              categoryId: product.categoryId,
              brandId: product.brandId,
              status: product.status,
              warrantyMonths: product.warrantyMonths ?? "",
            }}
          />
        </AdminSection>

        <AdminSection title={t("variants.title")} description={t("variants.lead")}>
          <VariantManager productId={product.id} variants={variants} />
        </AdminSection>

        <AdminSection title={t("attributes.title")} description={t("attributes.lead")}>
          <AttributeEditor attributes={attributeDefs} variants={variants} />
        </AdminSection>

        <AdminSection title={t("rawAttributes.title")} description={t("rawAttributes.lead")}>
          <RawAttributeImporter variants={variants} />
        </AdminSection>

        <AdminSection title={t("images.title")} description={t("images.lead")}>
          <ImageManager
            productId={product.id}
            images={product.images.map((i) => ({
              id: i.id,
              url: i.url,
              alt: i.alt,
              isPlaceholder: i.isPlaceholder,
            }))}
          />
        </AdminSection>

        <AdminSection title={t("offers.title")} description={t("offers.lead")}>
          <OffersTable offers={offers} />
        </AdminSection>

        <AdminSection title={tHistory("title")} description={tHistory("lead")}>
          <PriceHistoryChart series={priceHistory} showDemoNote={hasSeedPrices} />
        </AdminSection>
      </div>
    </>
  );
}
