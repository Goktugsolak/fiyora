import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { Actor } from "@/server/auth/permissions";
import { ForbiddenError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

/**
 * ADMIN may manage any seller's offers; SELLER only offers of the seller they belong to
 * (docs/SECURITY.md S4). The seller link is read from the database on every call, so removing a
 * membership revokes access immediately. Denials are audited.
 *
 * Call it outside the mutating transaction so the denial audit row is not rolled back.
 */
export async function assertCanManageSeller(
  db: Prisma.TransactionClient | PrismaClient,
  actor: Actor,
  sellerId: string,
  attempted: string,
): Promise<void> {
  if (actor.role === "ADMIN") return;
  if (actor.role === "SELLER") {
    const me = await db.user.findUnique({ where: { id: actor.userId }, select: { sellerId: true } });
    if (me?.sellerId === sellerId) return;
  }
  await recordAudit({
    actorId: actor.userId,
    action: "access.denied",
    entityType: "seller",
    entityId: sellerId,
    metadata: { attempted },
  });
  throw new ForbiddenError();
}

/** The seller the actor belongs to (from the database), or null. */
export async function getActorSellerId(db: PrismaClient, actor: Actor): Promise<string | null> {
  if (actor.role !== "SELLER") return null;
  const me = await db.user.findUnique({ where: { id: actor.userId }, select: { sellerId: true } });
  return me?.sellerId ?? null;
}
