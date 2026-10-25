import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { OrderStatusBadge } from "@/components/shop/order-status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { listOrdersAdmin } from "@/server/services/order";
import { ORDER_STATUSES } from "@/validators/order";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.orders");
  return { title: t("title") };
}

type SearchParams = PageProps<"/admin/orders">["searchParams"];

export default function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const t = useTranslations("admin.orders");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <OrdersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function OrdersContent({ searchParams }: { searchParams: SearchParams }) {
  const actor = await getAdminViewer("/admin/orders");
  if (!actor) return <AdminAccessDenied />;
  const sp = await searchParams;
  const raw = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [page, t, tCommon, tStatus, format] = await Promise.all([
    listOrdersAdmin(actor, raw),
    getTranslations("admin.orders"),
    getTranslations("admin.common"),
    getTranslations("orderStatuses"),
    getFormatter(),
  ]);

  return (
    <>
      <form
        method="get"
        className="mb-4 grid gap-3 rounded-xl border bg-card p-4 shadow-card sm:grid-cols-[1fr_220px_auto]"
      >
        <div className="grid gap-1.5">
          <Label htmlFor="o-q">{tCommon("search")}</Label>
          <Input id="o-q" name="q" defaultValue={page.query.q ?? ""} placeholder={t("searchPlaceholder")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="o-status">{tCommon("status")}</Label>
          <NativeSelect id="o-status" name="status" defaultValue={page.query.status ?? ""}>
            <option value="">{t("allStatuses")}</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {tStatus(s)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit">{tCommon("filter")}</Button>
          <Button variant="ghost" asChild>
            <Link href="/admin/orders">{tCommon("clear")}</Link>
          </Button>
        </div>
      </form>

      {page.items.length === 0 ? (
        <EmptyState description={t("empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("orderNumber")}</TableHead>
                <TableHead>{t("customer")}</TableHead>
                <TableHead>{t("date")}</TableHead>
                <TableHead className="text-right">{t("items")}</TableHead>
                <TableHead className="text-right">{t("total")}</TableHead>
                <TableHead>{t("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-mono font-medium text-primary hover:underline"
                    >
                      {o.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell>{o.user.name}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {format.dateTime(o.placedAt, { dateStyle: "short", timeStyle: "short" })}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{o._count.items}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(o.total, o.currency)}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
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
        basePath="/admin/orders"
        searchParams={{ q: page.query.q, status: page.query.status }}
      />
    </>
  );
}
