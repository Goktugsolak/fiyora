import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, NotFoundError } from "@/server/errors";
import { listAuditLogs } from "@/server/services/audit";
import { addToCart } from "@/server/services/cart";
import { checkout } from "@/server/services/checkout";
import { createListing } from "@/server/services/listing";
import { changeOrderStatus } from "@/server/services/order";
import { changePrice } from "@/server/services/pricing";
import { buildReportCsv, getDashboard, getReports } from "@/server/services/reports";
import { listUsersAdmin, setUserBanned } from "@/server/services/user";
import { todayInIstanbul } from "@/validators/reports";
import { createCatalogFixture, createSellerFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("reports, users and audit (test DB)", () => {
  const db = getDb();

  beforeAll(() => requireTestDatabaseUrl());
  beforeEach(async () => resetAllTables(db));
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  /**
   * Known data set, all today (order totals include the 49.90 flat shipping fee, ADR-031):
   *  - order A: PAID, 2 × 100.10 = 200.20 + 49.90 = 250.10 (stays paid)
   *  - order B: payment FAILED (250.10)
   *  - order C: PAID 1 × 250.25 + 49.90 = 300.15, then CANCELLED (stock returned)
   *  - one price change 100.10 → 90.09 (−10.0 %) after the orders
   */
  async function knownData() {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const customer = await createTestUser(db);
    const address = await db.address.create({
      data: {
        userId: customer.userId,
        title: "Ev",
        fullName: "Test",
        phone: "+905551112233",
        city: "İstanbul",
        district: "Kadıköy",
        line: "Sok. 1",
      },
    });
    const f = await createCatalogFixture(db);
    await db.product.update({ where: { id: f.product.id }, data: { status: "PUBLISHED" } });
    const a = await createListing(admin, (await createSellerFixture(db)).id, {
      variantId: f.variant.id,
      price: "100.10",
      initialStock: 10,
    });
    const b = await createListing(admin, (await createSellerFixture(db)).id, {
      variantId: f.variant.id,
      price: "250.25",
      initialStock: 10,
    });
    const attempt = (outcome: "SUCCESS" | "FAILED") => ({
      addressId: address.id,
      idempotencyKey: randomUUID(),
      simulatedOutcome: outcome,
    });

    await addToCart(customer, { listingId: a.id, quantity: 2 });
    await checkout(customer, attempt("FAILED"));
    await checkout(customer, attempt("SUCCESS"));
    await addToCart(customer, { listingId: b.id, quantity: 1 });
    const c = await checkout(customer, attempt("SUCCESS"));
    await changeOrderStatus(admin, c.orderId, { status: "CANCELLED" });
    await changePrice(admin, a.id, { price: "90.09" });
    return { admin, customer, f };
  }

  const today = () => ({ from: todayInIstanbul(), to: todayInIstanbul() });

  it("report figures match the known data", async () => {
    const { admin, f } = await knownData();
    const r = await getReports(admin, today());

    expect(r.orders.byStatus).toEqual(
      [
        { status: "PAID", count: 1, total: "250.10" },
        { status: "PAYMENT_FAILED", count: 1, total: "250.10" },
        { status: "CANCELLED", count: 1, total: "300.15" },
      ].sort((x, y) => x.status.localeCompare(y.status)),
    );
    expect(r.orders).toMatchObject({ paidCount: 1, revenue: "250.10", averageOrder: "250.10" });
    expect(r.orders.daily).toEqual([{ day: todayInIstanbul(), orders: 1, revenue: "250.10" }]);

    expect(r.categories).toEqual([{ name: f.category.name, products: 1, units: 2, revenue: "200.20" }]);

    expect(r.stock).toMatchObject({ activeListings: 2, units: 18, outOfStock: 0 });
    expect(r.stock.movements).toEqual([
      { reason: "INITIAL", count: 2, delta: 20 },
      { reason: "ORDER_CANCELLED", count: 1, delta: 1 },
      { reason: "SALE", count: 2, delta: -3 },
    ]);

    expect(r.prices).toMatchObject({ changes: 1, increases: 0, decreases: 1, averageChangePercent: "-10.0" });
    expect(r.prices.biggestDrops[0]).toMatchObject({ from: "100.10", to: "90.09", percent: "-10.0" });

    expect(r.payments.byStatus).toEqual([
      { status: "FAILED", count: 1, amount: "250.10" },
      { status: "SUCCESS", count: 2, amount: "550.25" },
    ]);
    expect(r.payments.successRate).toBe("66.7");
    expect(r.newUsers).toBe(2);

    const dash = await getDashboard(admin);
    expect(dash).toMatchObject({
      today: { orders: 1, revenue: "250.10" },
      last7: { orders: 1, revenue: "250.10", paymentSuccessRate: "66.7" },
      pendingReviews: 0,
    });
    expect(dash.recentOrders).toHaveLength(3);
  });

  it("an empty range reports zeros, not invented numbers", async () => {
    const { admin } = await knownData();
    const r = await getReports(admin, { from: "2020-01-01", to: "2020-01-31" });
    expect(r.orders).toMatchObject({ paidCount: 0, revenue: "0.00", averageOrder: null, byStatus: [] });
    expect(r.orders.daily).toHaveLength(31);
    expect(r.orders.daily.every((d) => d.orders === 0)).toBe(true);
    expect(r.payments).toEqual({ byStatus: [], successRate: null });
    expect(r.prices.averageChangePercent).toBeNull();
  });

  it("CSV export: no personal data, audited, escaped", async () => {
    const { admin, customer } = await knownData();
    const { csv, filename } = await buildReportCsv(admin, "orders", today());
    expect(filename).toMatch(/^smartmarket-orders-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv).toBe(`﻿day,paid_orders,revenue_try\r\n${todayInIstanbul()},1,250.10\r\n`);
    const all = (
      await Promise.all(
        (["orders", "categories", "stock", "prices", "payments"] as const).map((k) =>
          buildReportCsv(admin, k, today()),
        ),
      )
    )
      .map((x) => x.csv)
      .join("\n");
    const user = await db.user.findUniqueOrThrow({ where: { id: customer.userId } });
    expect(all).not.toContain(user.email);
    expect(all).not.toContain("Kadıköy");
    expect(await db.auditLog.count({ where: { action: "report.export" } })).toBe(6);
  });

  it("non-admins are rejected everywhere", async () => {
    await knownData();
    const customer = await createTestUser(db);
    const seller = await createTestUser(db, { role: "SELLER" });
    for (const actor of [customer, seller]) {
      await expect(getReports(actor, today())).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getDashboard(actor)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(buildReportCsv(actor, "orders", today())).rejects.toBeInstanceOf(ForbiddenError);
      await expect(listUsersAdmin(actor, {})).rejects.toBeInstanceOf(ForbiddenError);
      await expect(listAuditLogs(actor, {})).rejects.toBeInstanceOf(ForbiddenError);
      await expect(setUserBanned(actor, customer.userId, { banned: true })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    }
    await expect(getReports(null, today())).rejects.toThrow();
  });

  it("blocking: revokes sessions; no self-block; last active admin protected; audited", async () => {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const other = await createTestUser(db);
    await db.session.create({
      data: { token: randomUUID(), userId: other.userId, expiresAt: new Date(Date.now() + 3_600_000) },
    });

    expect(await setUserBanned(admin, other.userId, { banned: true })).toEqual({ changed: true });
    expect(await db.session.count({ where: { userId: other.userId } })).toBe(0);
    expect((await db.user.findUniqueOrThrow({ where: { id: other.userId } })).banned).toBe(true);
    expect(await setUserBanned(admin, other.userId, { banned: true })).toEqual({ changed: false });
    expect(await setUserBanned(admin, other.userId, { banned: false })).toEqual({ changed: true });

    await expect(setUserBanned(admin, admin.userId, { banned: true })).rejects.toBeInstanceOf(ConflictError);
    const admin2 = await createTestUser(db, { role: "ADMIN" });
    await setUserBanned(admin2, admin.userId, { banned: true });
    // admin2 is now the only active admin; another admin cannot block them.
    await expect(setUserBanned(admin, admin2.userId, { banned: true })).rejects.toBeInstanceOf(ConflictError);
    await expect(setUserBanned(admin2, "missing-user", { banned: true })).rejects.toBeInstanceOf(
      NotFoundError,
    );

    const page = await listUsersAdmin(admin2, { banned: "1" });
    expect(page.items.map((u) => u.id)).toEqual([admin.userId]);
    expect(Object.keys(page.items[0]!)).not.toContain("password");

    const audit = await listAuditLogs(admin2, { action: "user." });
    expect(audit.items.map((a) => a.action).sort()).toEqual(["user.ban", "user.ban", "user.unban"]);
    expect(audit.actions).toEqual(expect.arrayContaining(["user.ban", "user.unban"]));
  });
});
