"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowUpDownIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  FilterIcon,
  LayersIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  StoreIcon,
  ZapIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ProductQuickViewModal } from "@/components/shop/product-quick-view-modal";
import { cn } from "@/lib/utils";
import type {
  BrandSummary,
  CatalogProductCard,
  CategorySummary,
} from "@/server/services/catalog";

type SortOption = "recommended" | "price_asc" | "price_desc" | "popular" | "newest" | "rating";

export function CatalogView({
  products = [],
  categories = [],
  brands = [],
}: {
  products: CatalogProductCard[];
  categories: (CategorySummary & { productCount?: number })[];
  brands: BrandSummary[];
  priceBounds?: { min: number; max: number };
}) {
  const t = useTranslations("home");
  const sortT = useTranslations("home.sort");
  const filterT = useTranslations("home.filters");
  const cardT = useTranslations("home.productCard");

  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  // Active query state from URL search params
  const currentQ = searchParams.get("q") ?? "";
  const currentCategory = searchParams.get("category") ?? "all";
  const currentBrand = searchParams.get("brand") ?? "";
  const currentMinPrice = searchParams.get("minPrice") ?? "";
  const currentMaxPrice = searchParams.get("maxPrice") ?? "";
  const currentInStock = searchParams.get("inStock") === "true";
  const currentMultiSeller = searchParams.get("multiSeller") === "true";
  const currentSort = (searchParams.get("sort") as SortOption) ?? "recommended";

  // Local price input state
  const [minPriceInput, setMinPriceInput] = useState(currentMinPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(currentMaxPrice);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Quick view modal state
  const [quickViewProduct, setQuickViewProduct] = useState<CatalogProductCard | null>(null);

  const selectedBrands = currentBrand ? currentBrand.split(",").filter(Boolean) : [];

  const updateParams = (updater: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams.toString());
    updater(params);
    startTransition(() => {
      router.push(`/?${params.toString()}`, { scroll: false });
    });
  };

  const handleSortChange = (sort: SortOption) => {
    updateParams((params) => {
      if (sort === "recommended") {
        params.delete("sort");
      } else {
        params.set("sort", sort);
      }
    });
  };

  const handleCategoryChange = (slug: string) => {
    updateParams((params) => {
      if (slug === "all") {
        params.delete("category");
      } else {
        params.set("category", slug);
      }
    });
  };

  const handleBrandToggle = (brandSlug: string) => {
    updateParams((params) => {
      let next: string[];
      if (selectedBrands.includes(brandSlug)) {
        next = selectedBrands.filter((b) => b !== brandSlug);
      } else {
        next = [...selectedBrands, brandSlug];
      }
      if (next.length === 0) {
        params.delete("brand");
      } else {
        params.set("brand", next.join(","));
      }
    });
  };

  const handleApplyPrice = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams((params) => {
      if (minPriceInput) params.set("minPrice", minPriceInput);
      else params.delete("minPrice");
      if (maxPriceInput) params.set("maxPrice", maxPriceInput);
      else params.delete("maxPrice");
    });
  };

  const handleToggleInStock = () => {
    updateParams((params) => {
      if (currentInStock) params.delete("inStock");
      else params.set("inStock", "true");
    });
  };

  const handleToggleMultiSeller = () => {
    updateParams((params) => {
      if (currentMultiSeller) params.delete("multiSeller");
      else params.set("multiSeller", "true");
    });
  };

  const handleClearAll = () => {
    setMinPriceInput("");
    setMaxPriceInput("");
    startTransition(() => {
      router.push("/", { scroll: false });
    });
  };

  const hasActiveFilters =
    Boolean(currentQ) ||
    (currentCategory !== "all" && Boolean(currentCategory)) ||
    selectedBrands.length > 0 ||
    Boolean(currentMinPrice) ||
    Boolean(currentMaxPrice) ||
    currentInStock ||
    currentMultiSeller;

  const sortLabelMap: Record<SortOption, string> = {
    recommended: sortT("recommended"),
    price_asc: sortT("priceAsc"),
    price_desc: sortT("priceDesc"),
    popular: sortT("popular"),
    newest: sortT("newest"),
    rating: sortT("rating"),
  };

  return (
    <div id="catalog-section" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      {/* Quick View Modal */}
      <ProductQuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />

      {/* Catalog Header Bar: Title, Count, and Trendyol-style Sort */}
      <div className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {currentQ
                ? `"${currentQ}" için Arama Sonuçları`
                : currentCategory !== "all"
                  ? categories.find((c) => c.slug === currentCategory)?.name ?? t("catalogSection.title")
                  : t("catalogSection.title")}
            </h2>
            <Badge variant="outline" className="text-xs font-semibold">
              {t("catalogSection.itemCount", { count: products.length })}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            {t("catalogSection.lead")}
          </p>
        </div>

        {/* Sorting & Mobile Filter Trigger */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          {/* Mobile Filter Drawer Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
            className="lg:hidden gap-1.5"
          >
            <FilterIcon className="size-4 text-primary" />
            <span>{filterT("mobileFilterButton")}</span>
            {hasActiveFilters && (
              <span className="size-2 rounded-full bg-deal" />
            )}
          </Button>

          {/* Trendyol-style Sort Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-10 gap-2 border-border/80 bg-background text-xs font-semibold shadow-2xs hover:border-primary/50"
              >
                <ArrowUpDownIcon className="size-3.5 text-primary" />
                <span className="text-muted-foreground">{sortT("title")}:</span>
                <span className="font-bold text-foreground">
                  {sortLabelMap[currentSort]}
                </span>
                <ChevronDownIcon className="size-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1">
              {(Object.keys(sortLabelMap) as SortOption[]).map((key) => (
                <DropdownMenuItem
                  key={key}
                  onClick={() => handleSortChange(key)}
                  className={cn(
                    "flex items-center justify-between text-xs py-2 px-3 font-medium cursor-pointer",
                    currentSort === key ? "bg-primary/10 text-primary font-bold" : "",
                  )}
                >
                  <span>{sortLabelMap[key]}</span>
                  {currentSort === key && <CheckIcon className="size-3.5 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {filterT("selected")}:
          </span>

          {currentQ && (
            <Badge variant="secondary" className="gap-1.5 text-xs py-1">
              <span>Kelime: {currentQ}</span>
              <button
                type="button"
                onClick={() => updateParams((p) => p.delete("q"))}
                className="hover:text-destructive"
              >
                ✕
              </button>
            </Badge>
          )}

          {currentCategory !== "all" && (
            <Badge variant="secondary" className="gap-1.5 text-xs py-1">
              <span>
                Kategori:{" "}
                {categories.find((c) => c.slug === currentCategory)?.name ?? currentCategory}
              </span>
              <button
                type="button"
                onClick={() => handleCategoryChange("all")}
                className="hover:text-destructive"
              >
                ✕
              </button>
            </Badge>
          )}

          {selectedBrands.map((bSlug) => (
            <Badge key={bSlug} variant="secondary" className="gap-1.5 text-xs py-1">
              <span>Marka: {brands.find((b) => b.slug === bSlug)?.name ?? bSlug}</span>
              <button
                type="button"
                onClick={() => handleBrandToggle(bSlug)}
                className="hover:text-destructive"
              >
                ✕
              </button>
            </Badge>
          ))}

          {(currentMinPrice || currentMaxPrice) && (
            <Badge variant="secondary" className="gap-1.5 text-xs py-1">
              <span>
                Fiyat: {currentMinPrice || "0"} - {currentMaxPrice || "∞"} TL
              </span>
              <button
                type="button"
                onClick={() => {
                  setMinPriceInput("");
                  setMaxPriceInput("");
                  updateParams((p) => {
                    p.delete("minPrice");
                    p.delete("maxPrice");
                  });
                }}
                className="hover:text-destructive"
              >
                ✕
              </button>
            </Badge>
          )}

          {currentInStock && (
            <Badge variant="secondary" className="gap-1.5 text-xs py-1">
              <span>Sadece Stoktakiler</span>
              <button
                type="button"
                onClick={handleToggleInStock}
                className="hover:text-destructive"
              >
                ✕
              </button>
            </Badge>
          )}

          {currentMultiSeller && (
            <Badge variant="secondary" className="gap-1.5 text-xs py-1">
              <span>Çoklu Satıcı Teklifleri</span>
              <button
                type="button"
                onClick={handleToggleMultiSeller}
                className="hover:text-destructive"
              >
                ✕
              </button>
            </Badge>
          )}

          <button
            type="button"
            onClick={handleClearAll}
            className="text-xs font-semibold text-destructive hover:underline ml-2 flex items-center gap-1"
          >
            <RotateCcwIcon className="size-3" />
            <span>{filterT("clearAll")}</span>
          </button>
        </div>
      )}

      {/* Main 2-Column E-Commerce Layout */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-4">
        {/* Left Sidebar: Trendyol-style Filter Panel */}
        <aside
          className={cn(
            "lg:col-span-1 space-y-6",
            mobileFilterOpen ? "block" : "hidden lg:block",
          )}
        >
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs divide-y divide-border/60 space-y-5">
            {/* Filter Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontalIcon className="size-4 text-primary" />
                <h3 className="font-bold text-sm text-foreground">{filterT("title")}</h3>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[11px] font-semibold text-muted-foreground hover:text-destructive transition-colors"
                >
                  {filterT("clearAll")}
                </button>
              )}
            </div>

            {/* Categories Filter */}
            <div className="pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                {filterT("category")}
              </h4>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => handleCategoryChange("all")}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors text-left",
                    currentCategory === "all"
                      ? "bg-primary text-primary-foreground font-bold shadow-2xs"
                      : "text-foreground hover:bg-secondary",
                  )}
                >
                  <span>{filterT("all")}</span>
                  <span className="text-[10px] opacity-80">{products.length}</span>
                </button>
                {categories.map((cat) => {
                  const isSelected = currentCategory === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategoryChange(cat.slug)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors text-left",
                        isSelected
                          ? "bg-primary text-primary-foreground font-bold shadow-2xs"
                          : "text-foreground hover:bg-secondary",
                      )}
                    >
                      <span>{cat.name}</span>
                      {typeof cat.productCount === "number" && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.2 text-[10px]",
                            isSelected ? "bg-white/20 text-white" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {cat.productCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Brands Filter */}
            {brands.length > 0 && (
              <div className="pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                  {filterT("brand")}
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {brands.map((brand) => {
                    const isChecked = selectedBrands.includes(brand.slug);
                    return (
                      <label
                        key={brand.id}
                        className="flex items-center justify-between text-xs cursor-pointer hover:text-primary transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => handleBrandToggle(brand.slug)}
                          />
                          <span className={cn("font-medium", isChecked ? "font-bold text-primary" : "")}>
                            {brand.name}
                          </span>
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {brand.productCount}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Price Range Filter */}
            <div className="pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                {filterT("price")}
              </h4>
              <form onSubmit={handleApplyPrice} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    placeholder={filterT("min")}
                    value={minPriceInput}
                    onChange={(e) => setMinPriceInput(e.target.value)}
                    className="h-8 text-xs px-2"
                  />
                  <span className="text-muted-foreground text-xs">-</span>
                  <Input
                    type="number"
                    placeholder={filterT("max")}
                    value={maxPriceInput}
                    onChange={(e) => setMaxPriceInput(e.target.value)}
                    className="h-8 text-xs px-2"
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary" className="w-full h-8 text-xs font-bold">
                  {filterT("apply")}
                </Button>
              </form>
            </div>

            {/* Stock & Multi-Seller Toggles */}
            <div className="pt-4 space-y-3">
              <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer hover:text-primary transition-colors">
                <Checkbox
                  checked={currentInStock}
                  onCheckedChange={handleToggleInStock}
                />
                <span>{filterT("inStockOnly")}</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer hover:text-primary transition-colors">
                <Checkbox
                  checked={currentMultiSeller}
                  onCheckedChange={handleToggleMultiSeller}
                />
                <span className="flex items-center gap-1">
                  <span>{filterT("multiSellerOnly")}</span>
                  <Badge variant="deal" className="text-[9px] px-1 py-0">Avantaj</Badge>
                </span>
              </label>
            </div>
          </div>
        </aside>

        {/* Right Main Grid: Trendyol Product Cards */}
        <div className="lg:col-span-3">
          {products.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={<LayersIcon className="size-8" />}
                title={t("catalogSection.noResults")}
                description={t("catalogSection.noResultsDesc")}
                action={
                  <Button variant="outline" onClick={handleClearAll} className="mt-4">
                    {t("catalogSection.clearFilters")}
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <Card
                  key={product.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/75 bg-card shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl"
                >
                  {/* Image Area with hover zoom */}
                  <div className="relative aspect-4/3 w-full overflow-hidden bg-surface p-4 flex items-center justify-center">
                    {/* Top Deal / Advantage Badge */}
                    <div className="absolute top-2 left-2 z-10 flex flex-col gap-1">
                      {product.hasDiscount && product.discountRate ? (
                        <Badge variant="deal" className="text-[10px] font-bold shadow-xs">
                          🔥 %{product.discountRate} Tasarruf
                        </Badge>
                      ) : null}
                      {product.sellerCount >= 2 && (
                        <Badge variant="outline" className="bg-background/90 text-[10px] font-semibold border-primary/30 text-primary">
                          {product.sellerCount} Satıcı Teklifi
                        </Badge>
                      )}
                    </div>

                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      loading="lazy"
                      className="size-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />

                    {product.isPlaceholder && (
                      <span className="absolute bottom-2 left-2 rounded-md bg-background/85 px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                        {cardT("placeholderTag")}
                      </span>
                    )}
                  </div>

                  <CardContent className="flex flex-1 flex-col p-4">
                    {/* Brand & Category */}
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-extrabold uppercase tracking-wider text-primary">
                        {product.brand.name}
                      </span>
                      <span>{product.category.name}</span>
                    </div>

                    {/* Product Title */}
                    <h3 className="mt-1 line-clamp-2 text-sm font-bold text-foreground transition-colors group-hover:text-primary">
                      {product.name}
                    </h3>

                    {/* Rating Stars and Count */}
                    <div className="mt-2 flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-amber-500">★ {product.rating}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {cardT("reviewsCount", { count: product.reviewCount })}
                      </span>
                    </div>

                    {/* Delivery & Trust Highlights */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded bg-success/10 px-1.5 py-0.5 font-medium text-success">
                        <CheckCircle2Icon className="size-3" /> {cardT("freeDelivery")}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 font-medium text-muted-foreground">
                        <ZapIcon className="size-3 text-deal" /> {cardT("fastShipping")}
                      </span>
                    </div>

                    {/* Price Section */}
                    <div className="mt-4 pt-3 border-t border-border/50">
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {cardT("lowestPrice")}
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-2">
                        <span className="text-xl font-extrabold text-foreground">
                          {product.formattedMinPrice ?? "—"}
                        </span>
                        {product.formattedOriginalPrice && (
                          <span className="text-xs text-muted-foreground line-through">
                            {product.formattedOriginalPrice}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Multi-Seller Indicator & Compare Button */}
                    <div className="mt-4 pt-2">
                      <Button
                        type="button"
                        onClick={() => setQuickViewProduct(product)}
                        className="w-full h-9 rounded-xl font-semibold text-xs shadow-xs transition-all"
                      >
                        <StoreIcon className="size-3.5 mr-1" />
                        <span>{cardT("viewOffers")} ({product.sellerCount})</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
