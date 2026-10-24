"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowRightIcon,
  BotIcon,
  FlameIcon,
  GiftIcon,
  HeartIcon,
  HomeIcon,
  LaptopIcon,
  LineChartIcon,
  MonitorIcon,
  ShieldCheckIcon,
  ShirtIcon,
  SmartphoneIcon,
  SparklesIcon,
  TabletIcon,
  TrendingDownIcon,
  ZapIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CatalogProductCard, CategorySummary } from "@/server/services/catalog";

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

export function HeroBanner({
  categories = [],
  featuredDeal,
  totalOffers = 138,
  totalProducts = 32,
  onOpenQuickView,
  onOpenWelcomeModal,
}: {
  categories?: (CategorySummary & { productCount?: number })[];
  featuredDeal?: CatalogProductCard | null;
  totalOffers?: number;
  totalProducts?: number;
  onOpenQuickView?: (product: CatalogProductCard) => void;
  onOpenWelcomeModal?: () => void;
}) {
  const t = useTranslations("home.hero");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const handleCategoryClick = (slug: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("category", slug);
    startTransition(() => {
      router.push(`/?${params.toString()}`, { scroll: false });
    });
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const scrollToCatalog = () => {
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="relative overflow-hidden border-b border-border/80 bg-linear-to-b from-primary/10 via-secondary/30 to-background py-8 sm:py-14">
      {/* Background Decorative Ambient Glows */}
      <div
        className="pointer-events-none absolute -top-32 -left-32 size-[500px] rounded-full bg-primary/15 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-32 top-1/3 size-[500px] rounded-full bg-deal/15 blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          {/* Main Hero Copy (Left 6-7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary shadow-xs backdrop-blur-md">
                <SparklesIcon className="size-3.5 text-deal animate-pulse" />
                <span>{t("badge")}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onOpenWelcomeModal) {
                    onOpenWelcomeModal();
                  } else {
                    window.dispatchEvent(new CustomEvent("open-welcome-modal"));
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-deal/40 bg-deal/15 px-3 py-1 text-xs font-bold text-deal-foreground shadow-xs transition-colors hover:bg-deal/25 cursor-pointer"
              >
                <GiftIcon className="size-3.5 text-deal" />
                <span>Hoş Geldin Kampanyası</span>
              </button>
            </div>

            <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-5xl sm:leading-[1.15]">
              {t("headline")}
            </h1>

            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg leading-relaxed">
              {t("lead")}
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-md transition-all hover:bg-primary/90 hover:shadow-xl hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span>{t("browseCatalog")}</span>
                <ArrowRightIcon className="size-4" />
              </button>

              {featuredDeal && (
                <button
                  type="button"
                  onClick={() => onOpenQuickView?.(featuredDeal)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-deal/40 bg-deal/10 px-5 text-sm font-bold text-deal-foreground shadow-xs transition-all hover:bg-deal/20 hover:-translate-y-0.5"
                >
                  <FlameIcon className="size-4 text-deal fill-deal" />
                  <span>Günün Süper Fırsatını İncele</span>
                </button>
              )}
            </div>

            {/* Trust Metrics Pill Bar */}
            <div className="pt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background/80 p-2.5 shadow-2xs backdrop-blur-md">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <ZapIcon className="size-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-foreground">
                    {totalOffers > 0 ? `${totalOffers}+` : "138+"}
                  </div>
                  <div className="text-[10px] text-muted-foreground">{t("statLiveOffers")}</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background/80 p-2.5 shadow-2xs backdrop-blur-md">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-deal/20 text-deal-foreground">
                  <FlameIcon className="size-4 text-deal fill-deal" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-foreground">{totalProducts} Ürün</div>
                  <div className="text-[10px] text-muted-foreground">{t("statProducts")}</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background/80 p-2.5 shadow-2xs backdrop-blur-md">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success">
                  <LineChartIcon className="size-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-foreground">Gerçek Kayıt</div>
                  <div className="text-[10px] text-muted-foreground">{t("statPriceHistory")}</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background/80 p-2.5 shadow-2xs backdrop-blur-md">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <BotIcon className="size-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-foreground">AI Eşleme</div>
                  <div className="text-[10px] text-muted-foreground">{t("statAiMatched")}</div>
                </div>
              </div>
            </div>
          </div>

          {/* 3D Visual & Interactive Showcase (Right 5 cols) */}
          <div className="lg:col-span-5 relative">
            <div className="group relative overflow-hidden rounded-3xl border border-primary/25 bg-linear-to-b from-card via-card/90 to-primary/5 p-2 shadow-2xl transition-all duration-500 hover:border-primary/45 hover:shadow-primary/10">
              {/* 3D Image Container */}
              <div className="relative aspect-16/10 w-full overflow-hidden rounded-2xl bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/hero-3d.jpg"
                  alt="SmartMarket AI 3D Alışveriş ve Fiyat Karşılaştırma"
                  className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-slate-950/80 via-transparent to-black/20" />

                {/* Floating Glassmorphic Tag 1: Lowest Price Offer */}
                <div className="absolute top-3 right-3 rounded-xl border border-deal/50 bg-background/85 px-3 py-1.5 shadow-xl backdrop-blur-md transition-transform duration-300 group-hover:-translate-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-deal animate-ping" />
                    <span className="text-[10px] font-bold text-muted-foreground">En Uygun Teklif</span>
                  </div>
                  <div className="text-xs font-black text-foreground">₺29.499,00</div>
                </div>

                {/* Floating Glassmorphic Tag 2: Transparent Price History */}
                <div className="absolute bottom-3 left-3 rounded-xl border border-border/70 bg-background/90 px-3 py-1.5 shadow-xl backdrop-blur-md transition-transform duration-300 group-hover:translate-x-0.5">
                  <div className="flex items-center gap-1.5 text-success">
                    <TrendingDownIcon className="size-3.5" />
                    <span className="text-[10px] font-extrabold">-%18 Fiyat Düşüşü</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground font-medium">Doğrulanmış Fiyat Kaydı</div>
                </div>

                {/* Floating Glassmorphic Tag 3: Multi-Seller Match */}
                <div className="absolute top-3 left-3 rounded-xl border border-primary/40 bg-primary/80 px-2.5 py-1 text-white shadow-xl backdrop-blur-md">
                  <div className="flex items-center gap-1 text-[10px] font-bold">
                    <ShieldCheckIcon className="size-3 text-deal" />
                    <span>5 Onaylı Satıcı</span>
                  </div>
                </div>
              </div>

              {/* Bottom Quick Deal Banner attached to 3D Card */}
              {featuredDeal && (
                <div className="mt-2.5 rounded-2xl border border-border/70 bg-surface/70 p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                        {featuredDeal.brand.name}
                      </span>
                      <span className="text-muted-foreground text-xs">•</span>
                      <span className="line-clamp-1 text-xs font-bold text-foreground">
                        {featuredDeal.name}
                      </span>
                    </div>

                    {featuredDeal.hasDiscount && featuredDeal.discountRate ? (
                      <Badge variant="deal" className="text-[10px] font-bold">
                        %{featuredDeal.discountRate} Tasarruf
                      </Badge>
                    ) : null}
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-muted-foreground font-medium">En Düşük Teklif:</div>
                      <div className="text-lg font-black text-foreground">
                        {featuredDeal.formattedMinPrice ?? "—"}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenQuickView?.(featuredDeal)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
                    >
                      <span>Teklifleri İncele</span>
                      <ArrowRightIcon className="size-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Trendyol-Style Story Category Circles ("Kategorilere Göre Keşfet") */}
        <div className="mt-12 border-t border-border/60 pt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("storyCategories")}
            </h2>
            <button
              type="button"
              onClick={scrollToCatalog}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Tüm Ürünleri Gör →
            </button>
          </div>

          <div className="no-scrollbar grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.slug] ?? SparklesIcon;
              const isSelected = searchParams.get("category") === cat.slug;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryClick(cat.slug)}
                  disabled={isPending}
                  className={cn(
                    "group relative flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md",
                    isSelected
                      ? "border-primary bg-primary/10 shadow-sm ring-2 ring-primary/20"
                      : "border-border/80 bg-card hover:border-primary/40",
                  )}
                >
                  <div
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-primary group-hover:bg-primary group-hover:text-primary-foreground",
                    )}
                  >
                    <Icon className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-foreground sm:text-sm">
                      {cat.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {typeof cat.productCount === "number" ? `${cat.productCount} Ürün` : "İncele"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
