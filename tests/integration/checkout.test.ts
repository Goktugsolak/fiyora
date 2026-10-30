import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import {
  ConflictError,
  ForbiddenError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
} from "@/server/errors";
import { addToCart, getMyCart, removeCartItem, updateCartItem } from "@/server/services/cart";
import { checkout, GUEST_ADDRESS_TITLE } from "@/server/services/checkout";
import { transferGuestData } from "@/server/services/guest";
import { createListing } from "@/server/services/listing";
import { changeOrderStatus, getMyOrder, listMyOrders, listOrdersAdmin } from "@/server/services/order";
import { changePrice } from "@/server/services/pricing";
import { createCatalogFixture, createSellerFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("cart, checkout and orders (test DB)", () => {
  const db = getDb();

  beforeAll(() => requireTestDatabaseUrl());
  beforeEach(async () => resetAllTables(db));
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  async function customerWithAddress() {
    const user = await createTestUser(db);
    const address = await db.address.create({
      data: {
        userId: user.userId,
        title: "Ev",
        fullName: "Test Müşteri",
        phone: "+905551112233",
        city: "İstanbul",
        district: "Kadıköy",
        line: "Örnek Sok. 1",
      },
    });
    return { user, address };
  }

  /** Published product, two sellers' offers. */
  async function catalog(stockA = 5, stockB = 5) {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const f = await createCatalogFixture(db);
    await db.product.update({ where: { id: f.product.id }, data: { status: "PUBLISHED" } });
    const sellerA = await createSellerFixture(db);
    const sellerB = await createSellerFixture(db);
    const a = await createListing(admin, sellerA.id, {
      variantId: f.variant.id,
      price: "100.10",
      initialStock: stockA,
    });
    const b = await createListing(admin, sellerB.id, {
      variantId: f.variant.id,
      price: "250.25",
      initialStock: stockB,
    });
    return { admin, ...f, listingA: a.id, listingB: b.id, sellerA, sellerB };
  }

  const stockOf = async (listingId: string) =>
    (await db.inventory.findUniqueOrThrow({ where: { listingId } })).quantity;
  const attempt = (
    addressId: string,
    simulatedOutcome: "SUCCESS" | "FAILED" = "SUCCESS",
    key = randomUUID(),
  ) => ({
    addressId,
    idempotencyKey: key,
    simulatedOutcome,
  });

  describe("cart", () => {
    it("adds, merges, caps at 99, updates and removes only own lines", async () => {
      const c = await catalog();
      const { user } = await customerWithAddress();
      const other = await createTestUser(db);

      await addToCart(user, { listingId: c.listingA, quantity: 2 });
      await addToCart(user, { listingId: c.listingA, quantity: 3 });
      let cart = await getMyCart(user);
      expect(cart.lines).toHaveLength(1);
      expect(cart.lines[0]).toMatchObject({ quantity: 5, unitPrice: "100.10", lineTotal: "500.50" });

      await addToCart(user, { listingId: c.listingA, quantity: 99 });
      expect((await getMyCart(user)).lines[0]?.quantity).toBe(99);
      await expect(addToCart(user, { listingId: c.listingA, quantity: 100 })).rejects.toBeInstanceOf(
        ValidationError,
      );

      const lineId = (await getMyCart(user)).lines[0]!.id;
      await expect(updateCartItem(other, lineId, { quantity: 1 })).rejects.toBeInstanceOf(NotFoundError);
      await expect(removeCartItem(other, lineId)).rejects.toBeInstanceOf(NotFoundError);
      await updateCartItem(user, lineId, { quantity: 2 });
      cart = await getMyCart(user);
      expect(cart).toMatchObject({ subtotal: "200.20", shippingTotal: "49.90", total: "250.10" });
      expect(await getMyCart(other)).toMatchObject({ lines: [], itemCount: 0 });
      await removeCartItem(user, lineId);
      expect((await getMyCart(user)).lines).toEqual([]);
    });

    it("rejects offers that are not for sale and flags lines that became unavailable", async () => {
      const c = await catalog(0);
      const { user } = await customerWithAddress();
      await db.sellerListing.update({ where: { id: c.listingB }, data: { status: "PAUSED" } });
      await expect(addToCart(user, { listingId: c.listingB })).rejects.toBeInstanceOf(NotFoundError);
      await expect(addToCart(null, { listingId: c.listingA })).rejects.toThrow();

      await addToCart(user, { listingId: c.listingA });
      expect((await getMyCart(user)).lines[0]?.problem).toBe("OUT_OF_STOCK");
      await db.sellerListing.update({ where: { id: c.listingA }, data: { status: "PAUSED" } });
      const cart = await getMyCart(user);
      expect(cart.lines[0]?.problem).toBe("UNAVAILABLE");
      // Nothing purchasable: no shipping fee either.
      expect(cart).toMatchObject({ subtotal: "0.00", shippingTotal: "0.00", total: "0.00" });
    });
  });

  describe("checkout", () => {
    it("computes totals on the server, snapshots lines, decrements stock and empties the cart", async () => {
      const c = await catalog(5, 5);
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 2 });
      await addToCart(user, { listingId: c.listingB, quantity: 1 });

      // A client-sent price/total is not part of the schema and is ignored.
      const r = await checkout(user, { ...attempt(address.id), total: "1.00", price: "0.01" });
      expect(r).toMatchObject({ status: "PAID", reused: false });
      expect(r.orderNumber).toMatch(/^SM-\d{8}-\d{6}$/);

      const order = await getMyOrder(user, r.orderId);
      expect(order.subtotal.toFixed(2)).toBe("450.45"); // 2 × 100.10 + 250.25
      expect(order.shippingTotal.toFixed(2)).toBe("49.90"); // flat fee (ADR-031)
      expect(order.total.toFixed(2)).toBe("500.35");
      expect(
        order.items.map((i) => [i.sellerName, i.unitPrice.toFixed(2), i.quantity, i.lineTotal.toFixed(2)]),
      ).toEqual(
        expect.arrayContaining([
          [c.sellerA.name, "100.10", 2, "200.20"],
          [c.sellerB.name, "250.25", 1, "250.25"],
        ]),
      );
      expect(order.shippingAddress).toMatchObject({ city: "İstanbul", fullName: "Test Müşteri" });
      expect(order.payments).toMatchObject([{ status: "SUCCESS", provider: "SIMULATED" }]);
      expect(await stockOf(c.listingA)).toBe(3);
      expect(await stockOf(c.listingB)).toBe(4);
      expect((await getMyCart(user)).lines).toEqual([]);

      const sales = await db.inventoryMovement.findMany({ where: { orderId: r.orderId } });
      expect(sales.map((m) => [m.reason, m.delta]).sort()).toEqual([
        ["SALE", -1],
        ["SALE", -2],
      ]);
    });

    it("failed simulated payment keeps the order as a record, stock and cart unchanged", async () => {
      const c = await catalog(5);
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 2 });

      const r = await checkout(user, attempt(address.id, "FAILED"));
      expect(r.status).toBe("PAYMENT_FAILED");
      const order = await getMyOrder(user, r.orderId);
      expect(order.payments).toMatchObject([
        { status: "FAILED", failureReason: "INSUFFICIENT_FUNDS_SIMULATED" },
      ]);
      expect(order.paidAt).toBeNull();
      expect(await stockOf(c.listingA)).toBe(5);
      expect((await getMyCart(user)).lines).toHaveLength(1);
      expect(await db.inventoryMovement.count({ where: { orderId: r.orderId } })).toBe(0);

      // Retrying (new key) can succeed.
      expect((await checkout(user, attempt(address.id))).status).toBe("PAID");
      expect(await stockOf(c.listingA)).toBe(3);
    });

    it("insufficient stock rolls everything back (no order, no payment, stock and cart intact)", async () => {
      const c = await catalog(5, 1);
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 2 });
      await addToCart(user, { listingId: c.listingB, quantity: 2 });

      const rejected = checkout(user, attempt(address.id));
      await expect(rejected).rejects.toBeInstanceOf(InsufficientStockError);
      await expect(rejected).rejects.toMatchObject({ messageKey: "checkoutInsufficientStock" });
      expect(await db.order.count()).toBe(0);
      expect(await db.payment.count()).toBe(0);
      expect(await stockOf(c.listingA)).toBe(5);
      expect(await stockOf(c.listingB)).toBe(1);
      expect((await getMyCart(user)).lines).toHaveLength(2);
    });

    it("rejects unavailable offers, an empty cart and someone else's address", async () => {
      const c = await catalog();
      const { user, address } = await customerWithAddress();
      const stranger = await customerWithAddress();

      await expect(checkout(user, attempt(address.id))).rejects.toBeInstanceOf(ConflictError); // empty
      await addToCart(user, { listingId: c.listingA });
      await expect(checkout(user, attempt(stranger.address.id))).rejects.toBeInstanceOf(NotFoundError);
      await db.sellerListing.update({ where: { id: c.listingA }, data: { status: "PAUSED" } });
      await expect(checkout(user, attempt(address.id))).rejects.toBeInstanceOf(ConflictError);
      await expect(
        checkout(user, { addressId: address.id, simulatedOutcome: "SUCCESS" }),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(await db.order.count()).toBe(0);
    });

    it("is idempotent: the same key (sequential or concurrent) yields one order", async () => {
      const c = await catalog(10);
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 1 });
      const key = randomUUID();

      const first = await checkout(user, attempt(address.id, "SUCCESS", key));
      const second = await checkout(user, attempt(address.id, "SUCCESS", key));
      expect(second).toEqual({ ...first, reused: true });

      await addToCart(user, { listingId: c.listingA, quantity: 1 });
      const key2 = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 5 }, () => checkout(user, attempt(address.id, "SUCCESS", key2))),
      );
      expect(new Set(results.map((r) => r.orderId)).size).toBe(1);
      expect(await db.order.count()).toBe(2);
      expect(await stockOf(c.listingA)).toBe(8);
    });

    it("parallel checkouts for the last unit: exactly one succeeds", async () => {
      const c = await catalog(1);
      const buyers = await Promise.all(Array.from({ length: 4 }, () => customerWithAddress()));
      for (const b of buyers) await addToCart(b.user, { listingId: c.listingA });

      const results = await Promise.allSettled(buyers.map((b) => checkout(b.user, attempt(b.address.id))));
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(
        results.filter((r) => r.status === "rejected" && r.reason instanceof InsufficientStockError),
      ).toHaveLength(3);
      expect(await stockOf(c.listingA)).toBe(0);
      expect(await db.order.count()).toBe(1);
    });

    it("order snapshots do not change when the price or product name changes later", async () => {
      const c = await catalog();
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 1 });
      const r = await checkout(user, attempt(address.id));

      await changePrice(c.admin, c.listingA, { price: "999.99" });
      await db.product.update({ where: { id: c.product.id }, data: { name: "Yeni Ad" } });
      const order = await getMyOrder(user, r.orderId);
      expect(order.items[0]).toMatchObject({ productName: c.product.name });
      expect(order.items[0]?.unitPrice.toFixed(2)).toBe("100.10");
      expect(order.total.toFixed(2)).toBe("150.00"); // 100.10 + 49.90 shipping
    });
  });

  describe("orders", () => {
    it("someone else's order is a 404; lists are per user", async () => {
      const c = await catalog();
      const { user, address } = await customerWithAddress();
      const other = await createTestUser(db);
      await addToCart(user, { listingId: c.listingA });
      const r = await checkout(user, attempt(address.id));

      await expect(getMyOrder(other, r.orderId)).rejects.toBeInstanceOf(NotFoundError);
      expect(await listMyOrders(other)).toEqual([]);
      expect((await listMyOrders(user)).map((o) => o.id)).toEqual([r.orderId]);
    });

    it("admin status flow; cancelling restores stock; invalid transitions and non-admins rejected", async () => {
      const c = await catalog(5);
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 2 });
      const r = await checkout(user, attempt(address.id));
      expect(await stockOf(c.listingA)).toBe(3);

      await expect(changeOrderStatus(user, r.orderId, { status: "PREPARING" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(changeOrderStatus(c.admin, r.orderId, { status: "DELIVERED" })).rejects.toBeInstanceOf(
        ConflictError,
      );
      await changeOrderStatus(c.admin, r.orderId, { status: "PREPARING" });
      await changeOrderStatus(c.admin, r.orderId, { status: "CANCELLED" });
      expect(await stockOf(c.listingA)).toBe(5);
      const movements = await db.inventoryMovement.findMany({
        where: { orderId: r.orderId },
        orderBy: { createdAt: "asc" },
      });
      expect(movements.map((m) => [m.reason, m.delta])).toEqual([
        ["SALE", -2],
        ["ORDER_CANCELLED", 2],
      ]);
      await expect(changeOrderStatus(c.admin, r.orderId, { status: "PREPARING" })).rejects.toBeInstanceOf(
        ConflictError,
      );
      expect(await db.auditLog.count({ where: { action: "order.status", entityId: r.orderId } })).toBe(2);

      await addToCart(user, { listingId: c.listingA });
      const failed = await checkout(user, attempt(address.id, "FAILED"));
      await expect(
        changeOrderStatus(c.admin, failed.orderId, { status: "PREPARING" }),
      ).rejects.toBeInstanceOf(ConflictError);

      const page = await listOrdersAdmin(c.admin, { status: "CANCELLED" });
      expect(page.items.map((o) => o.id)).toEqual([r.orderId]);
      await expect(listOrdersAdmin(user, {})).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("payments are append-only and totals are enforced by the database", async () => {
      const c = await catalog();
      const { user, address } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA });
      const r = await checkout(user, attempt(address.id));
      const payment = await db.payment.findFirstOrThrow({ where: { orderId: r.orderId } });
      await expect(db.payment.update({ where: { id: payment.id }, data: { amount: "1" } })).rejects.toThrow(
        /append-only/,
      );
      await expect(db.order.update({ where: { id: r.orderId }, data: { total: "1.00" } })).rejects.toThrow();
    });
  });

  describe("guest checkout (ADR-036)", () => {
    async function guest() {
      const user = await createTestUser(db);
      await db.user.update({ where: { id: user.userId }, data: { isAnonymous: true } });
      return { ...user, isGuest: true as const };
    }
    const guestAttempt = (simulatedOutcome: "SUCCESS" | "FAILED" = "SUCCESS", key = randomUUID()) => ({
      contactEmail: "misafir@example.com",
      address: {
        fullName: "Misafir Müşteri",
        phone: "+905551112233",
        city: "Ankara",
        district: "Çankaya",
        line: "Atatürk Bulvarı No 1",
        postalCode: "",
      },
      idempotencyKey: key,
      simulatedOutcome,
    });

    it("orders with a typed address and contact e-mail, stock and cart behave as for members", async () => {
      const c = await catalog(5);
      const g = await guest();
      await addToCart(g, { listingId: c.listingA, quantity: 2 });

      const key = randomUUID();
      const r = await checkout(g, guestAttempt("SUCCESS", key));
      expect(r.status).toBe("PAID");
      expect(await checkout(g, guestAttempt("SUCCESS", key))).toMatchObject({ orderId: r.orderId, reused: true });

      const order = await getMyOrder(g, r.orderId);
      expect(order.contactEmail).toBe("misafir@example.com");
      expect(order.shippingAddress).toMatchObject({
        title: GUEST_ADDRESS_TITLE,
        fullName: "Misafir Müşteri",
        city: "Ankara",
        postalCode: null,
      });
      expect(await stockOf(c.listingA)).toBe(3);
      expect((await getMyCart(g)).lines).toHaveLength(0);
      // Nothing is saved to the address book.
      expect(await db.address.count({ where: { userId: g.userId } })).toBe(0);
    });

    it("rejects a guest without e-mail/address and a member without a saved address id", async () => {
      const c = await catalog();
      const g = await guest();
      await addToCart(g, { listingId: c.listingA });
      await expect(
        checkout(g, { ...guestAttempt(), contactEmail: "gecersiz" }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(checkout(g, { addressId: "x", idempotencyKey: randomUUID(), simulatedOutcome: "SUCCESS" }))
        .rejects.toBeInstanceOf(ValidationError);

      const member = await createTestUser(db);
      await addToCart(member, { listingId: c.listingA });
      await expect(checkout(member, guestAttempt())).rejects.toBeInstanceOf(ValidationError);
      expect(await db.order.count()).toBe(0);
    });

    it("moves the guest's orders and merges the cart into the account on sign-in", async () => {
      const c = await catalog(10, 10);
      const g = await guest();
      await addToCart(g, { listingId: c.listingA });
      const placed = await checkout(g, guestAttempt());
      await addToCart(g, { listingId: c.listingA, quantity: 2 });
      await addToCart(g, { listingId: c.listingB, quantity: 1 });

      const { user } = await customerWithAddress();
      await addToCart(user, { listingId: c.listingA, quantity: 1 });

      await transferGuestData(g.userId, user.userId);

      expect((await listMyOrders(user)).map((o) => o.id)).toEqual([placed.orderId]);
      expect(await listMyOrders(g)).toHaveLength(0);
      const cart = await getMyCart(user);
      const qty = Object.fromEntries(cart.lines.map((l) => [l.listingId, l.quantity]));
      expect(qty).toEqual({ [c.listingA]: 3, [c.listingB]: 1 });
      expect((await getMyCart(g)).lines).toHaveLength(0);
      // The guest row stays for the append-only ledgers that reference it.
      expect(await db.inventoryMovement.count({ where: { actorId: g.userId } })).toBe(1);
      expect(await db.auditLog.count({ where: { action: "guest.merge", actorId: user.userId } })).toBe(1);

      // Only an anonymous user's data can be moved.
      const other = await createTestUser(db);
      await addToCart(other, { listingId: c.listingB });
      await transferGuestData(other.userId, user.userId);
      expect((await getMyCart(other)).lines).toHaveLength(1);
    });
  });
});
