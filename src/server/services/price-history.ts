import "server-only";
import { buildLowestPriceSeries, type PricePoint } from "@/lib/price-series";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { recentPriceChangesQuerySchema } from "@/validators/inventory";

export const HISTORY_WINDOW_DAYS = 365;

export type VariantPriceHistory = {
  variantId: string;
  variantName: string;
  currency: string;
  /** Lowest active-offer price as a step series over the last year (plus the value in force before). */
  points: PricePoint[];
  activeOffers: number;
};

/**
 * Real price history for a product's variants, built only from PriceHistory rows of the variants'
 * currently ACTIVE offers. Unpublished products are visible to admins only.
 * Known simplification: listing status changes are not historized, so a paused offer drops out of
 * the past series too (documented in docs/DATABASE_DESIGN.md).
 */
export async function getProductPriceHistory(
  actor: Actor | null,
  productId: string,
): Promise<VariantPriceHistory[]> {
  const db = getDb();
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      status: true,
      variants: {
        where: { isActive: true },
        select: { id: true, name: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!product) throw new NotFoundError();
  if (product.status !== "PUBLISHED")
    await requireAdmin(actor, "price.history.unpublished", { type: "product", id: productId });

  const since = new Date(Date.now() - HISTORY_WINDOW_DAYS * 86_400_000);
  const result: VariantPriceHistory[] = [];

  for (const variant of product.variants) {
    const listings = await db.sellerListing.findMany({
      where: { variantId: variant.id, status: "ACTIVE" },
      select: { id: true, currency: true },
    });
    const ids = listings.map((l) => l.id);
    if (ids.length === 0) {
      result.push({
        variantId: variant.id,
        variantName: variant.name,
        currency: "TRY",
        points: [],
        activeOffers: 0,
      });
      continue;
    }
    const [inWindow, before] = await Promise.all([
      db.priceHistory.findMany({
        where: { listingId: { in: ids }, changedAt: { gte: since } },
        orderBy: { changedAt: "asc" },
        select: { listingId: true, price: true, changedAt: true },
      }),
      // The price each listing had when the window opened.
      db.priceHistory.findMany({
        where: { listingId: { in: ids }, changedAt: { lt: since } },
        orderBy: { changedAt: "desc" },
        distinct: ["listingId"],
        select: { listingId: true, price: true, changedAt: true },
      }),
    ]);
    const rows = [...before, ...inWindow].map((r) => ({
      listingId: r.listingId,
      price: r.price.toFixed(2),
      changedAt: r.changedAt,
    }));
    result.push({
      variantId: variant.id,
      variantName: variant.name,
      currency: listings[0]!.currency,
      points: buildLowestPriceSeries(rows),
      activeOffers: ids.length,
    });
  }
  return result;
}

/** True when any price row of the product came from the demo seed (so the UI can say so). */
export async function productHasSeedPriceData(productId: string): Promise<boolean> {
  const count = await getDb().priceHistory.count({
    where: { source: "SEED", listing: { variant: { productId } } },
  });
  return count > 0;
}

/** Paginated feed of real price changes (admin /admin/prices). INITIAL/SEED rows included, labeled by source. */
export async function listRecentPriceChanges(actor: Actor | null, rawQuery: unknown) {
  await requireAdmin(actor, "price.list");
  const query = recentPriceChangesQuerySchema.parse(rawQuery ?? {});
  const db = getDb();
  const [total, rows] = await Promise.all([
    db.priceHistory.count(),
    db.priceHistory.findMany({
      orderBy: [{ changedAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        price: true,
        previousPrice: true,
        currency: true,
        source: true,
        changedAt: true,
        changedBy: { select: { name: true } },
        listing: {
          select: {
            seller: { select: { id: true, name: true } },
            variant: { select: { name: true, product: { select: { id: true, name: true } } } },
          },
        },
      },
    }),
  ]);
  return {
    items: rows,
    total,
    page: query.page,
    pageSize: query.pageSize,
    pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}
