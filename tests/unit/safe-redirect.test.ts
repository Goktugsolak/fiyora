import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps same-origin relative paths with query and hash", () => {
    expect(safeRedirectPath("/addresses")).toBe("/addresses");
    expect(safeRedirectPath("/search?q=laptop#sonuc")).toBe("/search?q=laptop#sonuc");
  });

  it.each([
    ["https://evil.example/phish"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["evil.example"],
    ["/\u0000x"],
    [""],
  ])("rejects %j", (input) => {
    expect(safeRedirectPath(input)).toBe("/");
  });

  it("returns the fallback for null/undefined", () => {
    expect(safeRedirectPath(null, "/profile")).toBe("/profile");
    expect(safeRedirectPath(undefined)).toBe("/");
  });
});
