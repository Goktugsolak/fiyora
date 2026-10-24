import "server-only";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { ForbiddenError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

/**
 * Admin-only gate for services. Signed-in non-admins are audited as `access.denied`
 * (docs/SECURITY.md §1) before the ForbiddenError is thrown.
 */
export async function requireAdmin(
  actor: Actor | null | undefined,
  attempted: string,
  entity?: { type: string; id?: string | null },
): Promise<Actor> {
  assertAuthenticated(actor);
  if (actor.role !== "ADMIN") {
    await recordAudit({
      actorId: actor.userId,
      action: "access.denied",
      entityType: entity?.type ?? "admin",
      entityId: entity?.id ?? null,
      metadata: { attempted },
    });
    throw new ForbiddenError();
  }
  return actor;
}
