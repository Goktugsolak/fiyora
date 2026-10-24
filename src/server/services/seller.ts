import "server-only";
import { slugify } from "@/lib/slug";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { withUniqueConflict } from "@/server/db/errors";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import { sellerMemberSchema, sellerSchema } from "@/validators/catalog";

// Sellers are created only by admins in the MVP (docs/PROJECT_OVERVIEW.md); the status enum leaves
// room for a future application/approval flow.

export async function listSellersAdmin(actor: Actor | null) {
  await requireAdmin(actor, "seller.list");
  const rows = await getDb().seller.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      contactEmail: true,
      status: true,
      createdAt: true,
      _count: { select: { listings: true, members: true } },
    },
  });
  return rows.map(({ _count, ...s }) => ({
    ...s,
    listingCount: _count.listings,
    memberCount: _count.members,
  }));
}

export async function getSellerAdmin(actor: Actor | null, id: string) {
  await requireAdmin(actor, "seller.read", { type: "seller", id });
  const seller = await getDb().seller.findUnique({
    where: { id },
    include: {
      members: { select: { id: true, name: true, email: true }, orderBy: { name: "asc" } },
      listings: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          price: true,
          currency: true,
          status: true,
          sellerSku: true,
          inventory: { select: { quantity: true, lowStockThreshold: true } },
          variant: {
            select: {
              id: true,
              sku: true,
              name: true,
              product: { select: { id: true, name: true, status: true } },
            },
          },
        },
      },
    },
  });
  if (!seller) throw new NotFoundError();
  return seller;
}

export async function createSeller(actor: Actor | null, raw: unknown) {
  const admin = await requireAdmin(actor, "seller.create");
  const input = parseInput(sellerSchema, raw);
  const slug = input.slug ?? slugify(input.name);
  if (!slug) throw new ValidationError({ slug: ["validation.slug"] });
  const created = await withUniqueConflict("slugTaken", () =>
    getDb().seller.create({
      data: {
        name: input.name,
        slug,
        contactEmail: input.contactEmail,
        taxNumber: input.taxNumber ?? null,
        status: input.status,
        createdById: admin.userId,
      },
      select: { id: true },
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "seller.create",
    entityType: "seller",
    entityId: created.id,
  });
  return created;
}

export async function updateSeller(actor: Actor | null, id: string, raw: unknown) {
  const admin = await requireAdmin(actor, "seller.update", { type: "seller", id });
  const input = parseInput(sellerSchema, raw);
  const db = getDb();
  const existing = await db.seller.findUnique({ where: { id }, select: { status: true } });
  if (!existing) throw new NotFoundError();
  const slug = input.slug ?? slugify(input.name);
  await withUniqueConflict("slugTaken", () =>
    db.seller.update({
      where: { id },
      data: {
        name: input.name,
        slug,
        contactEmail: input.contactEmail,
        taxNumber: input.taxNumber ?? null,
        status: input.status,
      },
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "seller.update",
    entityType: "seller",
    entityId: id,
    metadata: existing.status !== input.status ? { statusFrom: existing.status, statusTo: input.status } : {},
  });
}

/**
 * Grants seller access to an existing account (by email): role SELLER + seller link, atomically,
 * so the DB CHECK (role = SELLER) = (seller_id IS NOT NULL) always holds. Admin accounts are not
 * converted; the user's sessions are revoked so the new role applies at next sign-in.
 */
export async function addSellerMember(actor: Actor | null, sellerId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "seller.member.add", { type: "seller", id: sellerId });
  const { email } = parseInput(sellerMemberSchema, raw);

  const userId = await getDb().$transaction(async (tx) => {
    const seller = await tx.seller.findUnique({ where: { id: sellerId }, select: { id: true } });
    if (!seller) throw new NotFoundError();
    const user = await tx.user.findUnique({
      where: { email },
      select: { id: true, role: true, sellerId: true },
    });
    if (!user) throw new ValidationError({ email: ["validation.userNotFound"] });
    if (user.role === "ADMIN") throw new ConflictError("adminCannotBeSeller");
    if (user.sellerId === sellerId) return user.id;
    if (user.sellerId) throw new ConflictError("alreadySellerMember");

    await tx.user.update({ where: { id: user.id }, data: { role: "SELLER", sellerId } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await recordAudit(
      {
        actorId: admin.userId,
        action: "seller.member.add",
        entityType: "seller",
        entityId: sellerId,
        metadata: { userId: user.id, roleFrom: user.role, roleTo: "SELLER" },
      },
      tx,
    );
    return user.id;
  });
  return { userId };
}

export async function removeSellerMember(actor: Actor | null, sellerId: string, userId: string) {
  const admin = await requireAdmin(actor, "seller.member.remove", { type: "seller", id: sellerId });
  await getDb().$transaction(async (tx) => {
    const user = await tx.user.findFirst({ where: { id: userId, sellerId }, select: { id: true } });
    if (!user) throw new NotFoundError();
    await tx.user.update({ where: { id: userId }, data: { role: "CUSTOMER", sellerId: null } });
    await tx.session.deleteMany({ where: { userId } });
    await recordAudit(
      {
        actorId: admin.userId,
        action: "seller.member.remove",
        entityType: "seller",
        entityId: sellerId,
        metadata: { userId, roleFrom: "SELLER", roleTo: "CUSTOMER" },
      },
      tx,
    );
  });
}
