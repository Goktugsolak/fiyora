import "server-only";
import { slugify } from "@/lib/slug";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { toTypedAttributeValue } from "@/server/catalog/attribute-value";
import { getDb } from "@/server/db/client";
import { withUniqueConflict } from "@/server/db/errors";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import {
  adminProductQuerySchema,
  attributeValuesSchema,
  imageSchema,
  productCreateSchema,
  productSchema,
  variantSchema,
  type AdminProductQuery,
} from "@/validators/catalog";

// ---------------------------------------------------------------------------
// Listing (validated query → Prisma; never raw strings into SQL)
// ---------------------------------------------------------------------------

export type AdminProductRow = {
  id: string;
  name: string;
  slug: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  categoryName: string;
  brandName: string;
  variantCount: number;
  listingCount: number;
  updatedAt: Date;
};

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number; pageCount: number };

const SORTS: Record<AdminProductQuery["sort"], Prisma.ProductOrderByWithRelationInput[]> = {
  updated_desc: [{ updatedAt: "desc" }, { id: "asc" }],
  created_desc: [{ createdAt: "desc" }, { id: "asc" }],
  name_asc: [{ name: "asc" }, { id: "asc" }],
  name_desc: [{ name: "desc" }, { id: "asc" }],
};

export function buildAdminProductWhere(query: AdminProductQuery): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.brandId) where.brandId = query.brandId;
  if (query.status) where.status = query.status;
  if (query.q) {
    where.OR = [
      { name: { contains: query.q, mode: "insensitive" } },
      { slug: { contains: query.q.toLowerCase() } },
      { variants: { some: { sku: { contains: query.q.toUpperCase() } } } },
    ];
  }
  return where;
}

export async function listProductsAdmin(
  actor: Actor | null,
  rawQuery: unknown,
): Promise<Page<AdminProductRow>> {
  await requireAdmin(actor, "product.list");
  // Invalid individual params fall back to defaults instead of failing the whole page.
  const query = adminProductQuerySchema.parse(rawQuery ?? {});
  const db = getDb();
  const where = buildAdminProductWhere(query);

  const [total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: SORTS[query.sort],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        updatedAt: true,
        category: { select: { name: true } },
        brand: { select: { name: true } },
        variants: { select: { _count: { select: { listings: true } } } },
        _count: { select: { variants: true } },
      },
    }),
  ]);

  return {
    items: rows.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      status: p.status,
      categoryName: p.category.name,
      brandName: p.brand.name,
      variantCount: p._count.variants,
      listingCount: p.variants.reduce((n, v) => n + v._count.listings, 0),
      updatedAt: p.updatedAt,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

// ---------------------------------------------------------------------------
// Detail for the edit screen
// ---------------------------------------------------------------------------

export async function getProductAdmin(actor: Actor | null, id: string) {
  await requireAdmin(actor, "product.read", { type: "product", id });
  const product = await getDb().product.findUnique({
    where: { id },
    include: {
      category: {
        select: {
          id: true,
          name: true,
          attributes: {
            orderBy: { sortOrder: "asc" },
            select: {
              isRequired: true,
              attribute: {
                select: {
                  id: true,
                  key: true,
                  label: true,
                  dataType: true,
                  canonicalUnit: true,
                  allowedValues: true,
                },
              },
            },
          },
        },
      },
      brand: { select: { id: true, name: true } },
      images: { orderBy: { sortOrder: "asc" } },
      variants: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        include: {
          attributeValues: {
            select: {
              attributeId: true,
              valueNumber: true,
              valueText: true,
              valueBool: true,
              displayValue: true,
            },
          },
          listings: {
            select: {
              id: true,
              price: true,
              currency: true,
              status: true,
              seller: { select: { id: true, name: true } },
              inventory: { select: { quantity: true } },
            },
          },
        },
      },
    },
  });
  if (!product) throw new NotFoundError();
  return product;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

async function assertCategoryAndBrand(tx: Prisma.TransactionClient, categoryId: string, brandId: string) {
  const [category, brand] = await Promise.all([
    tx.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
    tx.brand.findUnique({ where: { id: brandId }, select: { id: true } }),
  ]);
  const errors: Record<string, string[]> = {};
  if (!category) errors.categoryId = ["validation.notFoundRef"];
  if (!brand) errors.brandId = ["validation.notFoundRef"];
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export async function createProduct(actor: Actor | null, raw: unknown) {
  const admin = await requireAdmin(actor, "product.create");
  const input = parseInput(productCreateSchema, raw);
  const slug = input.slug ?? slugify(input.name);
  if (!slug) throw new ValidationError({ slug: ["validation.slug"] });

  const product = await withUniqueConflict("slugOrSkuTaken", () =>
    getDb().$transaction(async (tx) => {
      await assertCategoryAndBrand(tx, input.categoryId, input.brandId);
      return tx.product.create({
        data: {
          name: input.name,
          slug,
          description: input.description,
          categoryId: input.categoryId,
          brandId: input.brandId,
          status: input.status,
          warrantyMonths: input.warrantyMonths ?? null,
          variants: {
            create: { sku: input.defaultVariantSku, name: input.defaultVariantName, isDefault: true },
          },
        },
        select: { id: true },
      });
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "product.create",
    entityType: "product",
    entityId: product.id,
  });
  return product;
}

export async function updateProduct(actor: Actor | null, id: string, raw: unknown) {
  const admin = await requireAdmin(actor, "product.update", { type: "product", id });
  const input = parseInput(productSchema, raw);
  const slug = input.slug ?? slugify(input.name);

  await withUniqueConflict("slugTaken", () =>
    getDb().$transaction(async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id },
        select: {
          categoryId: true,
          status: true,
          _count: { select: { variants: { where: { isActive: true } } } },
        },
      });
      if (!existing) throw new NotFoundError();
      await assertCategoryAndBrand(tx, input.categoryId, input.brandId);
      if (input.status === "PUBLISHED" && existing._count.variants === 0) {
        throw new ConflictError("publishNeedsVariant");
      }
      if (input.categoryId !== existing.categoryId) {
        // Attribute values are category-specific; drop the ones the new category does not define.
        const allowed = await tx.categoryAttribute.findMany({
          where: { categoryId: input.categoryId },
          select: { attributeId: true },
        });
        await tx.productAttributeValue.deleteMany({
          where: { variant: { productId: id }, attributeId: { notIn: allowed.map((a) => a.attributeId) } },
        });
      }
      await tx.product.update({
        where: { id },
        data: {
          name: input.name,
          slug,
          description: input.description,
          categoryId: input.categoryId,
          brandId: input.brandId,
          status: input.status,
          warrantyMonths: input.warrantyMonths ?? null,
        },
      });
    }),
  );
  await recordAudit({ actorId: admin.userId, action: "product.update", entityType: "product", entityId: id });
}

export async function createVariant(actor: Actor | null, productId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "variant.create", { type: "product", id: productId });
  const input = parseInput(variantSchema, raw);
  const variant = await withUniqueConflict("skuTaken", () =>
    getDb().$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId }, select: { id: true } });
      if (!product) throw new NotFoundError();
      if (input.isDefault) {
        await tx.productVariant.updateMany({
          where: { productId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.productVariant.create({ data: { ...input, productId }, select: { id: true } });
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "variant.create",
    entityType: "variant",
    entityId: variant.id,
  });
  return variant;
}

export async function updateVariant(actor: Actor | null, variantId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "variant.update", { type: "variant", id: variantId });
  const input = parseInput(variantSchema, raw);
  await withUniqueConflict("skuTaken", () =>
    getDb().$transaction(async (tx) => {
      const existing = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { productId: true, isDefault: true, isActive: true, product: { select: { status: true } } },
      });
      if (!existing) throw new NotFoundError();

      // Keep exactly one default: it can be moved to another variant, not removed.
      const isDefault = existing.isDefault || input.isDefault;
      if (input.isDefault && !existing.isDefault) {
        await tx.productVariant.updateMany({
          where: { productId: existing.productId, isDefault: true },
          data: { isDefault: false },
        });
      }
      if (existing.isActive && !input.isActive && existing.product.status === "PUBLISHED") {
        const otherActive = await tx.productVariant.count({
          where: { productId: existing.productId, isActive: true, id: { not: variantId } },
        });
        if (otherActive === 0) throw new ConflictError("lastActiveVariant");
      }
      await tx.productVariant.update({ where: { id: variantId }, data: { ...input, isDefault } });
    }),
  );
  await recordAudit({
    actorId: admin.userId,
    action: "variant.update",
    entityType: "variant",
    entityId: variantId,
  });
}

/**
 * Replaces a variant's attribute values. Each attribute must be defined for the product's
 * category; values are typed/validated per attribute. Empty strings remove a value.
 */
export async function setVariantAttributes(actor: Actor | null, variantId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "variant.attributes", { type: "variant", id: variantId });
  const input = parseInput(attributeValuesSchema, raw);
  const db = getDb();

  await db.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: { product: { select: { categoryId: true } } },
    });
    if (!variant) throw new NotFoundError();
    const defs = await tx.categoryAttribute.findMany({
      where: { categoryId: variant.product.categoryId },
      select: {
        isRequired: true,
        attribute: {
          select: { id: true, key: true, dataType: true, canonicalUnit: true, allowedValues: true },
        },
      },
    });
    const byId = new Map(defs.map((d) => [d.attribute.id, d]));

    const errors: Record<string, string[]> = {};
    const upserts: { attributeId: string; data: ReturnType<typeof toTypedAttributeValue> & { ok: true } }[] =
      [];
    const removals: string[] = [];

    for (const { attributeId, value } of input.values) {
      const def = byId.get(attributeId);
      if (!def) {
        errors[attributeId] = ["validation.attributeNotInCategory"];
        continue;
      }
      if (value === "") {
        if (def.isRequired) errors[attributeId] = ["validation.required"];
        else removals.push(attributeId);
        continue;
      }
      const typed = toTypedAttributeValue(def.attribute, value);
      if (!typed.ok) errors[attributeId] = [typed.error];
      else upserts.push({ attributeId, data: typed });
    }
    if (Object.keys(errors).length) throw new ValidationError(errors);

    if (removals.length) {
      await tx.productAttributeValue.deleteMany({ where: { variantId, attributeId: { in: removals } } });
    }
    const current = new Map(
      (
        await tx.productAttributeValue.findMany({
          where: { variantId },
          select: { attributeId: true, displayValue: true },
        })
      ).map((v) => [v.attributeId, v.displayValue]),
    );
    for (const { attributeId, data } of upserts) {
      // Unchanged values keep their link to the normalization result they came from; a changed
      // value is a direct edit and loses it.
      if (current.get(attributeId) === data.value.displayValue) continue;
      await tx.productAttributeValue.upsert({
        where: { variantId_attributeId: { variantId, attributeId } },
        create: { variantId, attributeId, ...data.value },
        update: { ...data.value, normalizationResultId: null },
      });
    }
  });
  await recordAudit({
    actorId: admin.userId,
    action: "variant.attributes",
    entityType: "variant",
    entityId: variantId,
  });
}

export const MAX_IMAGES_PER_PRODUCT = 8;

export async function addProductImage(actor: Actor | null, productId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "image.add", { type: "product", id: productId });
  const input = parseInput(imageSchema, raw);
  await getDb().$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { _count: { select: { images: true } } },
    });
    if (!product) throw new NotFoundError();
    if (product._count.images >= MAX_IMAGES_PER_PRODUCT) throw new ConflictError("imageLimit");
    await tx.productImage.create({ data: { ...input, productId, sortOrder: product._count.images } });
  });
  await recordAudit({
    actorId: admin.userId,
    action: "image.add",
    entityType: "product",
    entityId: productId,
  });
}

export async function removeProductImage(actor: Actor | null, imageId: string) {
  const admin = await requireAdmin(actor, "image.remove", { type: "image", id: imageId });
  const db = getDb();
  const image = await db.productImage.findUnique({ where: { id: imageId }, select: { productId: true } });
  if (!image) throw new NotFoundError();
  await db.productImage.delete({ where: { id: imageId } });
  await recordAudit({
    actorId: admin.userId,
    action: "image.remove",
    entityType: "product",
    entityId: image.productId,
  });
}
