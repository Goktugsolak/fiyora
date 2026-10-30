import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AlertTriangleIcon, ShoppingCartIcon } from "lucide-react";
import { CartLineControls } from "@/components/shop/cart-actions";
import { ProductImage } from "@/components/shop/product-image";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { getActor } from "@/server/auth/session";
import { getMyCart, type CartLine } from "@/server/services/cart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.cart");
  return { title: t("title"), robots: { index: false } };
}

export default function CartPage() {
  const t = useTranslations("shop.cart");
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead")}</p>
      <Suspense fallback={<CartSkeleton />}>
        <CartContent />
      </Suspense>
    </div>
  );
}

async function CartContent() {
  // Visitors without any session see an empty cart: the first "Sepete ekle" starts a guest
  // session (ADR-036), so there is nothing to sign in for yet.
  const actor = await getActor();
  const [cart, t] = await Promise.all([actor ? getMyCart(actor) : null, getTranslations("shop.cart")]);

  if (!cart || cart.lines.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        icon={<ShoppingCartIcon />}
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
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="grid gap-3">
        {cart.hasProblems ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"
          >
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t("hasProblems")}
          </p>
        ) : null}
        <ul className="divide-y rounded-xl border bg-card shadow-card">
          {cart.lines.map((line) => (
            <CartLineRow key={line.id} line={line} />
          ))}
        </ul>
      </div>

      <aside
        aria-labelledby="cart-summary"
        className="h-fit rounded-xl border bg-card p-4 shadow-card lg:sticky lg:top-40"
      >
        <h2 id="cart-summary" className="font-semibold">
          {t("summary")}
        </h2>
        <dl className="mt-3 grid gap-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              {t("subtotal")} ({t("itemCount", { count: cart.itemCount })})
            </dt>
            <dd className="tabular-nums">{formatMoney(cart.subtotal, cart.currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t("shipping")}</dt>
            <dd className="tabular-nums">{formatMoney(cart.shippingTotal, cart.currency)}</dd>
          </div>
          <div className="flex justify-between border-t pt-2 text-base font-bold">
            <dt>{t("total")}</dt>
            <dd className="tabular-nums">{formatMoney(cart.total, cart.currency)}</dd>
          </div>
        </dl>
        {cart.hasProblems ? (
          <Button className="mt-4 w-full" disabled>
            {t("checkout")}
          </Button>
        ) : (
          <Button className="mt-4 w-full" asChild>
            <Link href="/checkout">{t("checkout")}</Link>
          </Button>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{t("priceNote")}</p>
      </aside>
    </div>
  );
}

async function CartLineRow({ line }: { line: CartLine }) {
  const t = await getTranslations("shop.cart");
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <ProductImage
        src={line.image?.url ?? "/placeholders/product.svg"}
        alt=""
        isPlaceholder={line.image?.isPlaceholder ?? true}
        placeholderLabel={t("placeholder")}
        className="aspect-square w-20 shrink-0 rounded-lg border"
      />
      <div className="min-w-0 flex-1">
        <Link
          href={`/products/${line.product.slug}?v=${encodeURIComponent(line.variant.sku)}`}
          className="font-semibold hover:text-primary"
        >
          {line.product.name}
        </Link>
        <p className="text-sm text-muted-foreground">{line.variant.name}</p>
        <p className="text-xs text-muted-foreground">{t("seller", { seller: line.seller })}</p>
        {line.problem ? (
          <p className="mt-1 text-sm font-medium text-destructive">
            {t(`problems.${line.problem}`, { count: line.available })}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
        <div className="text-right">
          <p className="font-bold tabular-nums">{formatMoney(line.lineTotal, line.currency)}</p>
          {line.quantity > 1 ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              {t("unitPrice")}: {formatMoney(line.unitPrice, line.currency)}
            </p>
          ) : null}
        </div>
        <CartLineControls itemId={line.id} quantity={line.quantity} />
      </div>
    </li>
  );
}

function CartSkeleton() {
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]" aria-hidden="true">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
