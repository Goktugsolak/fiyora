import "server-only";
import { requireAdmin } from "@/server/auth/guard";
import { assertAuthenticated, isRole, type Actor, type Role } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { profileSchema } from "@/validators/account";
import { toFieldErrors } from "@/validators/common";
import { adminUserQuerySchema, banSchema } from "@/validators/reports";
import { parseInput } from "@/server/validation";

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

const USERS_PAGE_SIZE = 25;

/** Admin user list (no secrets: no password hashes, sessions or tokens are selected). */
export async function listUsersAdmin(actor: Actor | null, rawQuery: unknown) {
  await requireAdmin(actor, "user.list");
  const query = adminUserQuerySchema.parse(rawQuery ?? {});
  const db = getDb();
  const where = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.banned !== undefined ? { banned: query.banned } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" as const } },
            { email: { contains: query.q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [total, items] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        banned: true,
        createdAt: true,
        seller: { select: { id: true, name: true } },
        _count: { select: { orders: true } },
      },
    }),
  ]);
  return {
    items,
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / USERS_PAGE_SIZE)),
    query,
  };
}

/**
 * Blocks or unblocks an account. Admins cannot block themselves, the last active admin cannot be
 * blocked, and a block revokes the user's sessions immediately (getCurrentUser also rejects banned
 * users on every request).
 */
export async function setUserBanned(actor: Actor | null, targetUserId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "user.ban", { type: "user", id: targetUserId });
  const { banned } = parseInput(banSchema, raw);
  if (banned && targetUserId === admin.userId) throw new ConflictError("cannotBanSelf");

  return getDb().$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { role: true, banned: true },
    });
    if (!target) throw new NotFoundError();
    if (target.banned === banned) return { changed: false as const };
    if (banned && target.role === "ADMIN") {
      const admins = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "user" WHERE role = 'ADMIN' AND banned = false FOR UPDATE`;
      if (admins.length <= 1) throw new ConflictError("lastAdmin");
    }
    await tx.user.update({ where: { id: targetUserId }, data: { banned } });
    if (banned) await tx.session.deleteMany({ where: { userId: targetUserId } });
    await recordAudit(
      {
        actorId: admin.userId,
        action: banned ? "user.ban" : "user.unban",
        entityType: "user",
        entityId: targetUserId,
      },
      tx,
    );
    return { changed: true as const };
  });
}
