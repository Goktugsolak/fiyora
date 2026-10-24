import "server-only";
import { DEFAULT_CURRENCY, toMoney } from "@/lib/money";
import type { Actor } from "@/server/auth/permissions";
import { assertAuthenticated } from "@/server/auth/permissions";
import { assertCanManageSeller } from "@/server/auth/seller-access";
import { getDb } from "@/server/db/client";
import { withUniqueConflict } from "@/server/db/errors";
import { ConflictError, NotFoundError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import { listingCreateSchema, listingStatusSchema } from "@/validators/catalog";

/**
 * Creates an offer with its stock record and, in the same transaction, the first PriceHistory row
 * (ADR-008) and — if stock > 0 — the INITIAL InventoryMovement. Price/stock changes after creation
 * go through pricingService / inventoryService (Phase 4).
 */
export async function createListing(actor: Actor | null, sellerId: string, raw: unknown) {
  assertAuthenticated(actor);
  const input = parseInput(listingCreateSchema, raw);
  const price = toMoney(input.price);

  // The denial audit must survive the failed transaction, so authorization runs first.
  await assertCanManageSeller(getDb(), actor, sellerId, "listing.create");

  const listing = await withUniqueConflict("listingExists", () =>
    getDb().$transaction(async (tx) => {
      const [seller, variant] = await Promise.all([
        tx.seller.findUnique({ where: { id: sellerId }, select: { status: true } }),
        tx.productVariant.findUnique({ where: { id: input.variantId }, select: { isActive: true } }),
      ]);
      if (!seller) throw new NotFoundError();
      if (seller.status !== "ACTIVE") throw new ConflictError("sellerSuspended");
      if (!variant) throw new NotFoundError("variantNotFound");
      if (!variant.isActive) throw new ConflictError("variantInactive");

      const created = await tx.sellerListing.create({
        data: {
          sellerId,
          variantId: input.variantId,
          sellerSku: input.sellerSku ?? null,
          price: price.toFixed(2),
          currency: DEFAULT_CURRENCY,
          status: input.status,
          inventory: { create: { quantity: input.initialStock } },
          priceHistory: {
            create: {
              price: price.toFixed(2),
              previousPrice: null,
              currency: DEFAULT_CURRENCY,
              source: "INITIAL",
              changedById: actor.userId,
            },
          },
        },
        select: { id: true, inventory: { select: { id: true } } },
      });
      if (input.initialStock > 0 && created.inventory) {
        await tx.inventoryMovement.create({
          data: {
            inventoryId: created.inventory.id,
            delta: input.initialStock,
            quantityAfter: input.initialStock,
            reason: "INITIAL",
            actorId: actor.userId,
          },
        });
      }
      await recordAudit(
        {
          actorId: actor.userId,
          action: "listing.create",
          entityType: "listing",
          entityId: created.id,
          metadata: { sellerId, variantId: input.variantId },
        },
        tx,
      );
      return { id: created.id };
    }),
  );
  return listing;
}

export async function setListingStatus(actor: Actor | null, listingId: string, raw: unknown) {
  assertAuthenticated(actor);
  const { status } = parseInput(listingStatusSchema, raw);
  const db = getDb();
  const listing = await db.sellerListing.findUnique({
    where: { id: listingId },
    select: { sellerId: true, status: true },
  });
  if (!listing) throw new NotFoundError();
  await assertCanManageSeller(db, actor, listing.sellerId, "listing.status");
  if (listing.status === status) return;

  await db.$transaction(async (tx) => {
    await tx.sellerListing.update({ where: { id: listingId }, data: { status } });
    await recordAudit(
      {
        actorId: actor.userId,
        action: "listing.status",
        entityType: "listing",
        entityId: listingId,
        metadata: { from: listing.status, to: status },
      },
      tx,
    );
  });
}

/** Variants that can receive a new offer from this seller (active, no existing listing). */
export async function listVariantsForNewListing(actor: Actor | null, sellerId: string) {
  assertAuthenticated(actor);
  const db = getDb();
  await assertCanManageSeller(db, actor, sellerId, "listing.variants");
  return db.productVariant.findMany({
    where: { isActive: true, product: { status: { not: "ARCHIVED" } }, listings: { none: { sellerId } } },
    orderBy: [{ product: { name: "asc" } }, { name: "asc" }],
    take: 500,
    select: { id: true, sku: true, name: true, product: { select: { name: true } } },
  });
}
