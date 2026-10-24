import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ProductCreateForm } from "@/components/admin/product-forms";
import { listBrandsAdmin } from "@/server/services/brand";
import { listCategoriesAdmin } from "@/server/services/category";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.products");
  return { title: t("createTitle") };
}

export default function NewProductPage() {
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
      <AdminPageHeader title={t("createTitle")} description={t("createLead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <NewProductContent />
      </Suspense>
    </>
  );
}

async function NewProductContent() {
  const actor = await getAdminViewer("/admin/products/new");
  if (!actor) return <AdminAccessDenied />;
  const [categories, brands] = await Promise.all([listCategoriesAdmin(actor), listBrandsAdmin(actor)]);
  return (
    <div className="rounded-xl border bg-card p-4 shadow-card sm:p-6">
      <ProductCreateForm
        categories={categories.filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.name }))}
        brands={brands.filter((b) => b.isActive).map((b) => ({ id: b.id, name: b.name }))}
      />
    </div>
  );
}
