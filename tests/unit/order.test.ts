import { describe, expect, it } from "vitest";
import {
  addToCartSchema,
  adminOrderQuerySchema,
  canTransition,
  checkoutSchema,
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
} from "@/validators/order";

describe("checkoutSchema", () => {
  const valid = {
    addressId: "addr_1",
    idempotencyKey: "0b7e6f0e-3c1a-4c55-9d1e-2a3b4c5d6e7f",
    simulatedOutcome: "SUCCESS",
  };

  it("accepts a valid attempt and strips client-sent prices", () => {
    const parsed = checkoutSchema.parse({ ...valid, total: "1.00", price: "0.01", items: [] });
    expect(parsed).toEqual(valid);
  });

  it("requires an idempotency key of safe characters", () => {
    expect(checkoutSchema.safeParse({ ...valid, idempotencyKey: undefined }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, idempotencyKey: "short" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, idempotencyKey: "abc def ghi'; --" }).success).toBe(false);
  });

  it("accepts only the two simulated outcomes", () => {
    expect(checkoutSchema.safeParse({ ...valid, simulatedOutcome: "FAILED" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...valid, simulatedOutcome: "REFUND" }).success).toBe(false);
  });
});

describe("addToCartSchema", () => {
  it("defaults quantity to 1 and enforces 1..99", () => {
    expect(addToCartSchema.parse({ listingId: "l1" }).quantity).toBe(1);
    expect(addToCartSchema.safeParse({ listingId: "l1", quantity: 0 }).success).toBe(false);
    expect(addToCartSchema.safeParse({ listingId: "l1", quantity: 100 }).success).toBe(false);
    expect(addToCartSchema.safeParse({ listingId: "l1", quantity: 1.5 }).success).toBe(false);
  });
});

describe("order transitions", () => {
  it("follows the paid → preparing → shipped → delivered flow", () => {
    expect(canTransition("PAID", "PREPARING")).toBe(true);
    expect(canTransition("PREPARING", "SHIPPED")).toBe(true);
    expect(canTransition("SHIPPED", "DELIVERED")).toBe(true);
    expect(canTransition("PAID", "DELIVERED")).toBe(false);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
  });

  it("final states have no way out", () => {
    for (const s of ["PAYMENT_FAILED", "DELIVERED", "CANCELLED", "PENDING_PAYMENT"] as const) {
      expect(ORDER_TRANSITIONS[s]).toEqual([]);
      for (const to of ORDER_STATUSES) expect(canTransition(s, to)).toBe(false);
    }
  });
});

describe("adminOrderQuerySchema", () => {
  it("falls back to defaults on bad input", () => {
    expect(adminOrderQuerySchema.parse({ status: "NOPE", page: "-3", pageSize: "1000" })).toEqual({
      status: undefined,
      q: undefined,
      page: 1,
      pageSize: 25,
    });
  });
});
