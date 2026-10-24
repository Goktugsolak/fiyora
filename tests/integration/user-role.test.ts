import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from "@/server/errors";
import { changeUserRole, updateMyProfile } from "@/server/services/user";
import { createTestUser, resetIdentityTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("role assignment & audit (test DB)", () => {
  const db = getDb();

  beforeAll(() => {
    requireTestDatabaseUrl();
  });
  beforeEach(async () => {
    await resetIdentityTables(db);
  });
  afterAll(async () => {
    await resetIdentityTables(db);
    await db.$disconnect();
  });

  it("anonymous callers cannot change roles", async () => {
    const target = await createTestUser(db);
    await expect(changeUserRole(null, target.userId, "ADMIN")).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it.each(["CUSTOMER", "SELLER"] as const)(
    "%s cannot change roles, and the attempt is audited",
    async (role) => {
      const actor = await createTestUser(db, { role });
      const target = await createTestUser(db);

      await expect(changeUserRole(actor, target.userId, "ADMIN")).rejects.toBeInstanceOf(ForbiddenError);
      await expect(changeUserRole(actor, actor.userId, "ADMIN")).rejects.toBeInstanceOf(ForbiddenError);

      expect((await db.user.findUniqueOrThrow({ where: { id: target.userId } })).role).toBe("CUSTOMER");
      const denied = await db.auditLog.findMany({
        where: { actorId: actor.userId, action: "access.denied" },
      });
      expect(denied).toHaveLength(2);
    },
  );

  it("admin can promote a customer; sessions are revoked and the change is audited", async () => {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const target = await createTestUser(db);
    await db.session.create({
      data: { token: `t-${Date.now()}`, userId: target.userId, expiresAt: new Date(Date.now() + 3_600_000) },
    });

    const result = await changeUserRole(admin, target.userId, "ADMIN");
    expect(result.changed).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: target.userId } })).role).toBe("ADMIN");
    expect(await db.session.count({ where: { userId: target.userId } })).toBe(0);

    const log = await db.auditLog.findFirstOrThrow({ where: { action: "user.role.change" } });
    expect(log).toMatchObject({ actorId: admin.userId, entityId: target.userId });
    expect(log.metadata).toEqual({ from: "CUSTOMER", to: "ADMIN" });
  });

  it("rejects unknown roles and SELLER without a seller account", async () => {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const target = await createTestUser(db);
    await expect(changeUserRole(admin, target.userId, "SUPERADMIN")).rejects.toBeInstanceOf(ValidationError);
    await expect(changeUserRole(admin, target.userId, "SELLER")).rejects.toBeInstanceOf(ValidationError);
  });

  it("the last admin cannot be demoted", async () => {
    const admin = await createTestUser(db, { role: "ADMIN" });
    await expect(changeUserRole(admin, admin.userId, "CUSTOMER")).rejects.toBeInstanceOf(ConflictError);
    expect((await db.user.findUniqueOrThrow({ where: { id: admin.userId } })).role).toBe("ADMIN");
  });

  it("concurrent demotions of the last two admins leave at least one admin", async () => {
    const a = await createTestUser(db, { role: "ADMIN" });
    const b = await createTestUser(db, { role: "ADMIN" });
    const results = await Promise.allSettled([
      changeUserRole(a, b.userId, "CUSTOMER"),
      changeUserRole(b, a.userId, "CUSTOMER"),
    ]);
    expect(await db.user.count({ where: { role: "ADMIN" } })).toBeGreaterThanOrEqual(1);
    expect(results.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(1);
  });

  it("profile self-service cannot change role", async () => {
    const u = await createTestUser(db);
    await updateMyProfile(u, { name: "Yeni Ad", phone: "", role: "ADMIN" });
    const row = await db.user.findUniqueOrThrow({ where: { id: u.userId } });
    expect(row).toMatchObject({ name: "Yeni Ad", role: "CUSTOMER", phone: null });
  });

  it("audit_log is append-only at the database level", async () => {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const target = await createTestUser(db);
    await changeUserRole(admin, target.userId, "ADMIN");
    const log = await db.auditLog.findFirstOrThrow();

    await expect(db.auditLog.update({ where: { id: log.id }, data: { action: "tampered" } })).rejects.toThrow(
      /append-only/,
    );
    await expect(db.auditLog.delete({ where: { id: log.id } })).rejects.toThrow(/append-only/);
  });
});
