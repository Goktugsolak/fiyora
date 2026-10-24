import { hashPassword } from "better-auth/crypto";
import type { PrismaClient } from "../../src/generated/prisma/client";

// Demo accounts. Emails/passwords come from .env (SEED_*); nothing secret is hard-coded.
// The SELLER demo user is linked to a seller in the same write (DB CHECK: role SELLER ⇔ seller link).

type DemoRole = "ADMIN" | "SELLER" | "CUSTOMER";
type DemoUser = { role: DemoRole; name: string; emailVar: string; passwordVar: string };

const demoUsers: Record<DemoRole, DemoUser> = {
  ADMIN: {
    role: "ADMIN",
    name: "Demo Yönetici",
    emailVar: "SEED_ADMIN_EMAIL",
    passwordVar: "SEED_ADMIN_PASSWORD",
  },
  SELLER: {
    role: "SELLER",
    name: "Demo Satıcı",
    emailVar: "SEED_SELLER_EMAIL",
    passwordVar: "SEED_SELLER_PASSWORD",
  },
  CUSTOMER: {
    role: "CUSTOMER",
    name: "Demo Müşteri",
    emailVar: "SEED_CUSTOMER_EMAIL",
    passwordVar: "SEED_CUSTOMER_PASSWORD",
  },
};

export type SeededUser = { id: string; email: string } | { skipped: string };

export async function seedDemoUser(
  prisma: PrismaClient,
  role: DemoRole,
  opts: { sellerId?: string } = {},
): Promise<SeededUser> {
  const u = demoUsers[role];
  const email = process.env[u.emailVar]?.trim().toLowerCase();
  const password = process.env[u.passwordVar];
  if (!email || !password) return { skipped: `${role} (${u.emailVar}/${u.passwordVar} tanımlı değil)` };
  if (password.length < 8) throw new Error(`${u.passwordVar} en az 8 karakter olmalı.`);
  if (role === "SELLER" && !opts.sellerId) throw new Error("SELLER demo kullanıcısı için sellerId gerekli.");

  const sellerId = role === "SELLER" ? opts.sellerId! : null;
  const user = await prisma.user.upsert({
    where: { email },
    update: { role, name: u.name, sellerId },
    create: { email, name: u.name, role, sellerId, emailVerified: true },
  });

  // Credential account as Better Auth stores it: providerId "credential", accountId = user id.
  const passwordHash = await hashPassword(password);
  await prisma.account.upsert({
    where: { providerId_accountId: { providerId: "credential", accountId: user.id } },
    update: { password: passwordHash },
    create: { providerId: "credential", accountId: user.id, userId: user.id, password: passwordHash },
  });
  return { id: user.id, email };
}
