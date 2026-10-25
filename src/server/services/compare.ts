import "server-only";
import { MAX_COMPARE } from "@/lib/compare";
import { getDb } from "@/server/db/client";

// Comparison of up to MAX_COMPARE variants (ADR-009: the list lives in the browser/URL; the table is
// always built from current database rows). Published products and active variants only.

export type CompareItem = {
  variantId: string;
  sku: string;
  variantName: string;
  product: { name: string; slug: string; warrantyMonths: number | null };
  brand: string;
  category: string;
  image: { url: string; alt: string; isPlaceholder: boolean } | null;
  /** Cheapest active offer: which listing (and seller) the price comes from. */
  bestOffer: { listingId: string; seller: string; price: string; currency: string } | null;
  offerCount: number;
  inStock: boolean;
};

export type CompareRow = {
  key: string;
  label: string;
  /** One cell per item, in item order; null = the variant has no value for this attribute. */
  values: (string | null)[];
  /**
   * True when at least two items have a value and those values differ. Missing values are never
   * treated as equal to anything (or to each other).
   */
  differs: boolean;
};

export type Comparison = { items: CompareItem[]; rows: CompareRow[]; missingIds: string[] };

export async function getComparison(variantIds: readonly string[]): Promise<Comparison> {
  const ids = [...new Set(variantIds)].slice(0, MAX_COMPARE);
  if (ids.length === 0) return { items: [], rows: [], missingIds: [] };

  const variants = await getDb().productVariant.findMany({
    where: { id: { in: ids }, isActive: true, product: { status: "PUBLISHED" } },
    select: {
      id: true,
      sku: true,
      name: true,
      product: {
        select: {
          name: true,
          slug: true,
          warrantyMonths: true,
          brand: { select: { name: true } },
          category: {
            select: { name: true, attributes: { select: { attributeId: true, sortOrder: true } } },
          },
          images: {
            orderBy: { sortOrder: "asc" },
            take: 1,
            select: { url: true, alt: true, isPlaceholder: true },
          },
        },
      },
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
          seller: { select: { name: true } },
          inventory: { select: { quantity: true } },
        },
      },
    },
  });

  // Keep the order the user chose.
  const byId = new Map(variants.map((v) => [v.id, v]));
  const ordered = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));

  const items: CompareItem[] = ordered.map((v) => {
    const best = v.listings[0];
    return {
      variantId: v.id,
      sku: v.sku,
      variantName: v.name,
      product: { name: v.product.name, slug: v.product.slug, warrantyMonths: v.product.warrantyMonths },
      brand: v.product.brand.name,
      category: v.product.category.name,
      image: v.product.images[0] ?? null,
      bestOffer: best
        ? {
            listingId: best.id,
            seller: best.seller.name,
            price: best.price.toFixed(2),
            currency: best.currency,
          }
        : null,
      offerCount: v.listings.length,
      inStock: v.listings.some((l) => (l.inventory?.quantity ?? 0) > 0),
    };
  });

  // Attribute rows: union of all items' attributes, in the first item's category order, then label.
  const order = new Map(
    ordered[0]?.product.category.attributes.map((a) => [a.attributeId, a.sortOrder]) ?? [],
  );
  const attrs = new Map<string, { key: string; label: string; sort: number }>();
  for (const v of ordered) {
    for (const av of v.attributeValues) {
      attrs.set(av.attribute.id, {
        key: av.attribute.key,
        label: av.attribute.label,
        sort: order.get(av.attribute.id) ?? 999,
      });
    }
  }
  const rows: CompareRow[] = [...attrs.entries()]
    .sort(([, a], [, b]) => a.sort - b.sort || a.label.localeCompare(b.label, "tr"))
    .map(([attributeId, a]) => {
      const values = ordered.map(
        (v) => v.attributeValues.find((av) => av.attribute.id === attributeId)?.displayValue ?? null,
      );
      return { key: a.key, label: a.label, values, differs: valuesDiffer(values) };
    });

  return { items, rows, missingIds: ids.filter((id) => !byId.has(id)) };
}

/** Differs only among present values; missing cells neither match nor differ. */
export function valuesDiffer(values: readonly (string | null)[]): boolean {
  const present = values.filter((v): v is string => v !== null);
  return present.length >= 2 && new Set(present).size > 1;
}
