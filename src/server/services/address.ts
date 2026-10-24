import "server-only";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { NotFoundError, ValidationError } from "@/server/errors";
import { addressSchema, type AddressInput } from "@/validators/account";
import { toFieldErrors } from "@/validators/common";

export const MAX_ADDRESSES_PER_USER = 10;

const addressSelect = {
  id: true,
  title: true,
  fullName: true,
  phone: true,
  city: true,
  district: true,
  neighborhood: true,
  line: true,
  postalCode: true,
  isDefault: true,
} as const;

export type AddressView = {
  id: string;
  title: string;
  fullName: string;
  phone: string;
  city: string;
  district: string;
  neighborhood: string | null;
  line: string;
  postalCode: string | null;
  isDefault: boolean;
};

function parseInput(raw: unknown): AddressInput {
  const result = addressSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(toFieldErrors(result.error));
  }
  return result.data;
}

/** Only the caller's own addresses; there is no way to list someone else's. */
export async function listMyAddresses(actor: Actor | null): Promise<AddressView[]> {
  assertAuthenticated(actor);
  return getDb().address.findMany({
    where: { userId: actor.userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: addressSelect,
  });
}

export async function createAddress(actor: Actor | null, raw: unknown): Promise<AddressView> {
  assertAuthenticated(actor);
  const input = parseInput(raw);
  const userId = actor.userId;

  return getDb().$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId } });
    if (count >= MAX_ADDRESSES_PER_USER) {
      throw new ValidationError({}, "addressLimit");
    }
    // The first address becomes the default automatically.
    const makeDefault = input.isDefault || count === 0;
    if (makeDefault) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return tx.address.create({
      data: { ...input, isDefault: makeDefault, userId },
      select: addressSelect,
    });
  });
}

export async function updateAddress(actor: Actor | null, id: string, raw: unknown): Promise<AddressView> {
  assertAuthenticated(actor);
  const input = parseInput(raw);
  const userId = actor.userId;

  return getDb().$transaction(async (tx) => {
    const existing = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!existing) throw new NotFoundError();

    // Unsetting the default directly is not allowed; choose another default instead.
    const isDefault = existing.isDefault || input.isDefault;
    if (input.isDefault && !existing.isDefault) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return tx.address.update({
      where: { id },
      data: { ...input, isDefault },
      select: addressSelect,
    });
  });
}

export async function setDefaultAddress(actor: Actor | null, id: string): Promise<void> {
  assertAuthenticated(actor);
  const userId = actor.userId;
  await getDb().$transaction(async (tx) => {
    const existing = await tx.address.findFirst({ where: { id, userId }, select: { id: true } });
    if (!existing) throw new NotFoundError();
    await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    await tx.address.update({ where: { id }, data: { isDefault: true } });
  });
}

export async function deleteAddress(actor: Actor | null, id: string): Promise<void> {
  assertAuthenticated(actor);
  const userId = actor.userId;
  await getDb().$transaction(async (tx) => {
    const existing = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!existing) throw new NotFoundError();
    await tx.address.delete({ where: { id } });

    // Keep exactly one default while the user has addresses.
    if (existing.isDefault) {
      const next = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
}
