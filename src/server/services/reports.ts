import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { toCsv } from "@/lib/csv";
import { percentChange, sumMoney, toMoney } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { recordAudit } from "@/server/services/audit";
import { addDays, todayInIstanbul, type ReportKind, type ReportRange } from "@/validators/reports";

// Admin dashboard and reports (Phase 9). All figures are computed from the database at request
// time; money stays numeric(12,2) text / Decimal. Days are calendar days in Europe/Istanbul.
// "Revenue" = totals of orders that were paid and not cancelled (PAID, PREPARING, SHIPPED,
// DELIVERED); cancelled and failed-payment orders are reported separately.

const PAID = Prisma.sql`('PAID','PREPARING','SHIPPED','DELIVERED')`;

/** [start, end) of the range as timestamptz expressions (Istanbul midnight). */
const bounds = (r: ReportRange) => ({
  start: Prisma.sql`((${r.from}::date)::timestamp AT TIME ZONE 'Europe/Istanbul')`,
  end: Prisma.sql`((${r.to}::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul')`,
});

export type OrdersReport = {
  byStatus: { status: string; count: number; total: string }[];
  paidCount: number;
  revenue: string;
  averageOrder: string | null;
  daily: { day: string; orders: number; revenue: string }[];
};

async function ordersReport(r: ReportRange): Promise<OrdersReport> {
  const db = getDb();
  const { start, end } = bounds(r);
  const [byStatus, daily] = await Promise.all([
    db.$queryRaw<{ status: string; count: number; total: string }[]>`
      SELECT status::text AS status, count(*)::int AS count, coalesce(sum(total), 0)::text AS total
      FROM customer_order WHERE placed_at >= ${start} AND placed_at < ${end}
      GROUP BY status ORDER BY status`,
    db.$queryRaw<{ day: string; orders: number; revenue: string }[]>`
      SELECT to_char(d, 'YYYY-MM-DD') AS day, count(o.id)::int AS orders, coalesce(sum(o.total), 0)::text AS revenue
      FROM generate_series(${r.from}::date, ${r.to}::date, interval '1 day') AS d
      LEFT JOIN customer_order o
        ON (o.placed_at AT TIME ZONE 'Europe/Istanbul')::date = d::date AND o.status::text IN ${PAID}
      GROUP BY d ORDER BY d`,
  ]);
  const paid = byStatus.filter((s) => ["PAID", "PREPARING", "SHIPPED", "DELIVERED"].includes(s.status));
  const paidCount = paid.reduce((n, s) => n + s.count, 0);
  const revenue = sumMoney(paid.map((s) => s.total));
  return {
    byStatus,
    paidCount,
    revenue: revenue.toFixed(2),
    averageOrder: paidCount ? revenue.dividedBy(paidCount).toDecimalPlaces(2).toFixed(2) : null,
    daily,
  };
}

export type CategoryReportRow = { name: string; products: number; units: number; revenue: string };

async function categoriesReport(r: ReportRange): Promise<CategoryReportRow[]> {
  const { start, end } = bounds(r);
  return getDb().$queryRaw<CategoryReportRow[]>`
    SELECT c.name,
      (SELECT count(*) FROM product p WHERE p.category_id = c.id AND p.status = 'PUBLISHED')::int AS products,
      coalesce(s.units, 0)::int AS units,
      coalesce(s.revenue, 0)::text AS revenue
    FROM category c
    LEFT JOIN (
      SELECT p.category_id, sum(oi.quantity) AS units, sum(oi.line_total) AS revenue
      FROM order_item oi
      JOIN customer_order o ON o.id = oi.order_id
      JOIN seller_listing l ON l.id = oi.listing_id
      JOIN product_variant v ON v.id = l.variant_id
      JOIN product p ON p.id = v.product_id
      WHERE o.status::text IN ${PAID} AND o.placed_at >= ${start} AND o.placed_at < ${end}
      GROUP BY p.category_id
    ) s ON s.category_id = c.id
    ORDER BY c.sort_order, c.name`;
}

export type StockReport = {
  activeListings: number;
  units: number;
  outOfStock: number;
  lowStock: number;
  movements: { reason: string; count: number; delta: number }[];
};

async function stockReport(r: ReportRange): Promise<StockReport> {
  const db = getDb();
  const { start, end } = bounds(r);
  const [[summary], movements] = await Promise.all([
    db.$queryRaw<Omit<StockReport, "movements">[]>`
      SELECT count(*)::int AS "activeListings",
        coalesce(sum(i.quantity), 0)::int AS units,
        count(*) FILTER (WHERE i.quantity = 0)::int AS "outOfStock",
        count(*) FILTER (WHERE i.quantity > 0 AND i.quantity <= i.low_stock_threshold)::int AS "lowStock"
      FROM seller_listing l JOIN inventory i ON i.listing_id = l.id
      WHERE l.status = 'ACTIVE'`,
    db.$queryRaw<{ reason: string; count: number; delta: number }[]>`
      SELECT reason::text AS reason, count(*)::int AS count, coalesce(sum(delta), 0)::int AS delta
      FROM inventory_movement WHERE created_at >= ${start} AND created_at < ${end}
      GROUP BY reason ORDER BY reason`,
  ]);
  return { ...summary!, movements };
}

export type PriceReport = {
  changes: number;
  increases: number;
  decreases: number;
  /** Mean percentage change of the changes in the range (one decimal), null without changes. */
  averageChangePercent: string | null;
  biggestDrops: { product: string; seller: string; from: string; to: string; percent: string; at: string }[];
};

async function pricesReport(r: ReportRange): Promise<PriceReport> {
  const { start, end } = bounds(r);
  const rows = await getDb().$queryRaw<
    { product: string; seller: string; previous: string; price: string; at: Date }[]
  >`
    SELECT p.name AS product, s.name AS seller, ph.previous_price::text AS previous, ph.price::text AS price,
      ph.changed_at AS at
    FROM price_history ph
    JOIN seller_listing l ON l.id = ph.listing_id
    JOIN seller s ON s.id = l.seller_id
    JOIN product_variant v ON v.id = l.variant_id
    JOIN product p ON p.id = v.product_id
    WHERE ph.previous_price IS NOT NULL AND ph.changed_at >= ${start} AND ph.changed_at < ${end}`;
  const withPct = rows.map((row) => ({ ...row, pct: percentChange(row.previous, row.price) }));
  const valid = withPct.filter((x) => x.pct !== null);
  const avg = valid.length ? sumMoney(valid.map((x) => x.pct!)).dividedBy(valid.length) : null;
  return {
    changes: rows.length,
    increases: rows.filter((x) => toMoney(x.price).greaterThan(x.previous)).length,
    decreases: rows.filter((x) => toMoney(x.price).lessThan(x.previous)).length,
    averageChangePercent: avg ? avg.toDecimalPlaces(1).toFixed(1) : null,
    biggestDrops: valid
      .filter((x) => x.pct!.isNegative())
      .sort((a, b) => a.pct!.comparedTo(b.pct!))
      .slice(0, 5)
      .map((x) => ({
        product: x.product,
        seller: x.seller,
        from: x.previous,
        to: x.price,
        percent: x.pct!.toFixed(1),
        at: x.at.toISOString(),
      })),
  };
}

export type PaymentsReport = {
  byStatus: { status: string; count: number; amount: string }[];
  successRate: string | null;
};

async function paymentsReport(r: ReportRange): Promise<PaymentsReport> {
  const { start, end } = bounds(r);
  const byStatus = await getDb().$queryRaw<{ status: string; count: number; amount: string }[]>`
    SELECT status::text AS status, count(*)::int AS count, coalesce(sum(amount), 0)::text AS amount
    FROM payment WHERE created_at >= ${start} AND created_at < ${end}
    GROUP BY status ORDER BY status`;
  const total = byStatus.reduce((n, s) => n + s.count, 0);
  const ok = byStatus.find((s) => s.status === "SUCCESS")?.count ?? 0;
  return {
    byStatus,
    successRate: total ? toMoney(ok).times(100).dividedBy(total).toDecimalPlaces(1).toFixed(1) : null,
  };
}

export type ReportBundle = {
  range: ReportRange;
  orders: OrdersReport;
  categories: CategoryReportRow[];
  stock: StockReport;
  prices: PriceReport;
  payments: PaymentsReport;
  newUsers: number;
};

export async function getReports(actor: Actor | null, range: ReportRange): Promise<ReportBundle> {
  await requireAdmin(actor, "report.view");
  const { start, end } = bounds(range);
  const [orders, categories, stock, prices, payments, [users]] = await Promise.all([
    ordersReport(range),
    categoriesReport(range),
    stockReport(range),
    pricesReport(range),
    paymentsReport(range),
    getDb().$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "user" WHERE created_at >= ${start} AND created_at < ${end}`,
  ]);
  return { range, orders, categories, stock, prices, payments, newUsers: users!.n };
}

/** CSV for one report. Contains no personal data (no names, e-mails or addresses of customers). */
export async function buildReportCsv(actor: Actor | null, kind: ReportKind, range: ReportRange) {
  const admin = await requireAdmin(actor, "report.export");
  let csv: string;
  switch (kind) {
    case "orders": {
      const r = await ordersReport(range);
      csv = toCsv(
        ["day", "paid_orders", "revenue_try"],
        r.daily.map((d) => [d.day, d.orders, d.revenue]),
      );
      break;
    }
    case "categories": {
      const rows = await categoriesReport(range);
      csv = toCsv(
        ["category", "published_products", "units_sold", "revenue_try"],
        rows.map((c) => [c.name, c.products, c.units, c.revenue]),
      );
      break;
    }
    case "stock": {
      const r = await stockReport(range);
      csv = toCsv(
        ["reason", "movements", "net_quantity"],
        r.movements.map((m) => [m.reason, m.count, m.delta]),
      );
      break;
    }
    case "prices": {
      const r = await pricesReport(range);
      csv = toCsv(
        ["product", "seller", "previous_price", "new_price", "change_percent", "changed_at"],
        r.biggestDrops.map((d) => [d.product, d.seller, d.from, d.to, d.percent, d.at]),
      );
      break;
    }
    case "payments": {
      const r = await paymentsReport(range);
      csv = toCsv(
        ["status", "count", "amount_try"],
        r.byStatus.map((p) => [p.status, p.count, p.amount]),
      );
      break;
    }
  }
  await recordAudit({
    actorId: admin.userId,
    action: "report.export",
    entityType: "report",
    entityId: kind,
    metadata: { from: range.from, to: range.to },
  });
  return { filename: `smartmarket-${kind}-${range.from}_${range.to}.csv`, csv };
}

export type Dashboard = {
  today: { orders: number; revenue: string };
  last7: { orders: number; revenue: string; paymentSuccessRate: string | null };
  pendingReviews: number;
  lowStock: number;
  outOfStock: number;
  recentOrders: { id: string; orderNumber: string; status: string; total: string; placedAt: Date }[];
};

export async function getDashboard(actor: Actor | null): Promise<Dashboard> {
  await requireAdmin(actor, "admin.dashboard");
  const db = getDb();
  const today = todayInIstanbul();
  const [todayOrders, week, payments, stock, pendingReviews, recent] = await Promise.all([
    ordersReport({ from: today, to: today }),
    ordersReport({ from: addDays(today, -6), to: today }),
    paymentsReport({ from: addDays(today, -6), to: today }),
    stockReport({ from: today, to: today }),
    db.normalizationResult.count({ where: { status: "NEEDS_REVIEW" } }),
    db.order.findMany({
      orderBy: { placedAt: "desc" },
      take: 5,
      select: { id: true, orderNumber: true, status: true, total: true, placedAt: true },
    }),
  ]);
  return {
    today: { orders: todayOrders.paidCount, revenue: todayOrders.revenue },
    last7: { orders: week.paidCount, revenue: week.revenue, paymentSuccessRate: payments.successRate },
    pendingReviews,
    lowStock: stock.lowStock,
    outOfStock: stock.outOfStock,
    recentOrders: recent.map((o) => ({ ...o, total: o.total.toFixed(2) })),
  };
}
