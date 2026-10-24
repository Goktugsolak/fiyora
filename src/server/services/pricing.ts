import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { toMoney } from "@/lib/money";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { assertCanManageSeller } from "@/server/auth/seller-access";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import { priceChangeSchema } from "@/validators/inventory";

export type PriceChangeResult = { changed: boolean; previousPrice: string; price: string };

/**
 * The only way a listing price changes (ADR-008). In one transaction:
 *   1. lock the listing row (SELECT … FOR UPDATE) so concurrent changes serialize,
 *   2. update SellerListing.price,
 *   3. append PriceHistory with the locked previous price,
 *   4. audit.
 * Same-price submissions are a no-op (no history row).
 */
export async function changePrice(
  actor: Actor | null,
  listingId: string,
  raw: unknown,
): Promise<PriceChangeResult> {
  assertAuthenticated(actor);
  const { price } = parseInput(priceChangeSchema, raw);
  const newPrice = toMoney(price);
  const db = getDb();

  const owner = await db.sellerListing.findUnique({ where: { id: listingId }, select: { sellerId: true } });
  if (!owner) throw new NotFoundError();
  await assertCanManageSeller(db, actor, owner.sellerId, "price.change");

  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ price: Prisma.Decimal; currency: string }[]>`
      SELECT price, currency FROM seller_listing WHERE id = ${listingId} FOR UPDATE`;
    const row = locked[0];
    if (!row) throw new NotFoundError();

    const previous = toMoney(row.price.toString());
    if (previous.equals(newPrice)) {
      return { changed: false, previousPrice: previous.toFixed(2), price: previous.toFixed(2) };
    }

    await tx.sellerListing.update({ where: { id: listingId }, data: { price: newPrice.toFixed(2) } });
    await tx.priceHistory.create({
      data: {
        listingId,
        price: newPrice.toFixed(2),
        previousPrice: previous.toFixed(2),
        currency: row.currency,
        source: "MANUAL",
        changedById: actor.userId,
      },
    });
    await recordAudit(
      {
        actorId: actor.userId,
        action: "price.change",
        entityType: "listing",
        entityId: listingId,
        metadata: { from: previous.toFixed(2), to: newPrice.toFixed(2) },
      },
      tx,
    );
    return { changed: true, previousPrice: previous.toFixed(2), price: newPrice.toFixed(2) };
  });
}
