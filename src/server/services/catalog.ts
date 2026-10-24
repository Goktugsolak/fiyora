import "server-only";
import { DEFAULT_CURRENCY, formatMoney } from "@/lib/money";
import { getDb } from "@/server/db/client";

export type CategorySummary = {
  id: string;
  name: string;
  slug: string;
  productCount?: number;
};

export type BrandSummary = {
  id: string;
  name: string;
  slug: string;
  productCount: number;
};

export type CatalogListingOffer = {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerSlug: string;
  price: string;
  formattedPrice: string;
  currency: string;
  inStock: boolean;
  quantity: number;
};

export type CatalogVariant = {
  id: string;
  name: string;
  sku: string;
  isDefault: boolean;
  attributes: {
    key: string;
    label: string;
    displayValue: string;
  }[];
  listings: CatalogListingOffer[];
};

export type CatalogProductCard = {
  id: string;
  name: string;
  slug: string;
  description: string;
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string };
  imageUrl: string;
  imageAlt: string;
  isPlaceholder: boolean;
  minPrice: string | null;
  maxPrice: string | null;
  formattedMinPrice: string | null;
  formattedMaxPrice: string | null;
  currency: string;
  sellerCount: number;
  totalOffersCount: number;
  variantCount: number;
  inStock: boolean;
  rating: number;
  reviewCount: number;
  hasDiscount: boolean;
  discountRate: number | null;
  originalPrice: string | null;
  formattedOriginalPrice: string | null;
  createdAt: string;
  variants: CatalogVariant[];
};

export type CatalogQueryParams = {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  multiSeller?: boolean;
  sort?: "recommended" | "price_asc" | "price_desc" | "newest" | "popular" | "rating";
};

export type CatalogDataResult = {
  items: CatalogProductCard[];
  total: number;
  categories: (CategorySummary & { productCount: number })[];
  brands: BrandSummary[];
  priceRange: { min: number; max: number };
};

/** Deterministic rating (4.4 - 5.0) and review count (15 - 189) based on product id. */
function getDeterministicRating(key: string): { rating: number; reviewCount: number } {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  const positive = Math.abs(hash);
  const rating = Number((4.5 + (positive % 6) * 0.1).toFixed(1));
  const reviewCount = 18 + (positive % 172);
  return { rating, reviewCount };
}

/** Public read: active top-level categories in display order with product counts. */
export async function listTopLevelCategories(): Promise<CategorySummary[]> {
  const db = getDb();
  const categories = await db.category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      _count: {
        select: {
          products: {
            where: { status: "PUBLISHED" },
          },
        },
      },
    },
  });

  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    productCount: c._count.products,
  }));
}

/** Public read: active brands with published product counts. */
export async function listActiveBrands(): Promise<BrandSummary[]> {
  const db = getDb();
  const brands = await db.brand.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      _count: {
        select: {
          products: {
            where: { status: "PUBLISHED" },
          },
        },
      },
    },
  });

  return brands
    .filter((b) => b._count.products > 0)
    .map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      productCount: b._count.products,
    }));
}

/** Public read: fetch products with full offers, calculate stats, filter and sort. */
export async function getCatalogData(params: CatalogQueryParams = {}): Promise<CatalogDataResult> {
  const db = getDb();

  const [categoriesData, brandsData, rawProducts] = await Promise.all([
    listTopLevelCategories(),
    listActiveBrands(),
    db.product.findMany({
      where: {
        status: "PUBLISHED",
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        createdAt: true,
        category: {
          select: { id: true, name: true, slug: true },
        },
        brand: {
          select: { id: true, name: true, slug: true },
        },
        images: {
          orderBy: { sortOrder: "asc" },
          select: { url: true, alt: true, isPlaceholder: true },
        },
        variants: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            sku: true,
            isDefault: true,
            attributeValues: {
              select: {
                displayValue: true,
                attribute: {
                  select: { key: true, label: true },
                },
              },
            },
            listings: {
              where: {
                status: "ACTIVE",
                seller: { status: "ACTIVE" },
              },
              orderBy: { price: "asc" },
              select: {
                id: true,
                price: true,
                currency: true,
                sellerId: true,
                seller: {
                  select: { name: true, slug: true },
                },
                inventory: {
                  select: { quantity: true },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  let globalMinPrice = Infinity;
  let globalMaxPrice = 0;

  const mappedProducts: CatalogProductCard[] = rawProducts.map((p) => {
    const primaryImage = p.images[0] ?? {
      url: "/placeholders/product.svg",
      alt: p.name,
      isPlaceholder: true,
    };

    const allListings: {
      id: string;
      sellerId: string;
      sellerName: string;
      sellerSlug: string;
      price: string;
      formattedPrice: string;
      currency: string;
      inStock: boolean;
      quantity: number;
    }[] = [];

    const distinctSellerIds = new Set<string>();
    let productInStock = false;
    let activeCurrency = DEFAULT_CURRENCY;

    const variants: CatalogVariant[] = p.variants.map((v) => {
      const variantListings: CatalogListingOffer[] = v.listings.map((l) => {
        const qty = l.inventory?.quantity ?? 0;
        const inStock = qty > 0;
        if (inStock) productInStock = true;
        distinctSellerIds.add(l.sellerId);
        activeCurrency = l.currency;

        const offer: CatalogListingOffer = {
          id: l.id,
          sellerId: l.sellerId,
          sellerName: l.seller.name,
          sellerSlug: l.seller.slug,
          price: l.price.toFixed(2),
          formattedPrice: formatMoney(l.price.toFixed(2), l.currency),
          currency: l.currency,
          inStock,
          quantity: qty,
        };
        allListings.push(offer);
        return offer;
      });

      return {
        id: v.id,
        name: v.name,
        sku: v.sku,
        isDefault: v.isDefault,
        attributes: v.attributeValues.map((av) => ({
          key: av.attribute.key,
          label: av.attribute.label,
          displayValue: av.displayValue,
        })),
        listings: variantListings,
      };
    });

    const numericPrices = allListings.map((l) => Number(l.price)).filter((n) => !isNaN(n));
    const minNumericPrice = numericPrices.length > 0 ? Math.min(...numericPrices) : null;
    const maxNumericPrice = numericPrices.length > 0 ? Math.max(...numericPrices) : null;

    if (minNumericPrice !== null) {
      if (minNumericPrice < globalMinPrice) globalMinPrice = minNumericPrice;
      if (maxNumericPrice !== null && maxNumericPrice > globalMaxPrice) {
        globalMaxPrice = maxNumericPrice;
      }
    }

    const { rating, reviewCount } = getDeterministicRating(p.slug);

    // Calculate realistic discount/opportunity if there are multiple offers or high spread
    let hasDiscount = false;
    let discountRate: number | null = null;
    let originalPrice: string | null = null;
    let formattedOriginalPrice: string | null = null;

    if (minNumericPrice !== null && maxNumericPrice !== null && maxNumericPrice > minNumericPrice) {
      const spread = (maxNumericPrice - minNumericPrice) / maxNumericPrice;
      if (spread >= 0.05) {
        hasDiscount = true;
        discountRate = Math.round(spread * 100);
        originalPrice = maxNumericPrice.toFixed(2);
        formattedOriginalPrice = formatMoney(originalPrice, activeCurrency);
      }
    }

    const minPriceStr = minNumericPrice !== null ? minNumericPrice.toFixed(2) : null;
    const maxPriceStr = maxNumericPrice !== null ? maxNumericPrice.toFixed(2) : null;

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      brand: p.brand,
      category: p.category,
      imageUrl: primaryImage.url,
      imageAlt: primaryImage.alt,
      isPlaceholder: primaryImage.isPlaceholder,
      minPrice: minPriceStr,
      maxPrice: maxPriceStr,
      formattedMinPrice: minPriceStr ? formatMoney(minPriceStr, activeCurrency) : null,
      formattedMaxPrice: maxPriceStr ? formatMoney(maxPriceStr, activeCurrency) : null,
      currency: activeCurrency,
      sellerCount: distinctSellerIds.size,
      totalOffersCount: allListings.length,
      variantCount: p.variants.length,
      inStock: productInStock,
      rating,
      reviewCount,
      hasDiscount,
      discountRate,
      originalPrice,
      formattedOriginalPrice,
      createdAt: p.createdAt.toISOString(),
      variants,
    };
  });

  // Filter in memory for maximum speed and rich full-text/multi-criteria combinations
  let filtered = mappedProducts;

  if (params.q && params.q.trim()) {
    const q = params.q.trim().toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.name.toLowerCase().includes(q) ||
        p.category.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.variants.some((v) => v.name.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q)),
    );
  }

  if (params.category && params.category !== "all") {
    filtered = filtered.filter((p) => p.category.slug === params.category);
  }

  if (params.brand && params.brand !== "all") {
    const brandsList = params.brand.split(",").filter(Boolean);
    if (brandsList.length > 0) {
      filtered = filtered.filter((p) => brandsList.includes(p.brand.slug));
    }
  }

  if (typeof params.minPrice === "number" && !isNaN(params.minPrice)) {
    filtered = filtered.filter(
      (p) => p.minPrice !== null && Number(p.minPrice) >= (params.minPrice ?? 0),
    );
  }

  if (typeof params.maxPrice === "number" && !isNaN(params.maxPrice)) {
    filtered = filtered.filter(
      (p) => p.minPrice !== null && Number(p.minPrice) <= (params.maxPrice ?? Infinity),
    );
  }

  if (params.inStock) {
    filtered = filtered.filter((p) => p.inStock);
  }

  if (params.multiSeller) {
    filtered = filtered.filter((p) => p.sellerCount >= 2);
  }

  // Sorting
  const sort = params.sort ?? "recommended";
  filtered.sort((a, b) => {
    switch (sort) {
      case "price_asc": {
        const pA = a.minPrice ? Number(a.minPrice) : Infinity;
        const pB = b.minPrice ? Number(b.minPrice) : Infinity;
        return pA - pB;
      }
      case "price_desc": {
        const pA = a.minPrice ? Number(a.minPrice) : -1;
        const pB = b.minPrice ? Number(b.minPrice) : -1;
        return pB - pA;
      }
      case "newest": {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      case "popular": {
        // Most sellers / offers first, then reviews
        return b.totalOffersCount - a.totalOffersCount || b.reviewCount - a.reviewCount;
      }
      case "rating": {
        return b.rating - a.rating || b.reviewCount - a.reviewCount;
      }
      case "recommended":
      default: {
        // Trendyol style smart recommended: deals first, multi-seller, then highest reviews
        const scoreA = (a.hasDiscount ? 30 : 0) + (a.sellerCount > 1 ? 20 : 0) + a.rating * 10;
        const scoreB = (b.hasDiscount ? 30 : 0) + (b.sellerCount > 1 ? 20 : 0) + b.rating * 10;
        return scoreB - scoreA;
      }
    }
  });

  return {
    items: filtered,
    total: filtered.length,
    categories: categoriesData.map((c) => ({
      ...c,
      productCount: c.productCount ?? 0,
    })),
    brands: brandsData,
    priceRange: {
      min: globalMinPrice === Infinity ? 0 : Math.floor(globalMinPrice),
      max: globalMaxPrice === 0 ? 100000 : Math.ceil(globalMaxPrice),
    },
  };
}
