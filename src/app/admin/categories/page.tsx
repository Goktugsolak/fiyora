import { Suspense } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { CategoryManager } from "@/components/admin/category-manager";
import { AdminPageHeader } from "@/components/admin/page-header";
import { listCategoriesAdmin } from "@/server/services/category";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.categories");
  return { title: t("title") };
}

export default function AdminCategoriesPage() {
  const t = useTranslations("admin.categories");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <CategoriesContent />
      </Suspense>
    </>
  );
}

async function CategoriesContent() {
  const actor = await getAdminViewer("/admin/categories");
  if (!actor) return <AdminAccessDenied />;
  return <CategoryManager categories={await listCategoriesAdmin(actor)} />;
}
