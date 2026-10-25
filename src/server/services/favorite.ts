import "server-only";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";

// A customer's saved products. Every query has userId in WHERE; there is no way to read or change
// someone else's favorites. Only published products can be added.

export const MAX_FAVORITES = 200;

export type FavoriteItem = {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  image: { url: string; alt: string; isPlaceholder: boolean } | null;
  /** Lowest active offer now (null = no active offer or the product is no longer published). */
  minPrice: string | null;
  published: boolean;
  addedAt: Date;
};

export async function listMyFavorites(actor: Actor | null): Promise<FavoriteItem[]> {
  assertAuthenticated(actor);
  const rows = await getDb().favorite.findMany({
    where: { userId: actor.userId },
    orderBy: { createdAt: "desc" },
    take: MAX_FAVORITES,
    select: {
      createdAt: true,
      product: {
        select: {
          id: true,
          slug: true,
          name: true,
          status: true,
          brand: { select: { name: true } },
          images: {
            orderBy: { sortOrder: "asc" },
            take: 1,
            select: { url: true, alt: true, isPlaceholder: true },
          },
          variants: {
            where: { isActive: true },
            select: {
              listings: {
                where: { status: "ACTIVE", seller: { status: "ACTIVE" } },
                orderBy: { price: "asc" },
                take: 1,
                select: { price: true },
              },
            },
          },
        },
      },
    },
  });
  return rows.map(({ createdAt, product: p }) => {
    const prices = p.variants.flatMap((v) => v.listings.map((l) => l.price));
    const min = prices.reduce<(typeof prices)[number] | null>(
      (m, x) => (m === null || x.lt(m) ? x : m),
      null,
    );
    const published = p.status === "PUBLISHED";
    return {
      productId: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand.name,
      image: p.images[0] ?? null,
      minPrice: published && min ? min.toFixed(2) : null,
      published,
      addedAt: createdAt,
    };
  });
}

export async function isFavorite(actor: Actor | null, productId: string): Promise<boolean> {
  if (!actor) return false;
  const row = await getDb().favorite.findUnique({
    where: { userId_productId: { userId: actor.userId, productId } },
    select: { id: true },
  });
  return row !== null;
}

/** Idempotent: adding twice keeps one row. */
export async function addFavorite(actor: Actor | null, productId: string): Promise<void> {
  assertAuthenticated(actor);
  const db = getDb();
  const product = await db.product.findFirst({
    where: { id: productId, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!product) throw new NotFoundError();
  const count = await db.favorite.count({ where: { userId: actor.userId } });
  if (count >= MAX_FAVORITES) return;
  await db.favorite.upsert({
    where: { userId_productId: { userId: actor.userId, productId } },
    create: { userId: actor.userId, productId },
    update: {},
  });
}

/** Removes only the caller's own row; removing something not saved is a no-op. */
export async function removeFavorite(actor: Actor | null, productId: string): Promise<void> {
  assertAuthenticated(actor);
  await getDb().favorite.deleteMany({ where: { userId: actor.userId, productId } });
}
