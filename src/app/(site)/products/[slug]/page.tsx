import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon, ShieldCheckIcon, StoreIcon } from "lucide-react";
import { PriceHistoryChart } from "@/components/charts/price-history-chart";
import { AddToCartButton } from "@/components/shop/cart-actions";
import { CompareButton, FavoriteButton } from "@/components/shop/product-actions";
import { ProductImage } from "@/components/shop/product-image";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getActor } from "@/server/auth/session";
import { getPublishedProduct, type ProductVariantDetail } from "@/server/services/catalog";
import { isFavorite } from "@/server/services/favorite";
import { getProductPriceHistory } from "@/server/services/price-history";

type Props = PageProps<"/products/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getPublishedProduct((await params).slug);
  if (!product) return { robots: { index: false } };
  return { title: product.name, description: product.description.slice(0, 160) || undefined };
}

export default function ProductPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProductContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const product = await getPublishedProduct(slug);
  // Streaming has started: this renders the not-found UI with noindex (HTTP 200, ADR-020).
  if (!product) notFound();

  const requested = typeof query.v === "string" ? query.v : undefined;
  const variant = product.variants.find((v) => v.sku === requested) ?? product.variants[0];
  const actor = await getActor();
  const [t, history, favorite] = await Promise.all([
    getTranslations("shop.product"),
    getProductPriceHistory(null, product.id),
    isFavorite(actor, product.id),
  ]);
  const image = product.images[0];
  const best = variant?.offers[0];
  // Chart opens on the selected variant.
  const orderedHistory = variant
    ? [
        ...history.filter((h) => h.variantId === variant.id),
        ...history.filter((h) => h.variantId !== variant.id),
      ]
    : history;
  const path = `/products/${product.slug}`;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <nav
        aria-label={t("breadcrumb")}
        className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-foreground">
          {t("home")}
        </Link>
        {product.categoryTrail.map((c) => (
          <span key={c.slug} className="contents">
            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
            <Link href={`/categories/${c.slug}`} className="hover:text-foreground">
              {c.name}
            </Link>
          </span>
        ))}
        <ChevronRightIcon className="size-3.5" aria-hidden="true" />
        <Link href={`/categories/${product.category.slug}`} className="hover:text-foreground">
          {product.category.name}
        </Link>
        <ChevronRightIcon className="size-3.5" aria-hidden="true" />
        <span aria-current="page" className="line-clamp-1 text-foreground">
          {product.name}
        </span>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="grid gap-3">
          <ProductImage
            src={image?.url ?? "/placeholders/product.svg"}
            alt={image?.alt ?? product.name}
            isPlaceholder={image?.isPlaceholder ?? true}
            placeholderLabel={t("placeholder")}
            className="aspect-square rounded-xl border"
          />
          {product.images.length > 1 ? (
            <ul className="grid grid-cols-4 gap-2">
              {product.images.slice(1, 5).map((img) => (
                <li key={img.url}>
                  <ProductImage
                    src={img.url}
                    alt={img.alt}
                    isPlaceholder={img.isPlaceholder}
                    placeholderLabel={t("placeholder")}
                    className="aspect-square rounded-lg border"
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
              {product.brand.name}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{product.name}</h1>
            {variant ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("sku")}: <span className="font-mono">{variant.sku}</span>
              </p>
            ) : null}
          </div>

          {product.variants.length > 1 ? (
            <div>
              <h2 className="mb-2 text-sm font-semibold">{t("variant")}</h2>
              <ul className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <li key={v.id}>
                    <Link
                      href={`${path}?v=${encodeURIComponent(v.sku)}`}
                      scroll={false}
                      aria-current={v.id === variant?.id ? "true" : undefined}
                      className={cn(
                        "inline-flex rounded-lg border px-3 py-1.5 text-sm transition-colors hover:border-primary",
                        v.id === variant?.id && "border-primary bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      {v.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-xl border bg-card p-4 shadow-card">
            {best ? (
              <>
                <p className="text-sm text-muted-foreground">{t("lowestNow")}</p>
                <p className="text-3xl font-bold tabular-nums">{formatMoney(best.price, best.currency)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("bestSeller", { seller: best.seller.name, count: variant?.offers.length ?? 0 })}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t("offersEmpty")}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <FavoriteButton
                productId={product.id}
                initial={favorite}
                loginHref={actor && !actor.isGuest ? undefined : `/login?next=${encodeURIComponent(path)}`}
              />
              {variant ? <CompareButton variantId={variant.id} /> : null}
            </div>
          </div>

          <p className="flex items-center gap-2 text-sm">
            <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            {t("warranty")}:{" "}
            {product.warrantyMonths
              ? t("warrantyMonths", { count: product.warrantyMonths })
              : t("warrantyUnknown")}
          </p>
        </div>
      </div>

      {variant ? <OffersSection variant={variant} signedOut={!actor} /> : null}

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="specs">
          <h2 id="specs" className="text-lg font-semibold">
            {t("specs")}
          </h2>
          {variant && variant.attributes.length > 0 ? (
            <dl className="mt-3 divide-y rounded-xl border">
              {variant.attributes.map((a) => (
                <div key={a.key} className="grid grid-cols-2 gap-4 px-4 py-2.5 text-sm">
                  <dt className="text-muted-foreground">{a.label}</dt>
                  <dd className="font-medium">{a.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <EmptyState className="mt-3" description={t("specsEmpty")} />
          )}
        </section>
        <section aria-labelledby="description">
          <h2 id="description" className="text-lg font-semibold">
            {t("description")}
          </h2>
          <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
            {product.description || t("descriptionEmpty")}
          </p>
        </section>
      </div>

      <section aria-labelledby="history" className="mt-10">
        <h2 id="history" className="text-lg font-semibold">
          {t("historyTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("historyLead")}</p>
        <div className="mt-4">
          <PriceHistoryChart series={orderedHistory} />
        </div>
      </section>
    </div>
  );
}

async function OffersSection({ variant, signedOut }: { variant: ProductVariantDetail; signedOut: boolean }) {
  const t = await getTranslations("shop.product");
  const stockBadge = (o: { quantity: number; lowStock: boolean }) =>
    o.quantity === 0 ? (
      <Badge variant="outline">{t("outOfStock")}</Badge>
    ) : o.lowStock ? (
      <Badge variant="warning">{t("lowStock", { count: o.quantity })}</Badge>
    ) : (
      <Badge variant="success">{t("inStock")}</Badge>
    );
  return (
    <section aria-labelledby="offers" className="mt-10">
      <h2 id="offers" className="text-lg font-semibold">
        {t("offersTitle")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("offersLead", { variant: variant.name })}</p>
      {variant.offers.length === 0 ? (
        <EmptyState className="mt-3" icon={<StoreIcon />} description={t("offersEmpty")} />
      ) : (
        <>
          {/* Phone: one card per offer so price, stock and the buy button stay on screen. */}
          <ul className="mt-3 grid gap-3 sm:hidden">
            {variant.offers.map((o, i) => (
              <li key={o.listingId} className="grid gap-3 rounded-xl border bg-card p-4 shadow-card">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{o.seller.name}</span>
                  {i === 0 ? <Badge variant="success">{t("lowest")}</Badge> : null}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-lg font-semibold tabular-nums">
                    {formatMoney(o.price, o.currency)}
                  </span>
                  {stockBadge(o)}
                </div>
                <AddToCartButton listingId={o.listingId} inStock={o.quantity > 0} signedOut={signedOut} />
              </li>
            ))}
          </ul>
          <div className="mt-3 hidden overflow-x-auto rounded-xl border bg-card shadow-card sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("seller")}</TableHead>
                  <TableHead className="text-right">{t("price")}</TableHead>
                  <TableHead>{t("stock")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("buy")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variant.offers.map((o, i) => (
                  <TableRow key={o.listingId}>
                    <TableCell className="font-medium">
                      {o.seller.name}
                      {i === 0 ? (
                        <Badge variant="success" className="ml-2">
                          {t("lowest")}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatMoney(o.price, o.currency)}
                    </TableCell>
                    <TableCell>{stockBadge(o)}</TableCell>
                    <TableCell className="text-right">
                      <AddToCartButton
                        listingId={o.listingId}
                        inStock={o.quantity > 0}
                        signedOut={signedOut}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8" aria-hidden="true">
      <Skeleton className="h-4 w-64" />
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <Skeleton className="aspect-square rounded-xl" />
        <div className="grid content-start gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      </div>
      <Skeleton className="mt-10 h-48 rounded-xl" />
    </div>
  );
}
