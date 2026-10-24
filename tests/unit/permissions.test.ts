import { describe, expect, it } from "vitest";
import {
  assertAuthenticated,
  assertRole,
  canAssignRoles,
  hasRole,
  isRole,
  type Actor,
} from "@/server/auth/permissions";
import { ForbiddenError, UnauthorizedError } from "@/server/errors";

const customer: Actor = { userId: "u1", role: "CUSTOMER" };
const seller: Actor = { userId: "u2", role: "SELLER" };
const admin: Actor = { userId: "u3", role: "ADMIN" };

describe("isRole", () => {
  it("accepts only the three defined roles", () => {
    expect(isRole("ADMIN")).toBe(true);
    expect(isRole("CUSTOMER")).toBe(true);
    expect(isRole("admin")).toBe(false);
    expect(isRole("SUPERADMIN")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});

describe("hasRole", () => {
  it("matches any of the given roles", () => {
    expect(hasRole(admin, "ADMIN")).toBe(true);
    expect(hasRole(seller, "ADMIN", "SELLER")).toBe(true);
    expect(hasRole(customer, "ADMIN", "SELLER")).toBe(false);
  });

  it("is false for anonymous users", () => {
    expect(hasRole(null, "CUSTOMER")).toBe(false);
  });
});

describe("assertAuthenticated / assertRole", () => {
  it("throws UnauthorizedError for anonymous users", () => {
    expect(() => assertAuthenticated(null)).toThrow(UnauthorizedError);
    expect(() => assertRole(undefined, "ADMIN")).toThrow(UnauthorizedError);
  });

  it("throws ForbiddenError for the wrong role", () => {
    expect(() => assertRole(customer, "ADMIN")).toThrow(ForbiddenError);
    expect(() => assertRole(seller, "ADMIN")).toThrow(ForbiddenError);
  });

  it("passes for an allowed role", () => {
    expect(() => assertRole(admin, "ADMIN")).not.toThrow();
  });
});

describe("canAssignRoles", () => {
  it("is admin-only", () => {
    expect(canAssignRoles(admin)).toBe(true);
    expect(canAssignRoles(seller)).toBe(false);
    expect(canAssignRoles(customer)).toBe(false);
    expect(canAssignRoles(null)).toBe(false);
  });
});
