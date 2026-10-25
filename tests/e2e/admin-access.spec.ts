import { expect, test } from "@playwright/test";
import { storage } from "./support/ui";

const ADMIN_PAGES = [
  "/admin",
  "/admin/products",
  "/admin/orders",
  "/admin/users",
  "/admin/reports",
  "/admin/audit-logs",
];

for (const role of ["customer", "seller"] as const) {
  test(`admin olmayan kullanıcı (${role}) admin sayfalarına erişemez`, async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: storage(role) });
    const page = await ctx.newPage();
    for (const path of ADMIN_PAGES) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.getByText("Bu sayfaya erişim yetkiniz yok"), path).toBeVisible();
      await expect(page.locator("main table"), path).toHaveCount(0);
    }
    // Data endpoints enforce the same rule in the service layer.
    expect((await page.request.get("/admin/reports/export?kind=orders")).status()).toBe(403);
    await ctx.close();
  });
}

test("oturumsuz ziyaretçi admin sayfasından girişe yönlendirilir", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/admin/users", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusers/);
  await ctx.close();
});

test("yönetici admin sayfalarını görür", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: storage("admin") });
  const page = await ctx.newPage();
  for (const path of ADMIN_PAGES) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByText("Bu sayfaya erişim yetkiniz yok"), path).toHaveCount(0);
  }
  await ctx.close();
});
