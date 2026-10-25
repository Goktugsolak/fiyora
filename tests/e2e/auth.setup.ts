import { test as setup } from "@playwright/test";
import { signIn, storage } from "./support/ui";

// Each seeded demo role signs in once; scenarios reuse the session (Better Auth allows 5 sign-ins
// per minute). Passwords come from .env and are never printed.
const roles = [
  ["admin", "SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD"],
  ["seller", "SEED_SELLER_EMAIL", "SEED_SELLER_PASSWORD"],
  ["customer", "SEED_CUSTOMER_EMAIL", "SEED_CUSTOMER_PASSWORD"],
] as const;

for (const [role, emailVar, passwordVar] of roles) {
  setup(`sign in: ${role}`, async ({ page }) => {
    const email = process.env[emailVar];
    const password = process.env[passwordVar];
    if (!email || !password) throw new Error(`${emailVar} / ${passwordVar} .env içinde tanımlı değil.`);
    await signIn(page, email, password);
    await page.context().storageState({ path: storage(role) });
  });
}
