import Link from "next/link";
import { useTranslations } from "next-intl";
import { StoreIcon } from "lucide-react";
import { ProductImage } from "@/components/shop/product-image";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import type { SearchResultCard } from "@/server/services/search";

/** Catalog card: only data that exists in the database (lowest active offer, offer/seller counts). */
export function ProductCard({ product }: { product: SearchResultCard }) {
  const t = useTranslations("shop.card");
  const href = `/products/${product.slug}`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-card transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
      <Link href={href} tabIndex={-1} aria-hidden="true">
        <ProductImage
          src={product.image?.url ?? "/placeholders/product.svg"}
          alt=""
          isPlaceholder={product.image?.isPlaceholder ?? true}
          placeholderLabel={t("placeholder")}
          className="aspect-square"
        />
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {product.brand.name}
        </p>
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold">
          <Link href={href} className="outline-none hover:text-primary focus-visible:underline">
            {product.name}
          </Link>
        </h3>
        <div className="mt-auto space-y-2 pt-2">
          {product.minPrice ? (
            <p>
              <span className="block text-xs text-muted-foreground">{t("from")}</span>
              <span className="text-lg font-bold tabular-nums">
                {formatMoney(product.minPrice, product.currency)}
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noOffer")}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {product.offerCount > 0 ? (
              <Badge variant="secondary">
                <StoreIcon aria-hidden="true" />
                {t("sellers", { count: product.sellerCount })}
              </Badge>
            ) : null}
            {product.offerCount > 0 ? (
              <Badge variant={product.inStock ? "success" : "outline"}>
                {product.inStock ? t("inStock") : t("outOfStock")}
              </Badge>
            ) : null}
            {product.variantCount > 1 ? (
              <Badge variant="outline">{t("variants", { count: product.variantCount })}</Badge>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: SearchResultCard[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard product={p} />
        </li>
      ))}
    </ul>
  );
}
