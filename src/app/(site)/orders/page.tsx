import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { PackageIcon } from "lucide-react";
import { OrderStatusBadge } from "@/components/shop/order-status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { getActor, requireUserOrRedirect } from "@/server/auth/session";
import { listMyOrders } from "@/server/services/order";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.orders");
  return { title: t("title"), robots: { index: false } };
}

export default function OrdersPage() {
  const t = useTranslations("shop.orders");
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead")}</p>
      <Suspense fallback={<Skeleton className="mt-6 h-64 w-full rounded-xl" />}>
        <OrdersContent />
      </Suspense>
    </div>
  );
}

async function OrdersContent() {
  await requireUserOrRedirect("/orders", { allowGuest: true });
  const [orders, t, format] = await Promise.all([
    listMyOrders(await getActor()),
    getTranslations("shop.orders"),
    getFormatter(),
  ]);

  if (orders.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        icon={<PackageIcon />}
        description={t("empty")}
        action={
          <Button asChild>
            <Link href="/search">{t("browse")}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <ul className="mt-6 divide-y rounded-xl border bg-card shadow-card">
      {orders.map((o) => (
        <li key={o.id}>
          <Link
            href={`/orders/${o.id}`}
            className="flex flex-col gap-2 p-4 transition-colors hover:bg-accent/50 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="grid gap-0.5">
              <span className="font-mono text-sm font-semibold">{o.orderNumber}</span>
              <span className="text-xs text-muted-foreground">
                {format.dateTime(o.placedAt, { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                {t("items", { count: o._count.items })}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <OrderStatusBadge status={o.status} />
              <span className="font-bold tabular-nums">{formatMoney(o.total, o.currency)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
