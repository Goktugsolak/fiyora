import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getAuth } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import {
  TEST_ORIGIN,
  TEST_PASSWORD,
  authRequest,
  cookieHeaderFrom,
  createTestUser,
  resetIdentityTables,
} from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("authentication (Better Auth, test DB)", () => {
  const db = getDb();
  const handler = (req: Request) => getAuth().handler(req);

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

  it("sign-up creates a CUSTOMER with a hashed password", async () => {
    const res = await authRequest(handler, "/sign-up/email", {
      name: "Yeni Kullanıcı",
      email: "Yeni@SmartMarket.test",
      password: TEST_PASSWORD,
    });
    expect(res.status).toBe(200);

    const user = await db.user.findUniqueOrThrow({
      where: { email: "yeni@smartmarket.test" },
      include: { accounts: true },
    });
    expect(user.role).toBe("CUSTOMER");
    const password = user.accounts[0]?.password;
    expect(password).toBeTruthy();
    expect(password).not.toContain(TEST_PASSWORD);
  });

  it("rejects role injection in the sign-up body (SECURITY.md S2)", async () => {
    const res = await authRequest(handler, "/sign-up/email", {
      name: "Saldırgan",
      email: "saldirgan@smartmarket.test",
      password: TEST_PASSWORD,
      role: "ADMIN",
      banned: false,
    });
    // Verified behavior: Better Auth silently drops `input: false` fields, so sign-up succeeds
    // but the account is a plain CUSTOMER and nobody becomes admin.
    expect(res.status).toBe(200);
    const user = await db.user.findUniqueOrThrow({ where: { email: "saldirgan@smartmarket.test" } });
    expect(user.role).toBe("CUSTOMER");
    expect(await db.user.count({ where: { role: "ADMIN" } })).toBe(0);
  });

  it("guest session (ADR-036): anonymous sign-in, then sign-up moves the guest's data", async () => {
    const anon = await authRequest(handler, "/sign-in/anonymous", {});
    expect(anon.status).toBe(200);
    const guestCookie = cookieHeaderFrom(anon);
    const guest = await db.user.findFirstOrThrow({ where: { isAnonymous: true } });
    expect(guest.role).toBe("CUSTOMER");
    expect(guest.email).toMatch(/@misafir.invalid$/);
    await db.address.create({
      data: {
        userId: guest.id,
        title: "Ev",
        fullName: "Misafir",
        phone: "+905551112233",
        city: "İzmir",
        district: "Konak",
        line: "Örnek Sok. 1",
      },
    });

    // A second anonymous sign-in on the same session is refused.
    expect((await authRequest(handler, "/sign-in/anonymous", {}, guestCookie)).status).toBe(400);

    const signUp = await authRequest(
      handler,
      "/sign-up/email",
      { name: "Eski Misafir", email: "eski-misafir@smartmarket.test", password: TEST_PASSWORD },
      guestCookie,
    );
    expect(signUp.status).toBe(200);
    const member = await db.user.findUniqueOrThrow({ where: { email: "eski-misafir@smartmarket.test" } });
    expect(member.isAnonymous).toBe(false);
    expect(await db.address.count({ where: { userId: member.id } })).toBe(1);
    // Guest row kept (append-only ledgers), its session revoked.
    expect(await db.user.count({ where: { id: guest.id } })).toBe(1);
    expect(await db.session.count({ where: { userId: guest.id } })).toBe(0);
  });

  it("signs in with correct credentials and rejects a wrong password", async () => {
    const u = await createTestUser(db, { withPassword: true });

    const bad = await authRequest(handler, "/sign-in/email", { email: u.email, password: "yanlis-parola" });
    expect(bad.status).toBe(401);

    const good = await authRequest(handler, "/sign-in/email", { email: u.email, password: TEST_PASSWORD });
    expect(good.status).toBe(200);
    const session = await getAuth().api.getSession({
      headers: new Headers({ cookie: cookieHeaderFrom(good) }),
    });
    expect(session?.user.id).toBe(u.userId);
    expect(session?.user.role).toBe("CUSTOMER");
  });

  it("blocks sign-in for banned users", async () => {
    const u = await createTestUser(db, { withPassword: true, banned: true });
    const res = await authRequest(handler, "/sign-in/email", { email: u.email, password: TEST_PASSWORD });
    expect(res.status).toBe(403);
    // The login form shows "account blocked" only for this code (not for other 403s).
    expect(await res.json()).toMatchObject({ code: "ACCOUNT_BANNED" });
    expect(await db.session.count({ where: { userId: u.userId } })).toBe(0);
  });

  it("disables /update-user so role cannot be changed through Better Auth", async () => {
    const u = await createTestUser(db, { withPassword: true });
    const signIn = await authRequest(handler, "/sign-in/email", { email: u.email, password: TEST_PASSWORD });
    const cookie = cookieHeaderFrom(signIn);

    const res = await authRequest(handler, "/update-user", { name: "x", role: "ADMIN" }, cookie);
    expect(res.status).toBe(404);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.userId } })).role).toBe("CUSTOMER");
  });

  it("rate-limits sign-in attempts per client address (5 per minute)", async () => {
    // A unique address keeps this test's bucket separate from the other tests' requests.
    const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
    const attempt = () =>
      handler(
        new Request(`${TEST_ORIGIN}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: TEST_ORIGIN, "x-forwarded-for": ip },
          body: JSON.stringify({ email: "yok@smartmarket.test", password: "yanlis-parola-1" }),
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });

  it("rate-limits sign-in per account even when X-Forwarded-For is rotated", async () => {
    const email = `hedef-${Date.now()}@smartmarket.test`;
    const statuses: number[] = [];
    for (let i = 1; i <= 11; i++) {
      const res = await handler(
        new Request(`${TEST_ORIGIN}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: TEST_ORIGIN,
            // A new spoofed address each time: the per-IP limit never triggers.
            "x-forwarded-for": `198.51.100.${i}`,
          },
          body: JSON.stringify({ email: email.toUpperCase(), password: "yanlis-parola-1" }),
        }),
      );
      statuses.push(res.status);
      if (res.status === 429) expect(await res.json()).toMatchObject({ code: "ACCOUNT_RATE_LIMITED" });
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it("rejects state-changing requests from a foreign origin (CSRF)", async () => {
    const u = await createTestUser(db, { withPassword: true });
    const res = await handler(
      new Request(`${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://evil.example", cookie: "x=1" },
        body: JSON.stringify({ email: u.email, password: TEST_PASSWORD }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
