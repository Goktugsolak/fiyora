import { Suspense } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getAdminOverview } from "@/server/services/admin-overview";

export default function AdminHomePage() {
  const t = useTranslations("admin.overview");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <OverviewCards />
      </Suspense>
    </>
  );
}

async function OverviewCards() {
  const actor = await getAdminViewer("/admin");
  if (!actor) return <AdminAccessDenied />;
  const [overview, t] = await Promise.all([getAdminOverview(actor), getTranslations("admin.overview")]);

  const cards = [
    { key: "products", value: overview.products, href: "/admin/products" },
    { key: "publishedProducts", value: overview.publishedProducts, href: "/admin/products?status=PUBLISHED" },
    { key: "sellers", value: overview.sellers, href: "/admin/sellers" },
    { key: "activeListings", value: overview.activeListings, href: "/admin/sellers" },
    { key: "categories", value: overview.categories, href: "/admin/categories" },
    { key: "brands", value: overview.brands, href: "/admin/brands" },
    { key: "users", value: overview.users, href: null },
  ] as const;

  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {cards.map(({ key, value, href }) => {
        const body = (
          <Card className="h-full shadow-card transition-shadow hover:shadow-raised">
            <CardContent>
              <p className="text-sm text-muted-foreground">{t(key)}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{value.toLocaleString("tr-TR")}</p>
            </CardContent>
          </Card>
        );
        return (
          <li key={key}>
            {href ? (
              <Link
                href={href}
                className="block h-full rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
