import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { PlusIcon } from "lucide-react";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { ProductFilters } from "@/components/admin/product-filters";
import { ProductStatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listBrandsAdmin } from "@/server/services/brand";
import { listCategoriesAdmin } from "@/server/services/category";
import { listProductsAdmin } from "@/server/services/product";
import { adminProductQuerySchema } from "@/validators/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.products");
  return { title: t("title") };
}

export default function AdminProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const t = useTranslations("admin.products");
  return (
    <>
      <AdminPageHeader
        title={t("title")}
        description={t("lead")}
        actions={
          <Button asChild>
            <Link href="/admin/products/new">
              <PlusIcon aria-hidden="true" />
              {t("new")}
            </Link>
          </Button>
        }
      />
      {/* searchParams is request data: resolve it inside the boundary. */}
      <Suspense fallback={<AdminPageSkeleton />}>
        <ProductsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ProductsContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/products">["searchParams"];
}) {
  const actor = await getAdminViewer("/admin/products");
  if (!actor) return <AdminAccessDenied />;

  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const query = adminProductQuerySchema.parse(flat);

  const [page, categories, brands, t, format] = await Promise.all([
    listProductsAdmin(actor, query),
    listCategoriesAdmin(actor),
    listBrandsAdmin(actor),
    getTranslations("admin"),
    getFormatter(),
  ]);

  return (
    <>
      <ProductFilters
        query={query}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        brands={brands.map((b) => ({ id: b.id, name: b.name }))}
      />

      {page.items.length === 0 ? (
        <EmptyState description={t("common.empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("products.category")}</TableHead>
                <TableHead>{t("products.brand")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("products.variants")}</TableHead>
                <TableHead className="text-right">{t("products.listings")}</TableHead>
                <TableHead>{t("products.updatedAt")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {p.name}
                    </Link>
                    <p className="font-mono text-xs text-muted-foreground">{p.slug}</p>
                  </TableCell>
                  <TableCell>{p.categoryName}</TableCell>
                  <TableCell>{p.brandName}</TableCell>
                  <TableCell>
                    <ProductStatusBadge status={p.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.variantCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.listingCount}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {format.dateTime(p.updatedAt, { dateStyle: "medium", timeStyle: "short" })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Pagination
        page={page.page}
        pageCount={page.pageCount}
        total={page.total}
        searchParams={flat}
        basePath="/admin/products"
      />
    </>
  );
}
