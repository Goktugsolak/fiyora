import { Suspense } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { OrderStatusBadge } from "@/components/shop/order-status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { getAdminOverview } from "@/server/services/admin-overview";
import { getDashboard } from "@/server/services/reports";
import type { OrderStatusValue } from "@/validators/order";

export default function AdminHomePage() {
  const t = useTranslations("admin.overview");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <OverviewContent />
      </Suspense>
    </>
  );
}

type Tile = { key: string; label: string; value: string; hint?: string; href: string | null };

function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {tiles.map(({ key, label, value, hint, href }) => {
        const body = (
          <Card className="h-full shadow-card transition-shadow hover:shadow-raised">
            <CardContent>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
              {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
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

async function OverviewContent() {
  const actor = await getAdminViewer("/admin");
  if (!actor) return <AdminAccessDenied />;
  const [overview, dash, t, format] = await Promise.all([
    getAdminOverview(actor),
    getDashboard(actor),
    getTranslations("admin.overview"),
    getFormatter(),
  ]);
  const n = (v: number) => format.number(v);

  const activity: Tile[] = [
    {
      key: "today",
      label: t("todayOrders"),
      value: n(dash.today.orders),
      hint: formatMoney(dash.today.revenue),
      href: "/admin/orders",
    },
    {
      key: "week",
      label: t("weekOrders"),
      value: n(dash.last7.orders),
      hint: formatMoney(dash.last7.revenue),
      href: "/admin/reports",
    },
    {
      key: "payments",
      label: t("paymentSuccess"),
      value: dash.last7.paymentSuccessRate ? `%${dash.last7.paymentSuccessRate.replace(".", ",")}` : "—",
      hint: t("last7"),
      href: "/admin/reports",
    },
    {
      key: "reviews",
      label: t("pendingReviews"),
      value: n(dash.pendingReviews),
      href: "/admin/normalization",
    },
    {
      key: "stock",
      label: t("lowStock"),
      value: n(dash.lowStock),
      hint: t("outOfStock", { count: dash.outOfStock }),
      href: "/admin/inventory",
    },
  ];
  const catalog: Tile[] = [
    { key: "products", label: t("products"), value: n(overview.products), href: "/admin/products" },
    {
      key: "publishedProducts",
      label: t("publishedProducts"),
      value: n(overview.publishedProducts),
      href: "/admin/products?status=PUBLISHED",
    },
    { key: "sellers", label: t("sellers"), value: n(overview.sellers), href: "/admin/sellers" },
    {
      key: "activeListings",
      label: t("activeListings"),
      value: n(overview.activeListings),
      href: "/admin/sellers",
    },
    { key: "categories", label: t("categories"), value: n(overview.categories), href: "/admin/categories" },
    { key: "brands", label: t("brands"), value: n(overview.brands), href: "/admin/brands" },
    { key: "users", label: t("users"), value: n(overview.users), href: "/admin/users" },
  ];

  return (
    <div className="grid gap-8">
      <section aria-labelledby="ov-activity" className="grid gap-3">
        <h2 id="ov-activity" className="text-lg font-semibold">
          {t("activityTitle")}
        </h2>
        <Tiles tiles={activity} />
      </section>
      <AdminSection title={t("recentOrders")}>
        {dash.recentOrders.length === 0 ? (
          <EmptyState description={t("noOrders")} />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("orderNumber")}</TableHead>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead className="text-right">{t("total")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dash.recentOrders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="font-mono font-medium text-primary hover:underline"
                      >
                        {o.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                      {format.dateTime(o.placedAt, { dateStyle: "short", timeStyle: "short" })}
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={o.status as OrderStatusValue} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(o.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AdminSection>
      <section aria-labelledby="ov-catalog" className="grid gap-3">
        <h2 id="ov-catalog" className="text-lg font-semibold">
          {t("catalogTitle")}
        </h2>
        <Tiles tiles={catalog} />
      </section>
    </div>
  );
}
