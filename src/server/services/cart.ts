import "server-only";
import { DEFAULT_CURRENCY, lineTotal, sumMoney, toMoney } from "@/lib/money";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { ConflictError, NotFoundError } from "@/server/errors";
import { parseInput } from "@/server/validation";
import { addToCartSchema, cartQuantitySchema, MAX_CART_LINES, MAX_CART_QUANTITY } from "@/validators/order";

// Signed-in user's cart (ADR-010). Prices are never stored here: every read joins the current
// offer price. Every query is scoped to the actor's own cart (userId in WHERE).

/** Why a line cannot be bought right now (checkout rejects carts with any of these). */
export type CartLineProblem = "UNAVAILABLE" | "OUT_OF_STOCK" | "INSUFFICIENT_STOCK";

export type CartLine = {
  id: string;
  listingId: string;
  quantity: number;
  product: { name: string; slug: string };
  variant: { name: string; sku: string };
  seller: string;
  image: { url: string; alt: string; isPlaceholder: boolean } | null;
  /** Current offer price (numeric(12,2) as text). */
  unitPrice: string;
  lineTotal: string;
  currency: string;
  available: number;
  problem: CartLineProblem | null;
};

/** Flat shipping fee per order (ADR-031). The cart, checkout and order use this single value. */
export const SHIPPING_FEE = "49.90";

export type CartView = {
  lines: CartLine[];
  itemCount: number;
  /** Sum of purchasable lines only. */
  subtotal: string;
  /** SHIPPING_FEE when something is purchasable, otherwise 0. */
  shippingTotal: string;
  total: string;
  currency: string;
  hasProblems: boolean;
};

const lineSelect = {
  id: true,
  quantity: true,
  listing: {
    select: {
      id: true,
      price: true,
      currency: true,
      status: true,
      seller: { select: { name: true, status: true } },
      inventory: { select: { quantity: true } },
      variant: {
        select: {
          name: true,
          sku: true,
          isActive: true,
          product: {
            select: {
              name: true,
              slug: true,
              status: true,
              images: {
                orderBy: { sortOrder: "asc" as const },
                take: 1,
                select: { url: true, alt: true, isPlaceholder: true },
              },
            },
          },
        },
      },
    },
  },
} as const;

type ListingForSale = {
  status: string;
  seller: { status: string };
  variant: { isActive: boolean; product: { status: string } };
};

/** An offer can be bought only if the offer, its seller, variant and product are all live. */
export function isPurchasable(l: ListingForSale): boolean {
  return (
    l.status === "ACTIVE" &&
    l.seller.status === "ACTIVE" &&
    l.variant.isActive &&
    l.variant.product.status === "PUBLISHED"
  );
}

export async function getMyCart(actor: Actor | null): Promise<CartView> {
  assertAuthenticated(actor);
  const items = await getDb().cartItem.findMany({
    where: { cart: { userId: actor.userId } },
    orderBy: { createdAt: "asc" },
    select: lineSelect,
  });

  const lines: CartLine[] = items.map((item) => {
    const l = item.listing;
    const available = l.inventory?.quantity ?? 0;
    const problem: CartLineProblem | null = !isPurchasable(l)
      ? "UNAVAILABLE"
      : available === 0
        ? "OUT_OF_STOCK"
        : available < item.quantity
          ? "INSUFFICIENT_STOCK"
          : null;
    const unitPrice = l.price.toFixed(2);
    return {
      id: item.id,
      listingId: l.id,
      quantity: item.quantity,
      product: { name: l.variant.product.name, slug: l.variant.product.slug },
      variant: { name: l.variant.name, sku: l.variant.sku },
      seller: l.seller.name,
      image: l.variant.product.images[0] ?? null,
      unitPrice,
      lineTotal: lineTotal(unitPrice, item.quantity).toFixed(2),
      currency: l.currency,
      available,
      problem,
    };
  });

  const purchasable = lines.filter((l) => !l.problem);
  const subtotal = sumMoney(purchasable.map((l) => l.lineTotal));
  const shipping = toMoney(purchasable.length ? SHIPPING_FEE : "0");
  return {
    lines,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: subtotal.toFixed(2),
    shippingTotal: shipping.toFixed(2),
    total: subtotal.plus(shipping).toFixed(2),
    currency: lines[0]?.currency ?? DEFAULT_CURRENCY,
    hasProblems: lines.some((l) => l.problem !== null),
  };
}

/** Header badge: number of units in the cart (0 when signed out). */
export async function getMyCartCount(actor: Actor | null): Promise<number> {
  if (!actor) return 0;
  const r = await getDb().cartItem.aggregate({
    where: { cart: { userId: actor.userId } },
    _sum: { quantity: true },
  });
  return r._sum.quantity ?? 0;
}

/** Adds to an existing line (capped at MAX_CART_QUANTITY) or creates one. */
export async function addToCart(actor: Actor | null, raw: unknown): Promise<void> {
  assertAuthenticated(actor);
  const { listingId, quantity } = parseInput(addToCartSchema, raw);
  const db = getDb();

  const listing = await db.sellerListing.findUnique({
    where: { id: listingId },
    select: {
      status: true,
      seller: { select: { status: true } },
      variant: { select: { isActive: true, product: { select: { status: true } } } },
    },
  });
  if (!listing || !isPurchasable(listing)) throw new NotFoundError("listingUnavailable");

  await db.$transaction(async (tx) => {
    const cart = await tx.cart.upsert({
      where: { userId: actor.userId },
      create: { userId: actor.userId },
      update: {},
      select: { id: true, _count: { select: { items: true } } },
    });
    const existing = await tx.cartItem.findUnique({
      where: { cartId_listingId: { cartId: cart.id, listingId } },
      select: { id: true, quantity: true },
    });
    if (existing) {
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity: Math.min(MAX_CART_QUANTITY, existing.quantity + quantity) },
      });
      return;
    }
    if (cart._count.items >= MAX_CART_LINES) throw new ConflictError("cartFull");
    await tx.cartItem.create({ data: { cartId: cart.id, listingId, quantity } });
  });
}

export async function updateCartItem(actor: Actor | null, itemId: string, raw: unknown): Promise<void> {
  assertAuthenticated(actor);
  const { quantity } = parseInput(cartQuantitySchema, raw);
  const r = await getDb().cartItem.updateMany({
    where: { id: itemId, cart: { userId: actor.userId } },
    data: { quantity },
  });
  if (r.count === 0) throw new NotFoundError();
}

export async function removeCartItem(actor: Actor | null, itemId: string): Promise<void> {
  assertAuthenticated(actor);
  const r = await getDb().cartItem.deleteMany({ where: { id: itemId, cart: { userId: actor.userId } } });
  if (r.count === 0) throw new NotFoundError();
}
