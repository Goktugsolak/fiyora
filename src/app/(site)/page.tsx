import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowRightIcon, ChartLineIcon, LayersIcon, MessagesSquareIcon, RulerIcon } from "lucide-react";
import { ProductGrid } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getCatalogStats, listTopLevelCategories } from "@/server/services/catalog";
import { searchProducts } from "@/server/services/search";
import { parseSearchParams } from "@/validators/search";

const features = [
  { key: "offers", Icon: LayersIcon },
  { key: "history", Icon: ChartLineIcon },
  { key: "normalization", Icon: RulerIcon },
  { key: "assistant", Icon: MessagesSquareIcon },
] as const;

const SECTION_SIZE = 8;

export default function HomePage() {
  const t = useTranslations("home");
  return (
    <>
      <section className="border-b bg-linear-to-b from-primary/5 to-background">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-center lg:py-14">
          <div>
            <p className="text-sm font-semibold text-primary">{t("eyebrow")}</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{t("title")}</h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">{t("lead")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link href="/search">
                  {t("browseAll")}
                  <ArrowRightIcon aria-hidden="true" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/compare">{t("compareCta")}</Link>
              </Button>
            </div>
          </div>
          <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
            <Stats />
          </Suspense>
        </div>
      </section>

      <Section title={t("categoriesTitle")} lead={t("categoriesLead")}>
        <Suspense fallback={<Skeleton className="h-24 rounded-xl" />}>
          <Categories />
        </Suspense>
      </Section>

      <Section title={t("multiSellerTitle")} lead={t("multiSellerLead")} seeAll="/search?multi=1&sort=offers">
        <Suspense fallback={<GridSkeleton />}>
          <ProductSection params={{ multi: "1", sort: "offers" }} />
        </Suspense>
      </Section>

      <Section title={t("newestTitle")} seeAll="/search?sort=newest">
        <Suspense fallback={<GridSkeleton />}>
          <ProductSection params={{ sort: "newest" }} />
        </Suspense>
      </Section>

      <section className="border-t bg-secondary/20 py-12">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <h2 className="text-xl font-bold tracking-tight">{t("featuresTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("roadmapNote")}</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ key, Icon }) => (
              <li key={key}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="mb-2 inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-base">{t(`features.${key}.title`)}</CardTitle>
                    <CardDescription>{t(`features.${key}.body`)}</CardDescription>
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

function Section({
  title,
  lead,
  seeAll,
  children,
}: {
  title: string;
  lead?: string;
  seeAll?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("home");
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{title}</h2>
          {lead ? <p className="mt-1 text-sm text-muted-foreground">{lead}</p> : null}
        </div>
        {seeAll ? (
          <Link href={seeAll} className="shrink-0 text-sm font-medium text-primary hover:underline">
            {t("seeAll")}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

async function Stats() {
  await connection();
  const [stats, t, format] = await Promise.all([getCatalogStats(), getTranslations("home"), getFormatter()]);
  const items = [
    { label: t("stats.products"), value: stats.products },
    { label: t("stats.offers"), value: stats.offers },
    { label: t("stats.sellers"), value: stats.sellers },
    { label: t("stats.priceChanges"), value: stats.priceChanges },
  ];
  return (
    <div className="rounded-xl border bg-card p-4 shadow-card">
      <dl className="grid grid-cols-2 gap-4">
        {items.map((i) => (
          <div key={i.label}>
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{format.number(i.value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">{t("statsNote")}</p>
    </div>
  );
}

async function Categories() {
  await connection();
  const [categories, t] = await Promise.all([listTopLevelCategories(), getTranslations("home")]);
  if (categories.length === 0) return <EmptyState description={t("categoriesEmpty")} />;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {categories.map((c) => (
        <li key={c.id}>
          <Link
            href={`/categories/${c.slug}`}
            className="flex h-full flex-col rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary"
          >
            <span className="font-semibold">{c.name}</span>
            <span className="text-sm text-muted-foreground">
              {t("categoryCount", { count: c.productCount })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function ProductSection({ params }: { params: Record<string, string> }) {
  await connection();
  const [result, t] = await Promise.all([searchProducts(parseSearchParams(params)), getTranslations("home")]);
  const items = result.items.slice(0, SECTION_SIZE);
  if (items.length === 0) return <EmptyState description={t("sectionEmpty")} />;
  return <ProductGrid products={items} />;
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
      ))}
    </div>
  );
}
