"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FlameIcon,
  HeartIcon,
  HomeIcon,
  LaptopIcon,
  LayersIcon,
  MonitorIcon,
  ShirtIcon,
  SmartphoneIcon,
  SparklesIcon,
  TabletIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type RibbonCategory = {
  id: string;
  name: string;
  slug: string;
  productCount?: number;
};

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "dizustu-bilgisayar": LaptopIcon,
  "akilli-telefon": SmartphoneIcon,
  tablet: TabletIcon,
  monitor: MonitorIcon,
  "kisisel-bakim": SparklesIcon,
  "giyim-moda": ShirtIcon,
  "kozmetik-makyaj": HeartIcon,
  "ev-bakim-temizlik": HomeIcon,
};

export function CategoryRibbon({
  categories = [],
  className,
}: {
  categories?: RibbonCategory[];
  className?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const activeCategory = searchParams.get("category") ?? "all";
  const activeSort = searchParams.get("sort") ?? "";

  const handleSelectCategory = (slug: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (slug === "all") {
      params.delete("category");
    } else {
      params.set("category", slug);
    }

    startTransition(() => {
      router.push(`/?${params.toString()}`, { scroll: false });
    });
  };

  const handleSelectDeal = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sort", "recommended");
    params.set("multiSeller", "true");
    startTransition(() => {
      router.push(`/?${params.toString()}`, { scroll: false });
    });
  };

  const handleSelectPopular = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sort", "popular");
    startTransition(() => {
      router.push(`/?${params.toString()}`, { scroll: false });
    });
  };

  return (
    <nav
      aria-label="Kategori navigasyonu"
      className={cn(
        "no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto py-2.5 sm:gap-2",
        className,
      )}
    >
      {/* Tüm Kategoriler */}
      <button
        type="button"
        onClick={() => handleSelectCategory("all")}
        disabled={isPending}
        className={cn(
          "inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all",
          activeCategory === "all"
            ? "bg-primary text-primary-foreground shadow-xs ring-2 ring-primary/20"
            : "border border-border/80 bg-background/80 text-foreground hover:border-primary/40 hover:bg-secondary/70",
        )}
      >
        <LayersIcon className="size-3.5 shrink-0" />
        <span>Tüm Ürünler</span>
      </button>

      {/* Dynamic Categories */}
      {categories.map((cat) => {
        const IconComponent = CATEGORY_ICONS[cat.slug] ?? SparklesIcon;
        const isActive = activeCategory === cat.slug;

        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => handleSelectCategory(cat.slug)}
            disabled={isPending}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs ring-2 ring-primary/20"
                : "border border-border/80 bg-background/80 text-foreground hover:border-primary/40 hover:bg-secondary/70",
            )}
          >
            <IconComponent className="size-3.5 shrink-0" />
            <span>{cat.name}</span>
            {typeof cat.productCount === "number" ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 text-[10px] font-medium",
                  isActive ? "bg-white/20 text-white" : "bg-muted text-muted-foreground",
                )}
              >
                {cat.productCount}
              </span>
            ) : null}
          </button>
        );
      })}

      <div className="mx-1 h-5 w-px shrink-0 bg-border" />

      {/* Flaş Fırsatlar */}
      <button
        type="button"
        onClick={handleSelectDeal}
        disabled={isPending}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-deal/40 bg-deal/10 px-3.5 py-1.5 text-xs font-bold text-deal-foreground transition-all hover:bg-deal/25"
      >
        <FlameIcon className="size-3.5 shrink-0 text-deal fill-deal" />
        <span>Flaş Fırsatlar</span>
      </button>

      {/* Çok Satanlar */}
      <button
        type="button"
        onClick={handleSelectPopular}
        disabled={isPending}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all",
          activeSort === "popular"
            ? "border-primary bg-primary/10 text-primary"
            : "border-border/80 bg-background/80 text-foreground hover:bg-secondary/70",
        )}
      >
        <SparklesIcon className="size-3.5 shrink-0 text-primary" />
        <span>Çok Satanlar</span>
      </button>
    </nav>
  );
}
