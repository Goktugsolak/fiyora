"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  CheckCircle2Icon,
  PackageCheckIcon,
  ShieldCheckIcon,
  StoreIcon,
  TagIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { CatalogProductCard } from "@/server/services/catalog";

export function ProductQuickViewModal({
  product,
  isOpen,
  onClose,
}: {
  product: CatalogProductCard | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("home.quickModal");
  const cardT = useTranslations("home.productCard");

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);

  if (!product) return null;

  const currentVariant =
    product.variants.find((v) => v.id === (selectedVariantId ?? product.variants[0]?.id)) ??
    product.variants[0];

  const currentListings = currentVariant?.listings ?? [];

  const handleSimulateBuy = (sellerName: string, price: string) => {
    toast.success(
      `Demo: "${product.name}" ${sellerName} satıcısından ${price} fiyatla sepete eklendi!`,
      {
        description: "Bu bir bitirme projesi demo simülasyonudur; gerçek ödeme alınmaz.",
      },
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0 sm:rounded-2xl">
        <DialogHeader className="p-6 pb-2 border-b">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  {product.brand.name}
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="text-xs text-muted-foreground">{product.category.name}</span>
                {product.hasDiscount && product.discountRate && (
                  <Badge variant="deal" className="text-[10px] font-bold">
                    %{product.discountRate} Tasarruf
                  </Badge>
                )}
              </div>
              <DialogTitle className="mt-1 text-xl font-bold sm:text-2xl text-foreground">
                {product.name}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs text-muted-foreground">
                ★ {product.rating} ({product.reviewCount} değerlendirme) • {product.sellerCount} farklı
                satıcı teklifi
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {/* Top section: Image + Main Price summary */}
          <div className="grid gap-6 sm:grid-cols-12 items-center">
            <div className="sm:col-span-5 flex justify-center">
              <div className="relative size-48 overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="size-full object-contain"
                />
                {product.isPlaceholder && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {cardT("placeholderTag")}
                  </span>
                )}
              </div>
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div className="rounded-xl border border-border/70 bg-secondary/30 p-4">
                <div className="text-xs font-medium text-muted-foreground">
                  En Uygun Teklif Fiyatı:
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-black text-foreground">
                    {product.formattedMinPrice ?? "—"}
                  </span>
                  {product.formattedOriginalPrice && (
                    <span className="text-sm text-muted-foreground line-through">
                      {product.formattedOriginalPrice}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 text-success font-medium">
                    <CheckCircle2Icon className="size-3.5" /> Ücretsiz Kargo
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <StoreIcon className="size-3.5 text-primary" /> {product.sellerCount} Satıcı
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-primary">
                    <ShieldCheckIcon className="size-3.5" /> Doğrulanmış Mağaza
                  </span>
                </div>
              </div>

              {product.description && (
                <p className="text-xs text-muted-foreground line-clamp-3">
                  {product.description}
                </p>
              )}
            </div>
          </div>

          {/* Variants switcher if product has more than 1 variant */}
          {product.variants.length > 1 && (
            <div className="border-t pt-4">
              <div className="text-xs font-bold text-foreground mb-2 flex items-center gap-1.5">
                <TagIcon className="size-3.5 text-primary" />
                <span>{t("variants")}:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const isSelected = v.id === currentVariant?.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border bg-card hover:bg-secondary/70 text-foreground",
                      )}
                    >
                      {v.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Seller Listings Table */}
          <div className="border-t pt-4">
            <h4 className="text-sm font-bold text-foreground mb-3 flex items-center gap-1.5">
              <StoreIcon className="size-4 text-primary" />
              <span>{t("sellerOffersTitle", { count: currentListings.length })}</span>
            </h4>

            {currentListings.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                Bu varyant için şu anda aktif teklif bulunmuyor.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/60 text-muted-foreground">
                    <tr>
                      <th className="py-2.5 px-3.5 font-semibold">{t("seller")}</th>
                      <th className="py-2.5 px-3.5 font-semibold">{t("stock")}</th>
                      <th className="py-2.5 px-3.5 font-semibold text-right">{t("price")}</th>
                      <th className="py-2.5 px-3.5 text-right font-semibold">{t("action")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {currentListings.map((listing, idx) => {
                      const isBestPrice = idx === 0;

                      return (
                        <tr
                          key={listing.id}
                          className={cn(
                            "transition-colors",
                            isBestPrice ? "bg-deal/5 hover:bg-deal/10" : "hover:bg-muted/40",
                          )}
                        >
                          <td className="py-3 px-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-foreground">
                                {listing.sellerName}
                              </span>
                              {isBestPrice && (
                                <Badge variant="deal" className="text-[10px] font-bold">
                                  {t("bestPriceBadge")}
                                </Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              Onaylı E-Ticaret Satıcısı
                            </span>
                          </td>
                          <td className="py-3 px-3.5">
                            {listing.inStock ? (
                              <span className="inline-flex items-center gap-1 font-medium text-success">
                                <PackageCheckIcon className="size-3.5" />
                                <span>Stokta ({listing.quantity} adet)</span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">Tükendi</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right font-extrabold text-sm text-foreground">
                            {listing.formattedPrice}
                          </td>
                          <td className="py-3 px-3.5 text-right">
                            <Button
                              size="sm"
                              disabled={!listing.inStock}
                              onClick={() => handleSimulateBuy(listing.sellerName, listing.formattedPrice)}
                              className="h-7 px-3 text-[11px]"
                            >
                              {t("simulateBuy")}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Standardized Technical Attributes / Specs */}
          {currentVariant && currentVariant.attributes.length > 0 && (
            <div className="border-t pt-4">
              <h4 className="text-sm font-bold text-foreground mb-3 flex items-center gap-1.5">
                <TagIcon className="size-4 text-primary" />
                <span>{t("specsTitle")}</span>
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {currentVariant.attributes.map((attr) => (
                  <div
                    key={attr.key}
                    className="rounded-lg border border-border/80 bg-surface/50 p-2.5"
                  >
                    <span className="block text-[11px] text-muted-foreground">
                      {attr.label}
                    </span>
                    <span className="block font-bold text-foreground mt-0.5">
                      {attr.displayValue}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
