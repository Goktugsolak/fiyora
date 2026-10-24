import "server-only";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getActorSellerId } from "@/server/auth/seller-access";
import { getDb } from "@/server/db/client";
import { ForbiddenError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

/**
 * The signed-in seller's own offers. The seller id comes from the database (never from input),
 * so a seller can only ever see their own listings.
 */
export async function listMyListings(actor: Actor | null) {
  assertAuthenticated(actor);
  const db = getDb();
  const sellerId = await getActorSellerId(db, actor);
  if (!sellerId) {
    await recordAudit({
      actorId: actor.userId,
      action: "access.denied",
      entityType: "route",
      entityId: "/seller",
    });
    throw new ForbiddenError();
  }
  const seller = await db.seller.findUniqueOrThrow({
    where: { id: sellerId },
    select: {
      id: true,
      name: true,
      status: true,
      listings: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          price: true,
          currency: true,
          status: true,
          sellerSku: true,
          inventory: { select: { quantity: true, lowStockThreshold: true } },
          variant: { select: { name: true, sku: true, product: { select: { name: true } } } },
        },
      },
    },
  });
  return seller;
}
