import { Suspense } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SellerList } from "@/components/admin/seller-components";
import { listSellersAdmin } from "@/server/services/seller";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.sellers");
  return { title: t("title") };
}

export default function AdminSellersPage() {
  const t = useTranslations("admin.sellers");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <SellersContent />
      </Suspense>
    </>
  );
}

async function SellersContent() {
  const actor = await getAdminViewer("/admin/sellers");
  if (!actor) return <AdminAccessDenied />;
  return <SellerList sellers={await listSellersAdmin(actor)} />;
}
