import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ForbiddenError, InsufficientStockError, ValidationError } from "@/server/errors";
import { adjustStock, listLowStock, setLowStockThreshold } from "@/server/services/inventory";
import { createListing } from "@/server/services/listing";
import { getProductPriceHistory } from "@/server/services/price-history";
import { changePrice } from "@/server/services/pricing";
import { listMyListings } from "@/server/services/seller-panel";
import { createCatalogFixture, createSellerFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("pricing & inventory (test DB)", () => {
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

  async function setup(initialStock = 5, price = "100.00") {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const fixture = await createCatalogFixture(db);
    const seller = await createSellerFixture(db);
    const { id: listingId } = await createListing(admin, seller.id, {
      variantId: fixture.variant.id,
      price,
      initialStock,
    });
    return { admin, seller, listingId, ...fixture };
  }

  describe("changePrice", () => {
    it("updates the price and appends history with the previous price", async () => {
      const { admin, listingId } = await setup();
      const r = await changePrice(admin, listingId, { price: "89,90" });
      expect(r).toEqual({ changed: true, previousPrice: "100.00", price: "89.90" });

      const listing = await db.sellerListing.findUniqueOrThrow({ where: { id: listingId } });
      expect(listing.price.toFixed(2)).toBe("89.90");
      const history = await db.priceHistory.findMany({ where: { listingId }, orderBy: { changedAt: "asc" } });
      expect(history.map((h) => [h.source, h.previousPrice?.toFixed(2) ?? null, h.price.toFixed(2)])).toEqual(
        [
          ["INITIAL", null, "100.00"],
          ["MANUAL", "100.00", "89.90"],
        ],
      );
      expect(await db.auditLog.count({ where: { action: "price.change", entityId: listingId } })).toBe(1);
    });

    it("same price is a no-op (no history row)", async () => {
      const { admin, listingId } = await setup();
      expect((await changePrice(admin, listingId, { price: "100" })).changed).toBe(false);
      expect(await db.priceHistory.count({ where: { listingId } })).toBe(1);
    });

    it("validates input and enforces seller ownership", async () => {
      const { listingId, seller } = await setup();
      const owner = await createTestUser(db, { role: "SELLER", sellerId: seller.id });
      const otherSeller = await createTestUser(db, { role: "SELLER" });
      const customer = await createTestUser(db);

      await expect(changePrice(owner, listingId, { price: "0" })).rejects.toBeInstanceOf(ValidationError);
      expect((await changePrice(owner, listingId, { price: "95.00" })).changed).toBe(true);
      await expect(changePrice(otherSeller, listingId, { price: "1.00" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(changePrice(customer, listingId, { price: "1.00" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      expect((await db.sellerListing.findUniqueOrThrow({ where: { id: listingId } })).price.toFixed(2)).toBe(
        "95.00",
      );
    });

    it("concurrent changes serialize: the history forms one unbroken previous→price chain", async () => {
      const { admin, listingId } = await setup();
      const prices = Array.from({ length: 10 }, (_, i) => `${110 + i}.00`);
      const results = await Promise.allSettled(
        prices.map((price) => changePrice(admin, listingId, { price })),
      );
      expect(results.every((r) => r.status === "fulfilled")).toBe(true);

      const history = await db.priceHistory.findMany({
        where: { listingId },
        orderBy: [{ changedAt: "asc" }, { id: "asc" }],
      });
      expect(history).toHaveLength(11);
      for (let i = 1; i < history.length; i++) {
        expect(history[i]!.previousPrice?.toFixed(2)).toBe(history[i - 1]!.price.toFixed(2));
      }
      const listing = await db.sellerListing.findUniqueOrThrow({ where: { id: listingId } });
      expect(listing.price.toFixed(2)).toBe(history.at(-1)!.price.toFixed(2));
    });
  });

  describe("adjustStock", () => {
    it("records every change in the ledger and keeps quantity = sum of deltas", async () => {
      const { admin, listingId } = await setup(5);
      await adjustStock(admin, listingId, { delta: 10, reason: "RESTOCK", note: "Yeni sevkiyat" });
      await adjustStock(admin, listingId, { delta: -3, reason: "CORRECTION" });

      const inv = await db.inventory.findUniqueOrThrow({
        where: { listingId },
        include: { movements: true },
      });
      expect(inv.quantity).toBe(12);
      expect(inv.movements.reduce((s, m) => s + m.delta, 0)).toBe(12);
      expect(inv.movements.find((m) => m.reason === "RESTOCK")).toMatchObject({
        delta: 10,
        quantityAfter: 15,
        note: "Yeni sevkiyat",
        actorId: admin.userId,
      });
    });

    it("never goes negative and records nothing on failure", async () => {
      const { admin, listingId } = await setup(2);
      await expect(
        adjustStock(admin, listingId, { delta: -3, reason: "MANUAL_ADJUSTMENT" }),
      ).rejects.toBeInstanceOf(InsufficientStockError);
      const inv = await db.inventory.findUniqueOrThrow({
        where: { listingId },
        include: { movements: true },
      });
      expect(inv.quantity).toBe(2);
      expect(inv.movements).toHaveLength(1);
    });

    it("10 concurrent −1 adjustments on stock 5: exactly 5 succeed, quantity ends at 0", async () => {
      const { admin, listingId } = await setup(5);
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, () =>
          adjustStock(admin, listingId, { delta: -1, reason: "MANUAL_ADJUSTMENT" }),
        ),
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const insufficient = results.filter(
        (r) => r.status === "rejected" && r.reason instanceof InsufficientStockError,
      ).length;
      expect(ok).toBe(5);
      expect(insufficient).toBe(5);

      const inv = await db.inventory.findUniqueOrThrow({
        where: { listingId },
        include: { movements: true },
      });
      expect(inv.quantity).toBe(0);
      expect(inv.movements.reduce((s, m) => s + m.delta, 0)).toBe(0);
      expect(inv.movements.every((m) => m.quantityAfter >= 0)).toBe(true);
    });

    it("sellers can adjust only their own stock", async () => {
      const { listingId } = await setup(5);
      const other = await createTestUser(db, { role: "SELLER" });
      await expect(adjustStock(other, listingId, { delta: 1, reason: "RESTOCK" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    it("low-stock list reflects thresholds (admin only)", async () => {
      const { admin, listingId } = await setup(3);
      const low = await listLowStock(admin);
      expect(low.map((r) => r.listingId)).toEqual([listingId]); // 3 <= default 5
      expect(low[0]).toMatchObject({ price: "100.00", currency: "TRY", quantity: 3 });
      await setLowStockThreshold(admin, listingId, { threshold: 2 });
      expect(await listLowStock(admin)).toHaveLength(0);
      const customer = await createTestUser(db);
      await expect(listLowStock(customer)).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe("price history read model", () => {
    it("builds the chart series only from real history rows of active offers", async () => {
      const { admin, product, variant, listingId } = await setup(5, "100.00");
      await db.product.update({ where: { id: product.id }, data: { status: "PUBLISHED" } });
      const seller2 = await createSellerFixture(db);
      const { id: second } = await createListing(admin, seller2.id, {
        variantId: variant.id,
        price: "120.00",
        initialStock: 1,
      });
      await changePrice(admin, second, { price: "90.00" });

      const [series] = await getProductPriceHistory(null, product.id);
      expect(series?.activeOffers).toBe(2);
      expect(series?.points.map((p) => p.price)).toEqual(["100.00", "90.00"]);

      // Pausing an offer removes it from the series (documented simplification).
      await db.sellerListing.update({ where: { id: second }, data: { status: "PAUSED" } });
      const [after] = await getProductPriceHistory(null, product.id);
      expect(after?.points.map((p) => p.price)).toEqual(["100.00"]);
      expect(listingId).toBeTruthy();
    });

    it("unpublished products' history is admin-only", async () => {
      const { product } = await setup();
      const customer = await createTestUser(db);
      await expect(getProductPriceHistory(customer, product.id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getProductPriceHistory(null, product.id)).rejects.toThrow();
    });
  });

  describe("seller panel", () => {
    it("lists only the signed-in seller's own offers", async () => {
      const { seller, listingId, admin, variant } = await setup();
      const other = await createSellerFixture(db);
      await createListing(admin, other.id, { variantId: variant.id, price: "50", initialStock: 1 });
      const me = await createTestUser(db, { role: "SELLER", sellerId: seller.id });

      const mine = await listMyListings(me);
      expect(mine.listings.map((l) => l.id)).toEqual([listingId]);
      await expect(listMyListings(await createTestUser(db))).rejects.toBeInstanceOf(ForbiddenError);
    });
  });
});
