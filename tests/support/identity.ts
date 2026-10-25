import { hashPassword } from "better-auth/crypto";
import type { PrismaClient, Role } from "@/generated/prisma/client";
import type { Actor } from "@/server/auth/permissions";
import { requireTestDatabaseUrl } from "./test-db";

export const TEST_PASSWORD = "Test-Parola-123";
export const TEST_ORIGIN = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/** Empties identity tables in the *_test database. TRUNCATE bypasses the append-only row triggers. */
export async function resetIdentityTables(db: PrismaClient) {
  requireTestDatabaseUrl();
  await db.$executeRaw`TRUNCATE TABLE "audit_log", "address", "session", "account", "verification", "user" CASCADE`;
}

/** Empties every application table (catalog, sellers, ledgers, identity) in the *_test database. */
export async function resetAllTables(db: PrismaClient) {
  requireTestDatabaseUrl();
  await db.$executeRaw`TRUNCATE TABLE
    "normalization_result", "raw_attribute_input", "attribute_alias",
    "payment", "order_item", "customer_order", "cart_item", "cart",
    "favorite", "price_history", "inventory_movement", "inventory", "seller_listing",
    "product_attribute_value", "product_image", "product_variant", "product",
    "category_attribute", "attribute", "seller", "brand", "category",
    "audit_log", "address", "session", "account", "verification", "user" CASCADE`;
}

let counter = 0;

/**
 * Creates a user. SELLER users must be linked to a seller (DB CHECK); if no sellerId is given,
 * a throwaway seller is created for them.
 */
export async function createTestUser(
  db: PrismaClient,
  opts: { role?: Role; banned?: boolean; withPassword?: boolean; sellerId?: string } = {},
): Promise<Actor & { email: string; sellerId: string | null }> {
  counter += 1;
  const email = `kullanici${counter}-${Date.now()}@smartmarket.test`;
  const role = opts.role ?? "CUSTOMER";
  let sellerId: string | null = null;
  if (role === "SELLER") {
    sellerId =
      opts.sellerId ??
      (
        await db.seller.create({
          data: {
            name: `Test Satıcı ${counter}`,
            slug: `test-satici-${counter}-${Date.now()}`,
            contactEmail: `satici${counter}@smartmarket.test`,
          },
        })
      ).id;
  }
  const user = await db.user.create({
    data: {
      email,
      name: `Test Kullanıcı ${counter}`,
      role,
      sellerId,
      banned: opts.banned ?? false,
      emailVerified: true,
    },
  });
  if (opts.withPassword) {
    await db.account.create({
      data: {
        providerId: "credential",
        accountId: user.id,
        userId: user.id,
        password: await hashPassword(TEST_PASSWORD),
      },
    });
  }
  return { userId: user.id, role: user.role, email, sellerId };
}

/** Calls a Better Auth endpoint over its real HTTP handler (exercises origin checks, disabled paths). */
export async function authRequest(
  handler: (req: Request) => Promise<Response>,
  path: string,
  body: unknown,
  cookie?: string,
): Promise<Response> {
  return handler(
    new Request(`${TEST_ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: TEST_ORIGIN,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

/** Extracts "name=value" pairs from Set-Cookie headers for reuse as a Cookie header. */
export function cookieHeaderFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}
