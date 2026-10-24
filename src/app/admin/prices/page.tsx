import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, percentChange } from "@/lib/money";
import { listRecentPriceChanges } from "@/server/services/price-history";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.prices");
  return { title: t("title") };
}

export default function AdminPricesPage({ searchParams }: PageProps<"/admin/prices">) {
  const t = useTranslations("admin.prices");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <PricesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PricesContent({ searchParams }: { searchParams: PageProps<"/admin/prices">["searchParams"] }) {
  const actor = await getAdminViewer("/admin/prices");
  if (!actor) return <AdminAccessDenied />;
  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [page, t, format] = await Promise.all([
    listRecentPriceChanges(actor, flat),
    getTranslations("admin.prices"),
    getFormatter(),
  ]);

  if (page.items.length === 0) return <EmptyState description={t("empty")} />;

  return (
    <>
      <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("date")}</TableHead>
              <TableHead>{t("product")}</TableHead>
              <TableHead>{t("seller")}</TableHead>
              <TableHead className="text-right">{t("previous")}</TableHead>
              <TableHead className="text-right">{t("price")}</TableHead>
              <TableHead className="text-right">{t("change")}</TableHead>
              <TableHead>{t("source")}</TableHead>
              <TableHead>{t("by")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((h) => {
              const pct = h.previousPrice
                ? percentChange(h.previousPrice.toFixed(2), h.price.toFixed(2))
                : null;
              return (
                <TableRow key={h.id}>
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {format.dateTime(h.changedAt, { dateStyle: "short", timeStyle: "short" })}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/products/${h.listing.variant.product.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {h.listing.variant.product.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{h.listing.variant.name}</p>
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/sellers/${h.listing.seller.id}`} className="hover:underline">
                      {h.listing.seller.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {h.previousPrice ? formatMoney(h.previousPrice.toFixed(2), h.currency) : "—"}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(h.price.toFixed(2), h.currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {pct === null ? (
                      "—"
                    ) : (
                      <Badge variant={pct.isNegative() ? "success" : pct.isZero() ? "outline" : "warning"}>
                        {`${pct.isPositive() && !pct.isZero() ? "+" : ""}${pct.toFixed(1).replace(".", ",")}%`}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{t(`sources.${h.source}`)}</TableCell>
                  <TableCell className="text-sm">{h.changedBy?.name ?? "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <Pagination
        page={page.page}
        pageCount={page.pageCount}
        total={page.total}
        searchParams={flat}
        basePath="/admin/prices"
      />
    </>
  );
}
