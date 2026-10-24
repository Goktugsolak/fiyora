import { Suspense } from "react";
import { connection } from "next/server";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { CategoryRibbon } from "@/components/shop/category-ribbon";
import { SearchBar } from "@/components/shop/search-bar";
import { UserNav, UserNavSkeleton } from "@/components/shop/user-nav";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { listTopLevelCategories } from "@/server/services/catalog";

export function SiteHeader() {
  const t = useTranslations("demo");

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 shadow-xs backdrop-blur-md supports-backdrop-filter:bg-background/80">
      {/* Top Demo Bar */}
      <div className="border-b border-border/40 bg-secondary/40 px-4 py-1 text-[11px] text-muted-foreground sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
          <span className="hidden font-medium sm:inline">
            ✨ Akıllı e-ticaret & tarafsız satıcı karşılaştırma deneyimi
          </span>
          <div className="mx-auto flex items-center gap-2 sm:mx-0">
            <Badge variant="warning" className="h-4.5 px-1.5 py-0 text-[10px] font-semibold">
              {t("badge")}
            </Badge>
            <span className="line-clamp-1">{t("notice")}</span>
          </div>
        </div>
      </div>

      {/* Main Trendyol-style Header: Logo + Large SearchBar + User Nav */}
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
        <div className="flex shrink-0 items-center">
          <Logo />
        </div>

        {/* Center Search Bar */}
        <div className="flex flex-1 items-center justify-center px-1 sm:px-4">
          <Suspense fallback={<Skeleton className="h-11 w-full max-w-2xl rounded-xl" />}>
            <SearchBar />
          </Suspense>
        </div>

        {/* User Nav */}
        <div className="flex shrink-0 items-center gap-2">
          <Suspense fallback={<UserNavSkeleton />}>
            <UserNav />
          </Suspense>
        </div>
      </div>

      {/* Subheader: Trendyol-style horizontal category bar */}
      <div className="border-t border-border/50 bg-background/60">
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
  let categories: { id: string; name: string; slug: string; productCount?: number }[] = [];
  try {
    categories = await listTopLevelCategories();
  } catch {
    categories = [];
  }
  return <CategoryRibbon categories={categories} />;
}

function CategoryRibbonSkeleton() {
  return (
    <div className="flex items-center gap-2 py-2.5 overflow-hidden" aria-hidden="true">
      <Skeleton className="h-7 w-24 rounded-xl" />
      <Skeleton className="h-7 w-32 rounded-xl" />
      <Skeleton className="h-7 w-28 rounded-xl" />
      <Skeleton className="h-7 w-24 rounded-xl" />
    </div>
  );
}
