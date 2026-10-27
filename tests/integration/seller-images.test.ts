import "dotenv/config";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/errors";
import { removeProductImage } from "@/server/services/product";
import {
  MAX_SELLER_IMAGES_PER_PRODUCT,
  getMyProductImages,
  getUploadedImageFile,
  listMyProductsForImages,
  removeMyProductImage,
  uploadMyProductImage,
} from "@/server/services/seller-images";
import { createCatalogFixture, createSellerFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

const photo = () =>
  sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 200, g: 80, b: 40 } } })
    .jpeg()
    .toBuffer();

describe("seller product photos (test DB)", () => {
  const db = getDb();

  beforeAll(() => {
    requireTestDatabaseUrl();
  });
  beforeEach(async () => {
    await resetAllTables(db);
  });
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  async function sellerWithListing(status: "ACTIVE" | "ARCHIVED" = "ACTIVE") {
    const catalog = await createCatalogFixture(db);
    const seller = await createSellerFixture(db);
    const user = await createTestUser(db, { role: "SELLER", sellerId: seller.id });
    await db.sellerListing.create({
      data: { sellerId: seller.id, variantId: catalog.variant.id, price: "100.00", status },
    });
    // A seeded representative image already exists on the product.
    await db.productImage.create({
      data: { productId: catalog.product.id, url: "/placeholders/product.svg", alt: "temsilî", sortOrder: 0 },
    });
    return { catalog, seller, user };
  }

  it("stores a re-encoded photo in front of the representative image and serves its bytes", async () => {
    const { catalog, user } = await sellerWithListing();
    const { id, url } = await uploadMyProductImage(user, catalog.product.id, await photo(), { alt: "Önden" });

    expect(url).toBe(`/api/images/${id}`);
    const images = await db.productImage.findMany({
      where: { productId: catalog.product.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(images[0]).toMatchObject({
      id,
      isPlaceholder: false,
      alt: "Önden",
      uploadedBySellerId: user.sellerId,
    });
    expect(images[1]!.url).toBe("/placeholders/product.svg");

    const file = await getUploadedImageFile(id);
    expect(file?.contentType).toBe("image/webp");
    expect((await sharp(Buffer.from(file!.data)).metadata()).format).toBe("webp");

    const view = await getMyProductImages(user, catalog.product.id);
    expect(view.images.map((i) => i.mine)).toEqual([true, false]);
    expect(await listMyProductsForImages(user)).toMatchObject([{ id: catalog.product.id, myImages: 1 }]);
    expect(await db.auditLog.count({ where: { action: "image.upload", actorId: user.userId } })).toBe(1);
  });

  it("only sellers with a live offer for the product may upload", async () => {
    const { catalog } = await sellerWithListing();
    const otherSeller = await createSellerFixture(db);
    const stranger = await createTestUser(db, { role: "SELLER", sellerId: otherSeller.id });
    const customer = await createTestUser(db);
    const bytes = await photo();

    await expect(uploadMyProductImage(null, catalog.product.id, bytes, {})).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(uploadMyProductImage(customer, catalog.product.id, bytes, {})).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(uploadMyProductImage(stranger, catalog.product.id, bytes, {})).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(getMyProductImages(stranger, catalog.product.id)).rejects.toBeInstanceOf(NotFoundError);

    const archived = await sellerWithListing("ARCHIVED");
    await expect(
      uploadMyProductImage(archived.user, archived.catalog.product.id, bytes, {}),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("blocks suspended sellers and enforces the per-seller limit", async () => {
    const { catalog, seller, user } = await sellerWithListing();
    const bytes = await photo();
    for (let i = 0; i < MAX_SELLER_IMAGES_PER_PRODUCT; i++) {
      await uploadMyProductImage(user, catalog.product.id, bytes, {});
    }
    await expect(uploadMyProductImage(user, catalog.product.id, bytes, {})).rejects.toMatchObject({
      messageKey: "sellerImageLimit",
    });

    await db.seller.update({ where: { id: seller.id }, data: { status: "SUSPENDED" } });
    await expect(uploadMyProductImage(user, catalog.product.id, bytes, {})).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("a seller removes only their own photos; the file goes with the image", async () => {
    const { catalog, user } = await sellerWithListing();
    const other = await createSellerFixture(db);
    const otherUser = await createTestUser(db, { role: "SELLER", sellerId: other.id });
    await db.sellerListing.create({
      data: { sellerId: other.id, variantId: catalog.variant.id, price: "99.00" },
    });

    const { id } = await uploadMyProductImage(user, catalog.product.id, await photo(), {});
    const seeded = await db.productImage.findFirstOrThrow({ where: { url: "/placeholders/product.svg" } });

    await expect(removeMyProductImage(otherUser, id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(removeMyProductImage(user, seeded.id)).rejects.toBeInstanceOf(NotFoundError);

    await removeMyProductImage(user, id);
    expect(await db.productImage.findUnique({ where: { id } })).toBeNull();
    expect(await getUploadedImageFile(id)).toBeNull();
  });

  it("admins can remove a seller's photo (moderation)", async () => {
    const { catalog, user } = await sellerWithListing();
    const admin = await createTestUser(db, { role: "ADMIN" });
    const { id } = await uploadMyProductImage(user, catalog.product.id, await photo(), {});
    await removeProductImage(admin, id);
    expect(await getUploadedImageFile(id)).toBeNull();
  });
});
