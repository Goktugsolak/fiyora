import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { checkHealth } from "@/server/services/health";
import { requireTestDatabaseUrl } from "../support/test-db";

// Exercises the app's own lazy client + health service against the test DB.
describe("health service (test DB)", () => {
  beforeAll(() => {
    requireTestDatabaseUrl();
  });

  afterAll(async () => {
    await getDb().$disconnect();
  });

  it("reports ok when the database is reachable", async () => {
    const report = await checkHealth();
    expect(report.status).toBe("ok");
    expect(report.checks.database).toBe("ok");
    expect(() => new Date(report.timestamp).toISOString()).not.toThrow();
  });

  it("app client is connected to the *_test database", async () => {
    const rows = await getDb().$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    expect(rows[0]?.db).toMatch(/_test$/);
  });
});
