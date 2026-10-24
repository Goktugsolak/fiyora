import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import { createListing, setListingStatus } from "@/server/services/listing";
import { addSellerMember, createSeller, removeSellerMember } from "@/server/services/seller";
import { changeUserRole } from "@/server/services/user";
import { createCatalogFixture, createSellerFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("sellers & listings (test DB)", () => {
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

  describe("seller accounts (admin only)", () => {
    it("only admins create sellers", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const customer = await createTestUser(db);
      await expect(
        createSeller(customer, { name: "Sahte Satıcı", contactEmail: "a@smartmarket.test" }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      const { id } = await createSeller(admin, { name: "Ege Bilişim", contactEmail: "satis@ege.test" });
      const seller = await db.seller.findUniqueOrThrow({ where: { id } });
      expect(seller).toMatchObject({ slug: "ege-bilisim", createdById: admin.userId, status: "ACTIVE" });
    });

    it("linking a customer makes them SELLER of that seller atomically and revokes sessions", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const seller = await createSellerFixture(db);
      const user = await createTestUser(db);
      await db.session.create({
        data: { token: `t-${Date.now()}`, userId: user.userId, expiresAt: new Date(Date.now() + 3_600_000) },
      });

      await addSellerMember(admin, seller.id, { email: user.email });
      const row = await db.user.findUniqueOrThrow({ where: { id: user.userId } });
      expect(row).toMatchObject({ role: "SELLER", sellerId: seller.id });
      expect(await db.session.count({ where: { userId: user.userId } })).toBe(0);

      await removeSellerMember(admin, seller.id, user.userId);
      expect(await db.user.findUniqueOrThrow({ where: { id: user.userId } })).toMatchObject({
        role: "CUSTOMER",
        sellerId: null,
      });
    });

    it("rejects linking admins, unknown emails and members of another seller", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const otherAdmin = await createTestUser(db, { role: "ADMIN" });
      const sellerA = await createSellerFixture(db);
      const memberOfA = await createTestUser(db, { role: "SELLER", sellerId: sellerA.id });
      const sellerB = await createSellerFixture(db);

      await expect(addSellerMember(admin, sellerB.id, { email: otherAdmin.email })).rejects.toBeInstanceOf(
        ConflictError,
      );
      await expect(
        addSellerMember(admin, sellerB.id, { email: "yok@smartmarket.test" }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(addSellerMember(admin, sellerB.id, { email: memberOfA.email })).rejects.toBeInstanceOf(
        ConflictError,
      );
    });

    it("the database rejects a SELLER without a seller link (and a link without SELLER)", async () => {
      const u = await createTestUser(db);
      const seller = await createSellerFixture(db);
      await expect(db.user.update({ where: { id: u.userId }, data: { role: "SELLER" } })).rejects.toThrow();
      await expect(
        db.user.update({ where: { id: u.userId }, data: { sellerId: seller.id } }),
      ).rejects.toThrow();
    });

    it("changeUserRole refuses to touch SELLER users (managed via membership)", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const sellerUser = await createTestUser(db, { role: "SELLER" });
      await expect(changeUserRole(admin, sellerUser.userId, "CUSTOMER")).rejects.toBeInstanceOf(
        ConflictError,
      );
    });
  });

  describe("listings: product vs. offer separation", () => {
    it("creates listing + inventory + INITIAL price history + INITIAL stock movement in one go", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { product, variant } = await createCatalogFixture(db);
      const seller = await createSellerFixture(db);

      const { id } = await createListing(admin, seller.id, {
        variantId: variant.id,
        price: "35999,90",
        initialStock: 5,
        sellerSku: "ANA-001",
      });

      const listing = await db.sellerListing.findUniqueOrThrow({
        where: { id },
        include: { inventory: { include: { movements: true } }, priceHistory: true },
      });
      expect(listing.price.toFixed(2)).toBe("35999.90");
      expect(listing.currency).toBe("TRY");
      expect(listing.inventory?.quantity).toBe(5);
      expect(listing.inventory?.movements).toHaveLength(1);
      expect(listing.inventory?.movements[0]).toMatchObject({
        delta: 5,
        quantityAfter: 5,
        reason: "INITIAL",
        actorId: admin.userId,
      });
      expect(listing.priceHistory).toHaveLength(1);
      expect(listing.priceHistory[0]).toMatchObject({
        source: "INITIAL",
        previousPrice: null,
        changedById: admin.userId,
      });
      expect(listing.priceHistory[0]?.price.toFixed(2)).toBe("35999.90");

      // The catalog record itself carries no seller price or stock.
      const productRow = await db.product.findUniqueOrThrow({ where: { id: product.id } });
      expect(Object.keys(productRow)).not.toContain("price");
    });

    it("two sellers can offer the same variant at different prices; one seller cannot offer it twice", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { variant } = await createCatalogFixture(db);
      const a = await createSellerFixture(db);
      const b = await createSellerFixture(db);
      await createListing(admin, a.id, { variantId: variant.id, price: "35999", initialStock: 5 });
      await createListing(admin, b.id, { variantId: variant.id, price: "37499", initialStock: 12 });
      expect(await db.sellerListing.count({ where: { variantId: variant.id } })).toBe(2);

      await expect(
        createListing(admin, a.id, { variantId: variant.id, price: "30000", initialStock: 1 }),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(await db.priceHistory.count()).toBe(2);
    });

    it("zero initial stock creates no movement row (ledger rows are never zero-delta)", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { variant } = await createCatalogFixture(db);
      const seller = await createSellerFixture(db);
      await createListing(admin, seller.id, { variantId: variant.id, price: "100", initialStock: 0 });
      expect(await db.inventoryMovement.count()).toBe(0);
      expect((await db.inventory.findFirstOrThrow()).quantity).toBe(0);
    });

    it("suspended sellers and inactive variants cannot receive offers", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { variant } = await createCatalogFixture(db);
      const suspended = await createSellerFixture(db, "SUSPENDED");
      await expect(
        createListing(admin, suspended.id, { variantId: variant.id, price: "100", initialStock: 1 }),
      ).rejects.toBeInstanceOf(ConflictError);

      const active = await createSellerFixture(db);
      await db.productVariant.update({ where: { id: variant.id }, data: { isActive: false } });
      await expect(
        createListing(admin, active.id, { variantId: variant.id, price: "100", initialStock: 1 }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it("rejects invalid prices without touching the database", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { variant } = await createCatalogFixture(db);
      const seller = await createSellerFixture(db);
      for (const price of ["0", "-10", "12,345", "abc"]) {
        await expect(
          createListing(admin, seller.id, { variantId: variant.id, price, initialStock: 1 }),
        ).rejects.toBeInstanceOf(ValidationError);
      }
      expect(await db.sellerListing.count()).toBe(0);
    });
  });

  describe("listings: seller ownership (SECURITY.md S4)", () => {
    it("a SELLER manages only their own seller's listings; others are denied and audited", async () => {
      const { variant } = await createCatalogFixture(db);
      const mine = await createSellerFixture(db);
      const theirs = await createSellerFixture(db);
      const sellerUser = await createTestUser(db, { role: "SELLER", sellerId: mine.id });
      const customer = await createTestUser(db);

      const { id } = await createListing(sellerUser, mine.id, {
        variantId: variant.id,
        price: "100",
        initialStock: 1,
      });
      await setListingStatus(sellerUser, id, { status: "PAUSED" });
      expect((await db.sellerListing.findUniqueOrThrow({ where: { id } })).status).toBe("PAUSED");

      await expect(
        createListing(sellerUser, theirs.id, { variantId: variant.id, price: "1", initialStock: 1 }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        createListing(customer, mine.id, { variantId: variant.id, price: "1", initialStock: 1 }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      const admin = await createTestUser(db, { role: "ADMIN" });
      const { id: theirListing } = await createListing(admin, theirs.id, {
        variantId: variant.id,
        price: "200",
        initialStock: 1,
      });
      await expect(setListingStatus(sellerUser, theirListing, { status: "ARCHIVED" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      expect((await db.sellerListing.findUniqueOrThrow({ where: { id: theirListing } })).status).toBe(
        "ACTIVE",
      );

      expect(await db.auditLog.count({ where: { action: "access.denied" } })).toBe(3);
    });
  });

  describe("ledger integrity at the database level", () => {
    it("price_history and inventory_movement are append-only; stock cannot go negative", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { variant } = await createCatalogFixture(db);
      const seller = await createSellerFixture(db);
      await createListing(admin, seller.id, { variantId: variant.id, price: "100", initialStock: 3 });

      const price = await db.priceHistory.findFirstOrThrow();
      await expect(db.priceHistory.update({ where: { id: price.id }, data: { price: "1" } })).rejects.toThrow(
        /append-only/,
      );
      await expect(db.priceHistory.delete({ where: { id: price.id } })).rejects.toThrow(/append-only/);

      const movement = await db.inventoryMovement.findFirstOrThrow();
      await expect(
        db.inventoryMovement.update({ where: { id: movement.id }, data: { note: "x" } }),
      ).rejects.toThrow(/append-only/);

      const inventory = await db.inventory.findFirstOrThrow();
      await expect(
        db.inventory.update({ where: { id: inventory.id }, data: { quantity: -1 } }),
      ).rejects.toThrow();
      await expect(db.sellerListing.updateMany({ data: { price: "0" } })).rejects.toThrow();
    });
  });
});
