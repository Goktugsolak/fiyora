import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { requireTestDatabaseUrl } from "../support/test-db";

// Runs against the *_test database only, never the dev database.
// A missing URL is a failure, not a skip: silently skipped integration tests would look green.
describe("database (test DB)", () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("connects", async () => {
    const rows = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1::int AS ok`;
    expect(rows[0]?.ok).toBe(1);
  });

  it("has the required extensions installed by migrations", async () => {
    const rows = await prisma.$queryRaw<{ extname: string }[]>`
      SELECT extname FROM pg_extension WHERE extname IN ('unaccent', 'pg_trgm') ORDER BY extname`;
    expect(rows.map((r) => r.extname)).toEqual(["pg_trgm", "unaccent"]);
  });

  it("enforces unique category slugs", async () => {
    const slug = `test-unique-${Date.now()}`;
    await prisma.category.create({ data: { name: "Test", slug } });
    try {
      await expect(prisma.category.create({ data: { name: "Test 2", slug } })).rejects.toThrow();
    } finally {
      await prisma.category.deleteMany({ where: { slug } });
    }
  });

  it("produces consistent Turkish-insensitive keys with lower(unaccent(x))", async () => {
    // Documented in docs/DECISIONS.md ADR-013: lower() alone does not handle İ/ı on this platform.
    const rows = await prisma.$queryRaw<{ a: string; b: string }[]>`
      SELECT lower(unaccent('ŞARJ İSTASYONU')) AS a, lower(unaccent('sarj istasyonu')) AS b`;
    expect(rows[0]?.a).toBe(rows[0]?.b);
  });
});

// Regression (ADR-031): adapter-pg drops timestamp offsets, so the app client pins the session to UTC.
// Without it, values written by Prisma were shifted by the server's zone offset (Europe/Istanbul: 3 h).
describe("app database client time zone (test DB)", () => {
  it("timestamps written by Prisma match the database clock", async () => {
    const { getDb } = await import("@/server/db/client");
    const db = getDb();
    const [setting] = await db.$queryRaw<{ tz: string }[]>`SELECT current_setting('TimeZone') AS tz`;
    expect(setting?.tz).toBe("UTC");
    const [row] = await db.$queryRaw<{ js: Date; db: Date; diff: number }[]>`
      SELECT ${new Date()}::timestamptz AS js, now() AS db,
             abs(extract(epoch FROM ${new Date()}::timestamptz - now()))::float AS diff`;
    expect(row!.diff).toBeLessThan(5);
    expect(Math.abs(row!.js.getTime() - Date.now())).toBeLessThan(5000);
    expect(Math.abs(row!.db.getTime() - Date.now())).toBeLessThan(5000);
  });
});
