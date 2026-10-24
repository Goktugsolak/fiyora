import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { GitCompareArrowsIcon } from "lucide-react";
import { ClearCompare, CompareSync, RemoveFromCompare } from "@/components/shop/compare-view";
import { ProductImage } from "@/components/shop/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { MAX_COMPARE, parseCompareIds } from "@/lib/compare";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getComparison, type Comparison } from "@/server/services/compare";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.compare");
  return { title: t("title") };
}

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  const t = useTranslations("shop.compare");
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead", { max: MAX_COMPARE })}</p>
      <Suspense fallback={<Skeleton className="mt-6 h-96 w-full rounded-xl" />}>
        <CompareContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CompareContent({ searchParams }: { searchParams: PageProps<"/compare">["searchParams"] }) {
  const urlIds = parseCompareIds((await searchParams).ids);
  const [cmp, t] = await Promise.all([getComparison(urlIds), getTranslations("shop.compare")]);
  const validIds = cmp.items.map((i) => i.variantId);

  return (
    <>
      <CompareSync urlIds={urlIds} validIds={validIds} />
      {cmp.missingIds.length > 0 ? (
        <p role="status" className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          {t("missingNote", { count: cmp.missingIds.length })}
        </p>
      ) : null}
      {cmp.items.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={<GitCompareArrowsIcon />}
          description={t("empty")}
          action={
            <Button asChild>
              <Link href="/search">{t("browse")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="mt-6 flex justify-end">
            <ClearCompare />
          </div>
          <CompareTable cmp={cmp} ids={validIds} />
        </>
      )}
    </>
  );
}

function CompareTable({ cmp, ids }: { cmp: Comparison; ids: string[] }) {
  const t = useTranslations("shop.compare");
  const missing = (
    <span aria-label={t("missingLabel")} className="text-muted-foreground">
      {t("missing")}
    </span>
  );

  const rows: { label: string; cells: React.ReactNode[] }[] = [
    { label: t("brand"), cells: cmp.items.map((i) => i.brand) },
    { label: t("category"), cells: cmp.items.map((i) => i.category) },
    { label: t("variant"), cells: cmp.items.map((i) => i.variantName) },
    {
      label: t("sku"),
      cells: cmp.items.map((i) => (
        <span key={i.sku} className="font-mono text-xs">
          {i.sku}
        </span>
      )),
    },
    {
      label: t("bestPrice"),
      cells: cmp.items.map((i) =>
        i.bestOffer ? (
          <span key={i.variantId} className="font-semibold tabular-nums">
            {formatMoney(i.bestOffer.price, i.bestOffer.currency)}
          </span>
        ) : (
          <span key={i.variantId} className="text-muted-foreground">
            {t("noOffer")}
          </span>
        ),
      ),
    },
    { label: t("bestSeller"), cells: cmp.items.map((i) => i.bestOffer?.seller ?? missing) },
    { label: t("offers"), cells: cmp.items.map((i) => i.offerCount) },
    {
      label: t("stock"),
      cells: cmp.items.map((i) => (
        <Badge key={i.variantId} variant={i.inStock ? "success" : "outline"}>
          {i.inStock ? t("inStock") : t("outOfStock")}
        </Badge>
      )),
    },
    {
      label: t("warranty"),
      cells: cmp.items.map((i) =>
        i.product.warrantyMonths ? t("warrantyMonths", { count: i.product.warrantyMonths }) : missing,
      ),
    },
  ];

  return (
    <div className="mt-3 overflow-x-auto rounded-xl border bg-card shadow-card">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr className="border-b align-top">
            <th scope="col" className="w-44 p-3 text-left font-medium text-muted-foreground">
              {t("product")}
            </th>
            {cmp.items.map((i) => (
              <th key={i.variantId} scope="col" className="p-3 text-left font-normal">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/products/${i.product.slug}?v=${encodeURIComponent(i.sku)}`}
                    className="group grid gap-2"
                  >
                    <ProductImage
                      src={i.image?.url ?? "/placeholders/product.svg"}
                      alt=""
                      isPlaceholder={i.image?.isPlaceholder ?? true}
                      placeholderLabel={t("placeholder")}
                      className="aspect-square w-28 rounded-lg border"
                    />
                    <span className="line-clamp-2 font-semibold group-hover:text-primary">
                      {i.product.name}
                    </span>
                  </Link>
                  <RemoveFromCompare variantId={i.variantId} ids={ids} label={i.product.name} />
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b">
              <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                {r.label}
              </th>
              {r.cells.map((c, idx) => (
                <td key={idx} className="p-3">
                  {c}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-b bg-surface">
            <th scope="colgroup" colSpan={cmp.items.length + 1} className="p-3 text-left font-semibold">
              {t("specs")}
            </th>
          </tr>
          {cmp.rows.length === 0 ? (
            <tr>
              <td colSpan={cmp.items.length + 1} className="p-3 text-muted-foreground">
                {t("specsEmpty")}
              </td>
            </tr>
          ) : (
            cmp.rows.map((r) => (
              <tr key={r.key} className={cn("border-b", r.differs && "bg-info/5")}>
                <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                  {r.label}
                  {r.differs ? (
                    <Badge variant="info" className="ml-2" title={t("differsHint")}>
                      {t("differs")}
                    </Badge>
                  ) : null}
                </th>
                {r.values.map((v, idx) => (
                  <td key={idx} className="p-3">
                    {v ?? missing}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
