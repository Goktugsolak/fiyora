import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { MapPinIcon, ShoppingCartIcon } from "lucide-react";
import { CheckoutForm, GuestCheckoutForm } from "@/components/shop/checkout-form";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { requireUserOrRedirect } from "@/server/auth/session";
import { listMyAddresses } from "@/server/services/address";
import { getMyCart } from "@/server/services/cart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.checkout");
  return { title: t("title"), robots: { index: false } };
}

export default function CheckoutPage() {
  const t = useTranslations("shop.checkout");
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead")}</p>
      <Suspense fallback={<Skeleton className="mt-6 h-96 w-full rounded-xl" />}>
        <CheckoutContent />
      </Suspense>
    </div>
  );
}

async function CheckoutContent() {
  const user = await requireUserOrRedirect("/checkout", { allowGuest: true });
  const actor = { userId: user.userId, role: user.role, isGuest: user.isGuest };
  const [cart, addresses, t, tCart] = await Promise.all([
    getMyCart(actor),
    // A guest (ADR-036) types the address into the form; saved addresses are for accounts.
    user.isGuest ? [] : listMyAddresses(actor),
    getTranslations("shop.checkout"),
    getTranslations("shop.cart"),
  ]);

  if (cart.lines.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        icon={<ShoppingCartIcon />}
        description={t("emptyCart")}
        action={
          <Button asChild>
            <Link href="/search">{tCart("browse")}</Link>
          </Button>
        }
      />
    );
  }
  if (cart.hasProblems) {
    return (
      <EmptyState
        className="mt-6"
        tone="error"
        description={t("fixCart")}
        action={
          <Button asChild>
            <Link href="/cart">{t("backToCart")}</Link>
          </Button>
        }
      />
    );
  }

  const totalLabel = formatMoney(cart.total, cart.currency);

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
      <div>
        {user.isGuest ? (
          <>
            <p className="mb-4 text-sm text-muted-foreground">
              {t("guestLead")}{" "}
              <span className="whitespace-nowrap">
                {t("guestLoginHint")}{" "}
                <Link href="/login?next=/checkout" className="font-medium text-primary hover:underline">
                  {t("guestLogin")}
                </Link>
              </span>
            </p>
            <GuestCheckoutForm totalLabel={totalLabel} />
          </>
        ) : addresses.length === 0 ? (
          <EmptyState
            icon={<MapPinIcon />}
            description={t("noAddress")}
            action={
              <Button asChild>
                <Link href="/addresses">{t("addAddress")}</Link>
              </Button>
            }
          />
        ) : (
          <>
            <CheckoutForm addresses={addresses} totalLabel={totalLabel} />
            <Button variant="link" asChild className="mt-2 px-0">
              <Link href="/addresses">{t("manageAddresses")}</Link>
            </Button>
          </>
        )}
      </div>

      <aside aria-labelledby="checkout-items" className="h-fit rounded-xl border bg-card p-4 shadow-card">
        <h2 id="checkout-items" className="font-semibold">
          {t("itemsTitle")}
        </h2>
        <ul className="mt-3 grid gap-3 text-sm">
          {cart.lines.map((l) => (
            <li key={l.id} className="flex justify-between gap-3">
              <span className="min-w-0">
                <span className="line-clamp-2 font-medium">{l.product.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {l.variant.name} · {l.seller} · ×{l.quantity}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{formatMoney(l.lineTotal, l.currency)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-2 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{tCart("subtotal")}</dt>
            <dd className="tabular-nums">{formatMoney(cart.subtotal, cart.currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{tCart("shipping")}</dt>
            <dd className="tabular-nums">{formatMoney(cart.shippingTotal, cart.currency)}</dd>
          </div>
          <div className="flex justify-between text-base font-bold">
            <dt>{tCart("total")}</dt>
            <dd className="tabular-nums">{totalLabel}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">{tCart("priceNote")}</p>
      </aside>
    </div>
  );
}
