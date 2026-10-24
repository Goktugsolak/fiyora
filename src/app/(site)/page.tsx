import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  ChartLineIcon,
  LayersIcon,
  MessagesSquareIcon,
  RulerIcon,
} from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogView } from "@/components/shop/catalog-view";
import { HeroBanner } from "@/components/shop/hero-banner";
import { WelcomeModal } from "@/components/shop/welcome-modal";
import { getCatalogData, type CatalogQueryParams } from "@/server/services/catalog";

const features = [
  { key: "offers", Icon: LayersIcon },
  { key: "normalization", Icon: RulerIcon },
  { key: "history", Icon: ChartLineIcon },
  { key: "assistant", Icon: MessagesSquareIcon },
] as const;

type SearchParams = Promise<{
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: string;
  maxPrice?: string;
  inStock?: string;
  multiSeller?: string;
  sort?: "recommended" | "price_asc" | "price_desc" | "popular" | "newest" | "rating";
}>;

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={<CatalogPageSkeleton />}>
        <HomePageContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

async function HomePageContent({
  searchParamsPromise,
}: {
  searchParamsPromise: SearchParams;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const t = await getTranslations("home");

  const query: CatalogQueryParams = {
    q: searchParams.q,
    category: searchParams.category,
    brand: searchParams.brand,
    minPrice: searchParams.minPrice ? Number(searchParams.minPrice) : undefined,
    maxPrice: searchParams.maxPrice ? Number(searchParams.maxPrice) : undefined,
    inStock: searchParams.inStock === "true",
    multiSeller: searchParams.multiSeller === "true",
    sort: searchParams.sort,
  };

  const catalogData = await getCatalogData(query);
  const featuredDeal =
    catalogData.items.find((i) => i.hasDiscount) ?? catalogData.items[0] ?? null;

  return (
    <>
      {/* Modern E-Commerce Welcome / Campaign Modal */}
      <WelcomeModal />

      {/* Trendyol-Style Modern Hero Section */}
      <HeroBanner
        categories={catalogData.categories}
        featuredDeal={featuredDeal}
        totalProducts={catalogData.total}
      />

      {/* Trendyol-Style Product Listing, Sorting & Sidebar Filters */}
      <CatalogView
        products={catalogData.items}
        categories={catalogData.categories}
        brands={catalogData.brands}
        priceBounds={catalogData.priceRange}
      />

      {/* Trust & Platform Architecture Features */}
      <section id="features-info" className="border-t border-border/80 bg-secondary/20 py-16">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {t("featuresTitle")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("roadmapNote")}</p>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ key, Icon }) => (
              <li key={key}>
                <Card className="h-full border border-border/80 bg-card shadow-xs transition-shadow hover:shadow-md">
                  <CardHeader>
                    <div className="mb-2 inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-base font-bold text-foreground">
                      {t(`features.${key}.title`)}
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      {t(`features.${key}.body`)}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function CatalogPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 space-y-8" aria-hidden="true">
      <Skeleton className="h-80 w-full rounded-3xl" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-4">
        <Skeleton className="h-96 rounded-2xl lg:col-span-1" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 lg:col-span-3">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
