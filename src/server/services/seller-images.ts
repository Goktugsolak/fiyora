import "server-only";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getActorSellerId } from "@/server/auth/seller-access";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, NotFoundError } from "@/server/errors";
import { processProductImage } from "@/server/images/process";
import { recordAudit } from "@/server/services/audit";
import { MAX_IMAGES_PER_PRODUCT } from "@/server/services/product";
import { parseInput } from "@/server/validation";
import { sellerImageSchema } from "@/validators/catalog";

// Seller photo uploads (ADR-035). A seller may add photos to catalog products they offer (a listing
// that is not archived) and remove only the photos they uploaded; admins manage every image through
// the product service. The seller id always comes from the database, never from input.

/** Photos one seller may keep on one product (the product-wide limit still applies). */
export const MAX_SELLER_IMAGES_PER_PRODUCT = 4;

export const uploadedImageUrl = (imageId: string) => `/api/images/${imageId}`;

async function requireSellerId(actor: Actor | null, attempted: string): Promise<string> {
  assertAuthenticated(actor);
  const sellerId = await getActorSellerId(getDb(), actor);
  if (!sellerId) {
    await recordAudit({
      actorId: actor.userId,
      action: "access.denied",
      entityType: "route",
      entityId: "/seller",
      metadata: { attempted },
    });
    throw new ForbiddenError();
  }
  return sellerId;
}

/** Products the seller offers, for the image section of the seller panel. */
export async function listMyProductsForImages(actor: Actor | null) {
  const sellerId = await requireSellerId(actor, "image.list");
  const products = await getDb().product.findMany({
    where: { variants: { some: { listings: { some: { sellerId, status: { not: "ARCHIVED" } } } } } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      images: {
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { url: true, alt: true, isPlaceholder: true },
      },
      _count: { select: { images: { where: { uploadedBySellerId: sellerId } } } },
    },
  });
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    image: p.images[0] ?? null,
    myImages: p._count.images,
  }));
}

/** One offered product with all its images; `mine` marks the photos this seller may remove. */
export async function getMyProductImages(actor: Actor | null, productId: string) {
  const sellerId = await requireSellerId(actor, "image.view");
  const product = await getDb().product.findFirst({
    where: {
      id: productId,
      variants: { some: { listings: { some: { sellerId, status: { not: "ARCHIVED" } } } } },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      images: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, url: true, alt: true, isPlaceholder: true, uploadedBySellerId: true },
      },
    },
  });
  if (!product) throw new NotFoundError();
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    published: product.status === "PUBLISHED",
    images: product.images.map(({ uploadedBySellerId, ...img }) => ({
      ...img,
      mine: uploadedBySellerId === sellerId,
    })),
    limits: { perSeller: MAX_SELLER_IMAGES_PER_PRODUCT, perProduct: MAX_IMAGES_PER_PRODUCT },
  };
}

export async function uploadMyProductImage(
  actor: Actor | null,
  productId: string,
  file: Buffer,
  raw: unknown,
): Promise<{ id: string; url: string }> {
  const sellerId = await requireSellerId(actor, "image.upload");
  const input = parseInput(sellerImageSchema, raw);
  const db = getDb();

  const seller = await db.seller.findUniqueOrThrow({ where: { id: sellerId }, select: { status: true } });
  if (seller.status !== "ACTIVE") throw new ConflictError("sellerSuspended");
  const product = await db.product.findFirst({
    where: {
      id: productId,
      variants: { some: { listings: { some: { sellerId, status: { not: "ARCHIVED" } } } } },
    },
    select: { id: true, name: true },
  });
  if (!product) throw new NotFoundError();

  // Decode and re-encode before opening the transaction (CPU work, may reject the file).
  const image = await processProductImage(file);

  const created = await db.$transaction(async (tx) => {
    // Serialize uploads per product so the limits cannot be raced past.
    await tx.$executeRaw`SELECT 1 FROM product WHERE id = ${productId} FOR UPDATE`;
    const [total, mine] = await Promise.all([
      tx.productImage.count({ where: { productId } }),
      tx.productImage.count({ where: { productId, uploadedBySellerId: sellerId } }),
    ]);
    if (total >= MAX_IMAGES_PER_PRODUCT) throw new ConflictError("imageLimit");
    if (mine >= MAX_SELLER_IMAGES_PER_PRODUCT) throw new ConflictError("sellerImageLimit");

    // Real photos go in front of representative images, so cards and the product page show them
    // (sort_order is non-negative by a CHECK constraint: shift the others back, insert at 0).
    await tx.productImage.updateMany({ where: { productId }, data: { sortOrder: { increment: 1 } } });
    const row = await tx.productImage.create({
      data: {
        productId,
        url: "",
        alt: input.alt ?? product.name,
        isPlaceholder: false,
        sortOrder: 0,
        uploadedBySellerId: sellerId,
      },
      select: { id: true },
    });
    const url = uploadedImageUrl(row.id);
    await tx.productImage.update({ where: { id: row.id }, data: { url } });
    await tx.productImageFile.create({
      data: {
        imageId: row.id,
        contentType: image.contentType,
        width: image.width,
        height: image.height,
        byteSize: image.data.byteLength,
        data: new Uint8Array(image.data),
      },
    });
    return { id: row.id, url };
  });

  await recordAudit({
    actorId: actor!.userId,
    action: "image.upload",
    entityType: "product",
    entityId: productId,
    metadata: { imageId: created.id, bytes: image.data.byteLength },
  });
  return created;
}

export async function removeMyProductImage(actor: Actor | null, imageId: string): Promise<void> {
  const sellerId = await requireSellerId(actor, "image.remove");
  const db = getDb();
  // Another seller's (or a seeded/admin) image is reported as not found.
  const image = await db.productImage.findFirst({
    where: { id: imageId, uploadedBySellerId: sellerId },
    select: { id: true, productId: true },
  });
  if (!image) throw new NotFoundError();
  await db.productImage.delete({ where: { id: image.id } });
  await recordAudit({
    actorId: actor!.userId,
    action: "image.remove",
    entityType: "product",
    entityId: image.productId,
    metadata: { imageId },
  });
}

/** Bytes for /api/images/[id]. Public: the ids are unguessable and the photos are catalog content. */
export async function getUploadedImageFile(imageId: string) {
  const file = await getDb().productImageFile.findUnique({
    where: { imageId },
    select: { data: true, contentType: true, byteSize: true },
  });
  return file;
}
