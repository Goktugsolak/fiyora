import { Suspense } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { BrandManager } from "@/components/admin/brand-manager";
import { AdminPageHeader } from "@/components/admin/page-header";
import { listBrandsAdmin } from "@/server/services/brand";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.brands");
  return { title: t("title") };
}

export default function AdminBrandsPage() {
  const t = useTranslations("admin.brands");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <BrandsContent />
      </Suspense>
    </>
  );
}

async function BrandsContent() {
  const actor = await getAdminViewer("/admin/brands");
  if (!actor) return <AdminAccessDenied />;
  return <BrandManager brands={await listBrandsAdmin(actor)} />;
}
