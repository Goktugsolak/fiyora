import { describe, expect, it } from "vitest";
import { parseAuthEnv, parseServerEnv } from "@/server/env";

const validUrl = "postgresql://user:pw@localhost:5432/db";

describe("parseServerEnv", () => {
  it("accepts a PostgreSQL URL and defaults NODE_ENV", () => {
    const env = parseServerEnv({ DATABASE_URL: validUrl });
    expect(env.DATABASE_URL).toBe(validUrl);
    expect(env.NODE_ENV).toBe("development");
  });

  it("does not require AI variables", () => {
    expect(() => parseServerEnv({ DATABASE_URL: validUrl, NODE_ENV: "test" })).not.toThrow();
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => parseServerEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejects non-PostgreSQL URLs", () => {
    expect(() => parseServerEnv({ DATABASE_URL: "mysql://x" })).toThrow(/PostgreSQL/);
  });

  it("never includes the secret value in the error message", () => {
    const secret = "mysql://user:SUPERSECRET@host/db";
    try {
      parseServerEnv({ DATABASE_URL: secret });
      expect.unreachable();
    } catch (e) {
      expect(String(e)).not.toContain("SUPERSECRET");
    }
  });
});

describe("parseAuthEnv", () => {
  const secret = "x".repeat(32);

  it("requires BETTER_AUTH_SECRET (no silent fallback to a public default)", () => {
    expect(() => parseAuthEnv({})).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("rejects short secrets", () => {
    expect(() => parseAuthEnv({ BETTER_AUTH_SECRET: "kisa" })).toThrow(/32/);
  });

  it("defaults BETTER_AUTH_URL to localhost", () => {
    expect(parseAuthEnv({ BETTER_AUTH_SECRET: secret }).BETTER_AUTH_URL).toBe("http://localhost:3000");
  });
});
