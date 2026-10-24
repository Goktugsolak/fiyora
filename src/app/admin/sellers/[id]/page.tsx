import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, StoreIcon } from "lucide-react";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { SellerForm, SellerListings, SellerMembers } from "@/components/admin/seller-components";
import { SellerStatusBadge } from "@/components/admin/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NotFoundError } from "@/server/errors";
import { listVariantsForNewListing } from "@/server/services/listing";
import { getSellerAdmin } from "@/server/services/seller";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.sellers");
  return { title: t("detailTitle") };
}

type Params = PageProps<"/admin/sellers/[id]">["params"];

export default function AdminSellerPage({ params }: PageProps<"/admin/sellers/[id]">) {
  const t = useTranslations("admin.sellers");
  return (
    <>
      <Link
        href="/admin/sellers"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("backToList")}
      </Link>
      <Suspense fallback={<AdminPageSkeleton />}>
        <SellerContent params={params} />
      </Suspense>
    </>
  );
}

async function SellerContent({ params }: { params: Params }) {
  const actor = await getAdminViewer("/admin/sellers");
  if (!actor) return <AdminAccessDenied />;
  const [{ id }, t] = await Promise.all([params, getTranslations("admin.sellers")]);

  let seller: Awaited<ReturnType<typeof getSellerAdmin>>;
  try {
    seller = await getSellerAdmin(actor, id);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return <EmptyState tone="error" icon={<StoreIcon />} description={t("notFound")} />;
    }
    throw error;
  }
  const variants = await listVariantsForNewListing(actor, id);

  const listings = seller.listings.map((l) => ({
    id: l.id,
    productId: l.variant.product.id,
    productName: l.variant.product.name,
    variantName: l.variant.name,
    sku: l.variant.sku,
    sellerSku: l.sellerSku,
    price: l.price.toFixed(2),
    currency: l.currency,
    status: l.status,
    stock: l.inventory?.quantity ?? 0,
    lowStockThreshold: l.inventory?.lowStockThreshold ?? 0,
    lowStock: (l.inventory?.quantity ?? 0) <= (l.inventory?.lowStockThreshold ?? 0),
  }));

  return (
    <>
      <AdminPageHeader
        title={seller.name}
        description={seller.contactEmail}
        actions={<SellerStatusBadge status={seller.status} />}
      />
      <div className="grid gap-6">
        <AdminSection title={t("edit")}>
          <SellerForm
            seller={{
              id: seller.id,
              name: seller.name,
              slug: seller.slug,
              contactEmail: seller.contactEmail,
              taxNumber: seller.taxNumber ?? "",
              status: seller.status,
            }}
          />
        </AdminSection>
        <AdminSection title={t("membersTitle")} description={t("membersLead")}>
          <SellerMembers sellerId={seller.id} members={seller.members} />
        </AdminSection>
        <AdminSection title={t("listingsTitle")} description={t("priceStockNote")}>
          <SellerListings
            sellerId={seller.id}
            sellerActive={seller.status === "ACTIVE"}
            listings={listings}
            variants={variants.map((v) => ({ id: v.id, label: `${v.product.name} · ${v.name} (${v.sku})` }))}
          />
        </AdminSection>
      </div>
    </>
  );
}
