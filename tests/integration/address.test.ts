import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { NotFoundError, UnauthorizedError, ValidationError } from "@/server/errors";
import {
  MAX_ADDRESSES_PER_USER,
  createAddress,
  deleteAddress,
  listMyAddresses,
  setDefaultAddress,
  updateAddress,
} from "@/server/services/address";
import { createTestUser, resetIdentityTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

const input = (title: string, extra: Record<string, unknown> = {}) => ({
  title,
  fullName: "Ayşe Yılmaz",
  phone: "05321234567",
  city: "İstanbul",
  district: "Kadıköy",
  line: "Örnek Sokak No: 12 Daire: 3",
  ...extra,
});

describe("address service (test DB)", () => {
  const db = getDb();
  let alice: Actor;
  let bob: Actor;

  beforeAll(() => {
    requireTestDatabaseUrl();
  });
  beforeEach(async () => {
    await resetIdentityTables(db);
    alice = await createTestUser(db);
    bob = await createTestUser(db);
  });
  afterAll(async () => {
    await resetIdentityTables(db);
    await db.$disconnect();
  });

  it("requires a signed-in user", async () => {
    await expect(listMyAddresses(null)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(createAddress(null, input("Ev"))).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("validates input on the server", async () => {
    await expect(createAddress(alice, input("Ev", { phone: "123" }))).rejects.toBeInstanceOf(ValidationError);
  });

  it("makes the first address default and keeps a single default", async () => {
    const first = await createAddress(alice, input("Ev"));
    const second = await createAddress(alice, input("İş", { isDefault: true }));
    expect(first.isDefault).toBe(true);
    expect(second.isDefault).toBe(true);

    const list = await listMyAddresses(alice);
    expect(list.filter((a) => a.isDefault)).toHaveLength(1);
    expect(list[0]?.id).toBe(second.id);
  });

  it("the database refuses two defaults for one user even if the service is bypassed", async () => {
    await createAddress(alice, input("Ev"));
    await expect(
      db.address.create({
        data: { ...input("Yazlık"), phone: "+905321234567", userId: alice.userId, isDefault: true },
      }),
    ).rejects.toThrow();
  });

  it("never lists another user's addresses", async () => {
    await createAddress(alice, input("Alice Ev"));
    await createAddress(bob, input("Bob Ev"));
    const list = await listMyAddresses(alice);
    expect(list.map((a) => a.title)).toEqual(["Alice Ev"]);
  });

  it("returns NotFound (not Forbidden) when touching someone else's address (SECURITY.md S1)", async () => {
    const bobs = await createAddress(bob, input("Bob Ev"));
    await expect(updateAddress(alice, bobs.id, input("Ele geçirildi"))).rejects.toBeInstanceOf(NotFoundError);
    await expect(deleteAddress(alice, bobs.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(setDefaultAddress(alice, bobs.id)).rejects.toBeInstanceOf(NotFoundError);

    const still = await db.address.findUniqueOrThrow({ where: { id: bobs.id } });
    expect(still.title).toBe("Bob Ev");
    expect(still.userId).toBe(bob.userId);
  });

  it("ignores a userId smuggled into the payload", async () => {
    const created = await createAddress(alice, { ...input("Ev"), userId: bob.userId });
    const row = await db.address.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.userId).toBe(alice.userId);
  });

  it("promotes another address to default when the default is deleted", async () => {
    const first = await createAddress(alice, input("Ev"));
    const second = await createAddress(alice, input("İş"));
    await deleteAddress(alice, first.id);
    const list = await listMyAddresses(alice);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: second.id, isDefault: true });
  });

  it("enforces the per-user address limit", async () => {
    for (let i = 0; i < MAX_ADDRESSES_PER_USER; i++) {
      await createAddress(alice, input(`Adres ${i}`));
    }
    await expect(createAddress(alice, input("Fazla"))).rejects.toBeInstanceOf(ValidationError);
  });
});
