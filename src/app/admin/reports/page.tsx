import { Suspense } from "react";
import type * as React from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { DownloadIcon } from "lucide-react";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { DailyBarChart } from "@/components/admin/daily-bar-chart";
import { AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { OrderStatusBadge } from "@/components/shop/order-status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { getReports } from "@/server/services/reports";
import type { OrderStatusValue } from "@/validators/order";
import { parseReportRange, type ReportKind, type ReportRange } from "@/validators/reports";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.reports");
  return { title: t("title") };
}

type SearchParams = PageProps<"/admin/reports">["searchParams"];

export default function AdminReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const t = useTranslations("admin.reports");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <ReportsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-surface p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function CsvLink({ kind, range, label }: { kind: ReportKind; range: ReportRange; label: string }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <a href={`/admin/reports/export?kind=${kind}&from=${range.from}&to=${range.to}`} download>
        <DownloadIcon aria-hidden="true" />
        {label}
      </a>
    </Button>
  );
}

async function ReportsContent({ searchParams }: { searchParams: SearchParams }) {
  const actor = await getAdminViewer("/admin/reports");
  if (!actor) return <AdminAccessDenied />;
  const sp = await searchParams;
  const range = parseReportRange({ from: sp.from, to: sp.to });
  const [r, t, tReason, tPay, format] = await Promise.all([
    getReports(actor, range),
    getTranslations("admin.reports"),
    getTranslations("listing.reasons"),
    getTranslations("paymentStatuses"),
    getFormatter(),
  ]);
  const n = (v: number) => format.number(v);
  const csv = t("csv");

  return (
    <div className="grid gap-6">
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-card">
        <div className="grid gap-1.5">
          <Label htmlFor="r-from">{t("from")}</Label>
          <Input id="r-from" type="date" name="from" defaultValue={range.from} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="r-to">{t("to")}</Label>
          <Input id="r-to" type="date" name="to" defaultValue={range.to} />
        </div>
        <Button type="submit">{t("apply")}</Button>
        <p className="text-xs text-muted-foreground">{t("rangeNote")}</p>
      </form>

      <AdminSection
        title={t("orders.title")}
        description={t("orders.lead")}
        actions={<CsvLink kind="orders" range={range} label={csv} />}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t("orders.paidCount")} value={n(r.orders.paidCount)} />
          <Stat label={t("orders.revenue")} value={formatMoney(r.orders.revenue)} />
          <Stat
            label={t("orders.average")}
            value={r.orders.averageOrder ? formatMoney(r.orders.averageOrder) : t("none")}
          />
          <Stat label={t("newUsers")} value={n(r.newUsers)} />
        </div>
        {r.orders.byStatus.length === 0 ? (
          <EmptyState className="mt-4" description={t("orders.empty")} />
        ) : (
          <>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-semibold">{t("orders.dailyCount")}</h3>
                <DailyBarChart
                  data={r.orders.daily.map((d) => ({ day: d.day, value: d.orders }))}
                  kind="count"
                  label={t("orders.dailyCount")}
                />
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">{t("orders.dailyRevenue")}</h3>
                <DailyBarChart
                  data={r.orders.daily.map((d) => ({ day: d.day, value: d.revenue }))}
                  kind="money"
                  label={t("orders.dailyRevenue")}
                />
              </div>
            </div>
            <div className="mt-4 overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("orders.status")}</TableHead>
                    <TableHead className="text-right">{t("orders.count")}</TableHead>
                    <TableHead className="text-right">{t("orders.total")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.orders.byStatus.map((s) => (
                    <TableRow key={s.status}>
                      <TableCell>
                        <OrderStatusBadge status={s.status as OrderStatusValue} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{n(s.count)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(s.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground">{t("orders.tableView")}</summary>
              <div className="mt-2 max-h-72 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("day")}</TableHead>
                      <TableHead className="text-right">{t("orders.paidCount")}</TableHead>
                      <TableHead className="text-right">{t("orders.revenue")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {r.orders.daily.map((d) => (
                      <TableRow key={d.day}>
                        <TableCell className="tabular-nums">{d.day}</TableCell>
                        <TableCell className="text-right tabular-nums">{n(d.orders)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(d.revenue)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </details>
          </>
        )}
      </AdminSection>

      <AdminSection
        title={t("categories.title")}
        description={t("categories.lead")}
        actions={<CsvLink kind="categories" range={range} label={csv} />}
      >
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("categories.category")}</TableHead>
                <TableHead className="text-right">{t("categories.products")}</TableHead>
                <TableHead className="text-right">{t("categories.units")}</TableHead>
                <TableHead className="text-right">{t("categories.revenue")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.categories.map((c) => (
                <TableRow key={c.name}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{n(c.products)}</TableCell>
                  <TableCell className="text-right tabular-nums">{n(c.units)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(c.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </AdminSection>

      <AdminSection
        title={t("stock.title")}
        description={t("stock.lead")}
        actions={<CsvLink kind="stock" range={range} label={csv} />}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t("stock.activeListings")} value={n(r.stock.activeListings)} />
          <Stat label={t("stock.units")} value={n(r.stock.units)} />
          <Stat label={t("stock.lowStock")} value={n(r.stock.lowStock)} />
          <Stat label={t("stock.outOfStock")} value={n(r.stock.outOfStock)} />
        </div>
        {r.stock.movements.length === 0 ? (
          <EmptyState className="mt-4" description={t("stock.empty")} />
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("stock.reason")}</TableHead>
                  <TableHead className="text-right">{t("stock.movements")}</TableHead>
                  <TableHead className="text-right">{t("stock.net")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.stock.movements.map((m) => (
                  <TableRow key={m.reason}>
                    <TableCell>{tReason(m.reason as Parameters<typeof tReason>[0])}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(m.count)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {m.delta > 0 ? `+${n(m.delta)}` : n(m.delta)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AdminSection>

      <AdminSection
        title={t("prices.title")}
        description={t("prices.lead")}
        actions={<CsvLink kind="prices" range={range} label={csv} />}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t("prices.changes")} value={n(r.prices.changes)} />
          <Stat label={t("prices.increases")} value={n(r.prices.increases)} />
          <Stat label={t("prices.decreases")} value={n(r.prices.decreases)} />
          <Stat
            label={t("prices.average")}
            value={
              r.prices.averageChangePercent
                ? `%${r.prices.averageChangePercent.replace(".", ",")}`
                : t("none")
            }
          />
        </div>
        {r.prices.biggestDrops.length === 0 ? (
          <EmptyState className="mt-4" description={t("prices.empty")} />
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("prices.product")}</TableHead>
                  <TableHead>{t("prices.seller")}</TableHead>
                  <TableHead className="text-right">{t("prices.from")}</TableHead>
                  <TableHead className="text-right">{t("prices.to")}</TableHead>
                  <TableHead className="text-right">{t("prices.percent")}</TableHead>
                  <TableHead>{t("day")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.prices.biggestDrops.map((d, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{d.product}</TableCell>
                    <TableCell>{d.seller}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(d.from)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(d.to)}</TableCell>
                    <TableCell className="text-right tabular-nums">%{d.percent.replace(".", ",")}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                      {format.dateTime(new Date(d.at), { dateStyle: "short" })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AdminSection>

      <AdminSection
        title={t("payments.title")}
        description={t("payments.lead")}
        actions={<CsvLink kind="payments" range={range} label={csv} />}
      >
        {r.payments.byStatus.length === 0 ? (
          <EmptyState description={t("payments.empty")} />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {r.payments.byStatus.map((p) => (
              <Stat
                key={p.status}
                label={tPay(p.status as "SUCCESS" | "FAILED")}
                value={`${n(p.count)} · ${formatMoney(p.amount)}`}
              />
            ))}
            <Stat
              label={t("payments.successRate")}
              value={r.payments.successRate ? `%${r.payments.successRate.replace(".", ",")}` : t("none")}
            />
          </div>
        )}
      </AdminSection>
    </div>
  );
}
