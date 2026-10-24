import "server-only";
import { slugify } from "@/lib/slug";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { withUniqueConflict } from "@/server/db/errors";
import { NotFoundError, ValidationError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import { brandSchema } from "@/validators/catalog";

export type AdminBrandRow = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  productCount: number;
};

export async function listBrandsAdmin(actor: Actor | null): Promise<AdminBrandRow[]> {
  await requireAdmin(actor, "brand.list");
  const rows = await getDb().brand.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true, isActive: true, _count: { select: { products: true } } },
  });
  return rows.map(({ _count, ...b }) => ({ ...b, productCount: _count.products }));
}

export async function createBrand(actor: Actor | null, raw: unknown) {
  const admin = await requireAdmin(actor, "brand.create");
  const input = parseInput(brandSchema, raw);
  const slug = input.slug ?? slugify(input.name);
  if (!slug) throw new ValidationError({ slug: ["validation.slug"] });
  const created = await withUniqueConflict("nameOrSlugTaken", () =>
    getDb().brand.create({
      data: { name: input.name, slug, isActive: input.isActive },
      select: { id: true },
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "brand.create",
    entityType: "brand",
    entityId: created.id,
  });
  return created;
}

export async function updateBrand(actor: Actor | null, id: string, raw: unknown) {
  const admin = await requireAdmin(actor, "brand.update", { type: "brand", id });
  const input = parseInput(brandSchema, raw);
  const db = getDb();
  if (!(await db.brand.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError();
  const slug = input.slug ?? slugify(input.name);
  await withUniqueConflict("nameOrSlugTaken", () =>
    db.brand.update({ where: { id }, data: { name: input.name, slug, isActive: input.isActive } }),
  );
  await recordAudit({ actorId: admin.userId, action: "brand.update", entityType: "brand", entityId: id });
}
