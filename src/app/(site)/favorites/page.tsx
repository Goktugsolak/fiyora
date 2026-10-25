import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { HeartIcon } from "lucide-react";
import { FavoriteButton } from "@/components/shop/product-actions";
import { ProductImage } from "@/components/shop/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { getActor, requireUserOrRedirect } from "@/server/auth/session";
import { listMyFavorites } from "@/server/services/favorite";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.favorites");
  return { title: t("title"), robots: { index: false } };
}

export default function FavoritesPage() {
  const t = useTranslations("shop.favorites");
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead")}</p>
      <Suspense fallback={<Skeleton className="mt-6 h-64 w-full rounded-xl" />}>
        <FavoritesContent />
      </Suspense>
    </div>
  );
}

async function FavoritesContent() {
  await requireUserOrRedirect("/favorites");
  const [items, t, format] = await Promise.all([
    listMyFavorites(await getActor()),
    getTranslations("shop.favorites"),
    getFormatter(),
  ]);

  if (items.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        icon={<HeartIcon />}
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
      {items.map((f) => (
        <li key={f.productId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <ProductImage
            src={f.image?.url ?? "/placeholders/product.svg"}
            alt=""
            isPlaceholder={f.image?.isPlaceholder ?? true}
            placeholderLabel={t("placeholder")}
            className="aspect-square w-20 shrink-0 rounded-lg border"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground uppercase">{f.brand}</p>
            {f.published ? (
              <Link href={`/products/${f.slug}`} className="font-semibold hover:text-primary">
                {f.name}
              </Link>
            ) : (
              <p className="font-semibold">{f.name}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {t("addedAt", { date: format.dateTime(f.addedAt, { dateStyle: "medium" }) })}
            </p>
          </div>
          <div className="flex items-center gap-3 sm:flex-col sm:items-end">
            {!f.published ? (
              <Badge variant="outline">{t("unavailable")}</Badge>
            ) : f.minPrice ? (
              <p className="font-bold tabular-nums">{formatMoney(f.minPrice)}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noOffer")}</p>
            )}
            <FavoriteButton productId={f.productId} initial />
          </div>
        </li>
      ))}
    </ul>
  );
}
