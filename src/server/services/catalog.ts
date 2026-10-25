import "server-only";
import { cache } from "react";
import { getDb } from "@/server/db/client";

// Public catalog reads (published data only, no actor needed). Search lives in services/search.ts.
// Nothing here invents data: no ratings, reviews or "discounts" exist in the model, so none are shown.

export type CategorySummary = {
  id: string;
  name: string;
  slug: string;
  productCount: number;
};

/** Active top-level categories in display order with published product counts. */
export async function listTopLevelCategories(): Promise<CategorySummary[]> {
  const categories = await getDb().category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      _count: { select: { products: { where: { status: "PUBLISHED" } } } },
    },
  });
  return categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, productCount: c._count.products }));
}

/** Cheap existence check for /categories/[slug]. */
export const getActiveCategory = cache(async (slug: string) => {
  return getDb().category.findFirst({
    where: { slug, isActive: true },
    select: { id: true, name: true, slug: true },
  });
});

/** Real counts for the home page (no rounded-up marketing numbers). */
export async function getCatalogStats() {
  const db = getDb();
  const [products, offers, sellers, priceChanges] = await Promise.all([
    db.product.count({ where: { status: "PUBLISHED" } }),
    db.sellerListing.count({
      where: {
        status: "ACTIVE",
        seller: { status: "ACTIVE" },
        variant: { product: { status: "PUBLISHED" } },
      },
    }),
    db.seller.count({ where: { status: "ACTIVE" } }),
    db.priceHistory.count(),
  ]);
  return { products, offers, sellers, priceChanges };
}

export type ProductOffer = {
  listingId: string;
  seller: { name: string; slug: string };
  price: string;
  currency: string;
  /** A missing inventory row counts as 0. */
  quantity: number;
  lowStock: boolean;
};

export type ProductVariantDetail = {
  id: string;
  sku: string;
  name: string;
  isDefault: boolean;
  attributes: { key: string; label: string; value: string }[];
  /** Active offers of active sellers, cheapest first. */
  offers: ProductOffer[];
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  description: string;
  warrantyMonths: number | null;
  brand: { name: string; slug: string };
  category: { name: string; slug: string };
  images: { url: string; alt: string; isPlaceholder: boolean }[];
  variants: ProductVariantDetail[];
};

/** Cheap existence check (published only) used before rendering the product page. */
export async function getPublishedProductId(slug: string): Promise<string | null> {
  const p = await getDb().product.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true } });
  return p?.id ?? null;
}

/** Published product with variants, attributes (category order) and offers. null if not visible. */
export const getPublishedProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  const p = await getDb().product.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      warrantyMonths: true,
      categoryId: true,
      brand: { select: { name: true, slug: true } },
      category: {
        select: {
          name: true,
          slug: true,
          attributes: { select: { attributeId: true, sortOrder: true } },
        },
      },
      images: { orderBy: { sortOrder: "asc" }, select: { url: true, alt: true, isPlaceholder: true } },
      variants: {
        where: { isActive: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          sku: true,
          name: true,
          isDefault: true,
          attributeValues: {
            select: { displayValue: true, attribute: { select: { id: true, key: true, label: true } } },
          },
          listings: {
            where: { status: "ACTIVE", seller: { status: "ACTIVE" } },
            orderBy: [{ price: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              price: true,
              currency: true,
              seller: { select: { name: true, slug: true } },
              inventory: { select: { quantity: true, lowStockThreshold: true } },
            },
          },
        },
      },
    },
  });
  if (!p) return null;

  const order = new Map(p.category.attributes.map((a) => [a.attributeId, a.sortOrder]));
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    warrantyMonths: p.warrantyMonths,
    brand: p.brand,
    category: { name: p.category.name, slug: p.category.slug },
    images: p.images,
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      name: v.name,
      isDefault: v.isDefault,
      attributes: [...v.attributeValues]
        .sort((a, b) => (order.get(a.attribute.id) ?? 999) - (order.get(b.attribute.id) ?? 999))
        .map((a) => ({ key: a.attribute.key, label: a.attribute.label, value: a.displayValue })),
      offers: v.listings.map((l) => {
        const quantity = l.inventory?.quantity ?? 0;
        return {
          listingId: l.id,
          seller: l.seller,
          price: l.price.toFixed(2),
          currency: l.currency,
          quantity,
          lowStock: quantity > 0 && quantity <= (l.inventory?.lowStockThreshold ?? 0),
        };
      }),
    })),
  };
});
