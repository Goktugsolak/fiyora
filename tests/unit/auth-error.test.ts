import { describe, expect, it } from "vitest";
import { authErrorKey } from "@/components/auth/auth-error";

describe("authErrorKey", () => {
  it("reports a blocked account only for the ACCOUNT_BANNED code", () => {
    expect(authErrorKey({ status: 403, code: "ACCOUNT_BANNED" }, "auth.login.failed")).toBe(
      "auth.login.blocked",
    );
    // e.g. Better Auth's origin check: not a blocked account.
    expect(authErrorKey({ status: 403, code: "INVALID_ORIGIN" }, "auth.login.failed")).toBe(
      "auth.login.forbidden",
    );
    expect(authErrorKey({ status: 403 }, "auth.login.failed")).toBe("auth.login.forbidden");
  });

  it("rate limit and fallback", () => {
    expect(authErrorKey({ status: 429 }, "auth.login.failed")).toBe("auth.login.rateLimited");
    expect(authErrorKey({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" }, "auth.login.failed")).toBe(
      "auth.login.failed",
    );
    expect(authErrorKey(null, "auth.register.failed")).toBe("auth.register.failed");
  });
});
