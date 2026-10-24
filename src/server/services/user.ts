import "server-only";
import { requireAdmin } from "@/server/auth/guard";
import { assertAuthenticated, isRole, type Actor, type Role } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { profileSchema } from "@/validators/account";
import { toFieldErrors } from "@/validators/common";

export type ProfileView = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  createdAt: Date;
};

export async function getMyProfile(actor: Actor | null): Promise<ProfileView> {
  assertAuthenticated(actor);
  const user = await getDb().user.findUnique({
    where: { id: actor.userId },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  });
  if (!user) throw new NotFoundError();
  return user;
}

/** Self-service profile edit. Only name and phone; role/email/banned are not editable here. */
export async function updateMyProfile(actor: Actor | null, raw: unknown): Promise<ProfileView> {
  assertAuthenticated(actor);
  const result = profileSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(toFieldErrors(result.error));
  }
  return getDb().user.update({
    where: { id: actor.userId },
    data: { name: result.data.name, phone: result.data.phone ?? null },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  });
}

/**
 * Admin-only role assignment (docs/SECURITY.md S2, matrix in §2).
 * - Denied attempts are audited.
 * - The last remaining admin cannot be demoted.
 * - The target's sessions are revoked so the new role applies at next sign-in.
 * - SELLER is never set or cleared here: it is tied to a seller link and managed only by
 *   sellerService.addSellerMember / removeSellerMember (DB CHECK keeps them consistent).
 */
export async function changeUserRole(actor: Actor | null, targetUserId: string, newRole: unknown) {
  const admin = await requireAdmin(actor, "user.role.change", { type: "user", id: targetUserId });
  const db = getDb();

  if (!isRole(newRole)) throw new ValidationError({ role: ["validation.invalidRole"] });
  if (newRole === "SELLER") {
    throw new ValidationError({ role: ["validation.sellerRequiresSeller"] }, "sellerRequiresSeller");
  }

  return db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: { role: true } });
    if (!target) throw new NotFoundError();
    if (target.role === newRole) return { changed: false as const };
    if (target.role === "SELLER") throw new ConflictError("useSellerMembership");

    if (target.role === "ADMIN" && newRole !== "ADMIN") {
      // Serialize concurrent demotions: lock every admin row before counting.
      const admins = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "user" WHERE role = 'ADMIN' FOR UPDATE`;
      if (admins.length <= 1) throw new ConflictError("lastAdmin");
    }

    await tx.user.update({ where: { id: targetUserId }, data: { role: newRole } });
    await tx.session.deleteMany({ where: { userId: targetUserId } });
    await recordAudit(
      {
        actorId: admin.userId,
        action: "user.role.change",
        entityType: "user",
        entityId: targetUserId,
        metadata: { from: target.role, to: newRole },
      },
      tx,
    );
    return { changed: true as const };
  });
}
