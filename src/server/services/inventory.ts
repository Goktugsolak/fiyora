import "server-only";
import type { InventoryMovementReason, Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/server/auth/guard";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { assertCanManageSeller } from "@/server/auth/seller-access";
import { getDb } from "@/server/db/client";
import { InsufficientStockError, NotFoundError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import { lowStockThresholdSchema, stockAdjustSchema } from "@/validators/inventory";

export type StockChange = {
  listingId: string;
  delta: number;
  reason: InventoryMovementReason;
  actorId: string | null;
  note?: string | null;
  /** Set by checkout (SALE) and order cancellation (ORDER_CANCELLED). */
  orderId?: string | null;
};

/**
 * Atomic stock change + ledger row, inside the caller's transaction (ADR-007).
 * A single conditional UPDATE does the check and the write, so concurrent decrements can never
 * drive quantity below zero (no read-then-write). Throws InsufficientStockError otherwise.
 * Checkout (Phase 6) reuses this with reason SALE.
 */
export async function applyStockChange(tx: Prisma.TransactionClient, change: StockChange) {
  if (!Number.isInteger(change.delta) || change.delta === 0) {
    throw new RangeError("Stok değişimi sıfırdan farklı bir tam sayı olmalı");
  }
  const updated = await tx.$queryRaw<{ id: string; quantity: number }[]>`
    UPDATE inventory
       SET quantity = quantity + ${change.delta}, updated_at = now()
     WHERE listing_id = ${change.listingId} AND quantity + ${change.delta} >= 0
 RETURNING id, quantity`;
  const row = updated[0];
  if (!row) {
    const exists = await tx.inventory.findUnique({
      where: { listingId: change.listingId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundError();
    throw new InsufficientStockError();
  }
  await tx.inventoryMovement.create({
    data: {
      inventoryId: row.id,
      delta: change.delta,
      quantityAfter: row.quantity,
      reason: change.reason,
      actorId: change.actorId,
      note: change.note ?? null,
      orderId: change.orderId ?? null,
    },
  });
  return { quantity: row.quantity };
}

/** Manual stock adjustment by an admin or the owning seller. */
export async function adjustStock(actor: Actor | null, listingId: string, raw: unknown) {
  assertAuthenticated(actor);
  const input = parseInput(stockAdjustSchema, raw);
  const db = getDb();
  const listing = await db.sellerListing.findUnique({ where: { id: listingId }, select: { sellerId: true } });
  if (!listing) throw new NotFoundError();
  await assertCanManageSeller(db, actor, listing.sellerId, "stock.adjust");

  return db.$transaction(async (tx) => {
    const result = await applyStockChange(tx, {
      listingId,
      delta: input.delta,
      reason: input.reason,
      actorId: actor.userId,
      note: input.note,
    });
    await recordAudit(
      {
        actorId: actor.userId,
        action: "stock.adjust",
        entityType: "listing",
        entityId: listingId,
        metadata: { delta: input.delta, reason: input.reason, quantityAfter: result.quantity },
      },
      tx,
    );
    return result;
  });
}

export async function setLowStockThreshold(actor: Actor | null, listingId: string, raw: unknown) {
  assertAuthenticated(actor);
  const { threshold } = parseInput(lowStockThresholdSchema, raw);
  const db = getDb();
  const listing = await db.sellerListing.findUnique({ where: { id: listingId }, select: { sellerId: true } });
  if (!listing) throw new NotFoundError();
  await assertCanManageSeller(db, actor, listing.sellerId, "stock.threshold");
  await db.inventory.update({ where: { listingId }, data: { lowStockThreshold: threshold } });
}

export type LowStockRow = {
  listingId: string;
  quantity: number;
  threshold: number;
  sellerId: string;
  sellerName: string;
  productId: string;
  productName: string;
  variantName: string;
  sku: string;
  /** numeric(12,2) as text ("1299.90"), ready for client components. */
  price: string;
  currency: string;
};

/** Active offers at or below their low-stock threshold (admin view). */
export async function listLowStock(actor: Actor | null, limit = 100): Promise<LowStockRow[]> {
  await requireAdmin(actor, "stock.lowList");
  // Column-to-column comparison is not expressible in Prisma's where; parameterized raw SQL.
  return getDb().$queryRaw<LowStockRow[]>`
    SELECT l.id AS "listingId", i.quantity, i.low_stock_threshold AS threshold,
           s.id AS "sellerId", s.name AS "sellerName",
           p.id AS "productId", p.name AS "productName", v.name AS "variantName", v.sku,
           l.price::text AS price, l.currency
      FROM inventory i
      JOIN seller_listing l ON l.id = i.listing_id
      JOIN seller s ON s.id = l.seller_id
      JOIN product_variant v ON v.id = l.variant_id
      JOIN product p ON p.id = v.product_id
     WHERE l.status = 'ACTIVE' AND i.quantity <= i.low_stock_threshold
     ORDER BY i.quantity ASC, p.name ASC
     LIMIT ${limit}`;
}

/** Latest ledger rows across all offers (admin) — the audit trail of who changed stock and why. */
export async function listRecentMovements(actor: Actor | null, limit = 50) {
  await requireAdmin(actor, "stock.movements");
  return getDb().inventoryMovement.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      delta: true,
      quantityAfter: true,
      reason: true,
      note: true,
      createdAt: true,
      actor: { select: { name: true } },
      inventory: {
        select: {
          listing: {
            select: {
              seller: { select: { name: true } },
              variant: { select: { name: true, product: { select: { id: true, name: true } } } },
            },
          },
        },
      },
    },
  });
}
