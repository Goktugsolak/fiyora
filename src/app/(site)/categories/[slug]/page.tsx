import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryNav } from "@/components/shop/category-nav";
import { SearchResults } from "@/components/shop/search-results";
import { SearchResultsSkeleton } from "@/components/shop/search-results-skeleton";
import { getActiveCategory, getCategoryTrail, listChildCategories } from "@/server/services/catalog";
import { searchProducts } from "@/server/services/search";
import { parseSearchParams } from "@/validators/search";

type Props = PageProps<"/categories/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await getActiveCategory((await params).slug);
  return { title: category?.name };
}

export default function CategoryPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <CategoryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoryContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  // Streaming has started, so this renders the not-found UI with noindex (HTTP 200, ADR-020).
  const category = await getActiveCategory(slug);
  if (!category) notFound();

  const [result, trail, subcategories] = await Promise.all([
    searchProducts({ ...parseSearchParams(raw), category: category.slug }),
    getCategoryTrail(category.id),
    listChildCategories(category.id),
  ]);
  return (
    <>
      <CategoryNav trail={trail} current={category} subcategories={subcategories} />
      <SearchResults result={result} basePath={`/categories/${category.slug}`} title={category.name} />
    </>
  );
}
