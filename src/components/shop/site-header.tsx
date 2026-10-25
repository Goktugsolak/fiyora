import { Suspense } from "react";
import { connection } from "next/server";
import { Logo } from "@/components/brand/logo";
import { CategoryRibbon } from "@/components/shop/category-ribbon";
import { SearchBar } from "@/components/shop/search-bar";
import { CartNav, UserNav, UserNavSkeleton } from "@/components/shop/user-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeMenu } from "@/components/theme/theme-menu";
import { listTopLevelCategories, type CategorySummary } from "@/server/services/catalog";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 shadow-xs backdrop-blur-md supports-backdrop-filter:bg-background/80">
      {/* Mobile: logo + account on the first row, search on its own row (no horizontal overflow). */}
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:h-16 sm:flex-nowrap sm:px-6 sm:py-0">
        <div className="flex shrink-0 items-center">
          <Logo />
        </div>
        <div className="order-last w-full sm:order-none sm:flex sm:w-auto sm:flex-1 sm:justify-center">
          <Suspense fallback={<Skeleton className="h-10 w-full max-w-2xl rounded-xl" />}>
            <SearchBar />
          </Suspense>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeMenu />
          <Suspense fallback={<Skeleton className="h-7 w-10 rounded-md sm:w-24" />}>
            <CartNav />
          </Suspense>
          <Suspense fallback={<UserNavSkeleton />}>
            <UserNav />
          </Suspense>
        </div>
      </div>

      <div className="border-t bg-background/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Suspense fallback={<CategoryRibbonSkeleton />}>
            <CategoryRibbonContainer />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function CategoryRibbonContainer() {
  await connection();
  let categories: CategorySummary[] = [];
  try {
    categories = await listTopLevelCategories();
  } catch {
    // The header must render even when the database is down; pages show their own error state.
    categories = [];
  }
  return <CategoryRibbon categories={categories} />;
}

function CategoryRibbonSkeleton() {
  return (
    <div className="flex items-center gap-2 overflow-hidden py-2.5" aria-hidden="true">
      <Skeleton className="h-7 w-24 rounded-xl" />
      <Skeleton className="h-7 w-32 rounded-xl" />
      <Skeleton className="h-7 w-28 rounded-xl" />
      <Skeleton className="h-7 w-24 rounded-xl" />
    </div>
  );
}
