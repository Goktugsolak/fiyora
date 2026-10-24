import "server-only";
import { slugify } from "@/lib/slug";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { withUniqueConflict } from "@/server/db/errors";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import { categorySchema } from "@/validators/catalog";

export type AdminCategoryRow = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
};

export async function listCategoriesAdmin(actor: Actor | null): Promise<AdminCategoryRow[]> {
  await requireAdmin(actor, "category.list");
  const rows = await getDb().category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      sortOrder: true,
      isActive: true,
      _count: { select: { products: true } },
    },
  });
  return rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products }));
}

/** Rejects a parent that is the category itself or one of its descendants (no cycles). */
async function assertValidParent(categoryId: string | null, parentId: string | undefined) {
  if (!parentId) return;
  const db = getDb();
  if (parentId === categoryId) throw new ValidationError({ parentId: ["validation.parentCycle"] });

  let cursor: string | null = parentId;
  for (let depth = 0; cursor; depth++) {
    if (depth > 20) throw new ValidationError({ parentId: ["validation.parentCycle"] });
    const node: { parentId: string | null } | null = await db.category.findUnique({
      where: { id: cursor },
      select: { parentId: true },
    });
    if (!node) throw new ValidationError({ parentId: ["validation.parentMissing"] });
    if (categoryId && node.parentId === categoryId) {
      throw new ValidationError({ parentId: ["validation.parentCycle"] });
    }
    cursor = node.parentId;
  }
}

export async function createCategory(actor: Actor | null, raw: unknown) {
  const admin = await requireAdmin(actor, "category.create");
  const input = parseInput(categorySchema, raw);
  await assertValidParent(null, input.parentId);
  const slug = input.slug ?? slugify(input.name);
  if (!slug) throw new ValidationError({ slug: ["validation.slug"] });

  const created = await withUniqueConflict("slugTaken", () =>
    getDb().category.create({
      data: {
        name: input.name,
        slug,
        parentId: input.parentId ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      select: { id: true },
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "category.create",
    entityType: "category",
    entityId: created.id,
  });
  return created;
}

export async function updateCategory(actor: Actor | null, id: string, raw: unknown) {
  const admin = await requireAdmin(actor, "category.update", { type: "category", id });
  const input = parseInput(categorySchema, raw);
  const db = getDb();
  const existing = await db.category.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new NotFoundError();
  await assertValidParent(id, input.parentId);

  const slug = input.slug ?? slugify(input.name);
  await withUniqueConflict("slugTaken", () =>
    db.category.update({
      where: { id },
      data: {
        name: input.name,
        slug,
        parentId: input.parentId ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "category.update",
    entityType: "category",
    entityId: id,
  });
}

/** Deactivating is allowed; hard delete only for empty leaf categories. */
export async function deleteCategory(actor: Actor | null, id: string) {
  const admin = await requireAdmin(actor, "category.delete", { type: "category", id });
  const db = getDb();
  const c = await db.category.findUnique({
    where: { id },
    select: { _count: { select: { products: true, children: true } } },
  });
  if (!c) throw new NotFoundError();
  if (c._count.products > 0 || c._count.children > 0) throw new ConflictError("categoryInUse");
  await db.category.delete({ where: { id } });
  await recordAudit({
    actorId: admin.userId,
    action: "category.delete",
    entityType: "category",
    entityId: id,
  });
}
