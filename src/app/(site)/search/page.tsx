import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QuerySuggestion } from "@/components/shop/query-suggestion";
import { SearchCorrectionNotice } from "@/components/shop/search-correction-notice";
import { SearchResults } from "@/components/shop/search-results";
import { SearchResultsSkeleton } from "@/components/shop/search-results-skeleton";
import { listTopLevelCategories } from "@/server/services/catalog";
import { searchWithCorrection } from "@/server/services/search-correction";
import { parseSearchParams } from "@/validators/search";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.search");
  return { title: t("title") };
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <SearchContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SearchContent({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const filters = parseSearchParams(await searchParams);
  const [{ result, correction }, categories, t] = await Promise.all([
    searchWithCorrection(filters),
    listTopLevelCategories(),
    getTranslations("shop.search"),
  ]);
  const title = result.applied.q
    ? t("resultsFor", { q: result.applied.q })
    : (result.category?.name ?? t("allProducts"));
  return (
    <>
      {correction ? (
        <SearchCorrectionNotice correction={correction} />
      ) : (
        <Suspense fallback={null}>
          <QuerySuggestion filters={result.applied} />
        </Suspense>
      )}
      <SearchResults result={result} basePath="/search" title={title} categories={categories} />
    </>
  );
}
