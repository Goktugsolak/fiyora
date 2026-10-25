import type * as React from "react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { OrderStatusBadge } from "@/components/shop/order-status-badge";
import { FormAlert } from "@/components/forms/form-alert";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import type { OrderDetail } from "@/server/services/order";

/** Order body shared by the customer and admin detail pages. Everything shown is a snapshot. */
export async function OrderDetailView({
  order,
  linkProducts,
  aside,
}: {
  order: OrderDetail;
  /** Customer view links lines to the product page (by snapshot slug; it may no longer exist). */
  linkProducts: boolean;
  aside?: React.ReactNode;
}) {
  const [t, tPay, format] = await Promise.all([
    getTranslations("shop.orders"),
    getTranslations("paymentStatuses"),
    getFormatter(),
  ]);
  const a = order.shippingAddress;
  const date = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="grid content-start gap-6">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <OrderStatusBadge status={order.status} />
          <span>{t("placedAt", { date: date(order.placedAt) })}</span>
          {order.paidAt ? <span>{t("paidAt", { date: date(order.paidAt) })}</span> : null}
          {order.cancelledAt ? <span>{t("cancelledAt", { date: date(order.cancelledAt) })}</span> : null}
        </div>
        {order.status === "PAYMENT_FAILED" ? <FormAlert tone="error">{t("failedHint")}</FormAlert> : null}

        <section aria-labelledby="order-items">
          <h2 id="order-items" className="font-semibold">
            {t("itemsTitle")}
          </h2>
          <ul className="mt-3 divide-y rounded-xl border bg-card shadow-card">
            {order.items.map((i) => (
              <li
                key={i.id}
                className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground uppercase">{i.brandName}</p>
                  {linkProducts ? (
                    <Link href={`/products/${i.productSlug}`} className="font-semibold hover:text-primary">
                      {i.productName}
                    </Link>
                  ) : (
                    <p className="font-semibold">{i.productName}</p>
                  )}
                  <p className="text-sm text-muted-foreground">{i.variantName}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("seller", { seller: i.sellerName })} · {t("sku", { sku: i.sku })}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold tabular-nums">{formatMoney(i.lineTotal, order.currency)}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {t("quantity", { count: i.quantity, price: formatMoney(i.unitPrice, order.currency) })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">{t("snapshotNote")}</p>
        </section>

        <section aria-labelledby="order-payments">
          <h2 id="order-payments" className="font-semibold">
            {t("payments")}
          </h2>
          <ul className="mt-3 divide-y rounded-xl border bg-card text-sm shadow-card">
            {order.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="flex items-center gap-2">
                  <Badge variant={p.status === "SUCCESS" ? "success" : "destructive"}>{tPay(p.status)}</Badge>
                  <span className="text-muted-foreground">{t("paymentDemo")}</span>
                  {p.failureReason ? (
                    <span className="text-muted-foreground">
                      ·{" "}
                      {p.failureReason === "INSUFFICIENT_FUNDS_SIMULATED"
                        ? t("failureReasons.INSUFFICIENT_FUNDS_SIMULATED")
                        : p.failureReason}
                    </span>
                  ) : null}
                </span>
                <span className="tabular-nums">
                  {formatMoney(p.amount, order.currency)} · {date(p.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside className="grid h-fit gap-4">
        {aside}
        <section aria-labelledby="order-totals" className="rounded-xl border bg-card p-4 shadow-card">
          <h2 id="order-totals" className="sr-only">
            {t("total")}
          </h2>
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t("subtotal")}</dt>
              <dd className="tabular-nums">{formatMoney(order.subtotal, order.currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t("shipping")}</dt>
              <dd className="tabular-nums">{formatMoney(order.shippingTotal, order.currency)}</dd>
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-bold">
              <dt>{t("total")}</dt>
              <dd className="tabular-nums">{formatMoney(order.total, order.currency)}</dd>
            </div>
          </dl>
        </section>
        <section
          aria-labelledby="order-address"
          className="rounded-xl border bg-card p-4 text-sm shadow-card"
        >
          <h2 id="order-address" className="font-semibold">
            {t("address")}
          </h2>
          <address className="mt-2 grid gap-0.5 not-italic">
            <span className="font-medium">{a.title}</span>
            <span>{a.fullName}</span>
            <span className="text-muted-foreground">{a.line}</span>
            <span className="text-muted-foreground">
              {[a.neighborhood, a.district, a.city, a.postalCode].filter(Boolean).join(", ")}
            </span>
            <span className="text-muted-foreground">{a.phone}</span>
          </address>
        </section>
      </aside>
    </div>
  );
}
