import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { closeDb, findOffer, sql } from "./support/db";
import { ensureAddress, orderIdFromUrl } from "./support/ui";

test.afterAll(closeDb);

// Main scenario (requirements §19): register → search → product detail → add to cart → checkout
// → simulated successful payment → order detail.
test("ana senaryo: kayıt, arama, sepet, test ödemesi, sipariş detayı", async ({ page }) => {
  const offer = await findOffer(5, 0);
  const email = `e2e-${Date.now()}@smartmarket.test`;

  // 1. Register (every new account is a customer).
  await page.goto("/register", { waitUntil: "networkidle" });
  await page.getByLabel("Ad soyad").fill("E2E Müşteri");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Parola", { exact: true }).fill(`Test-${randomUUID()}`);
  await page
    .getByLabel("Parola (tekrar)")
    .fill(await page.getByLabel("Parola", { exact: true }).inputValue());
  await page.getByRole("button", { name: "Kayıt ol" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/register"));
  const [user] = await sql<{ id: string; role: string }>(`SELECT id, role FROM "user" WHERE email = $1`, [
    email,
  ]);
  expect(user?.role).toBe("CUSTOMER");

  // 2. Search from the header.
  const searchbox = page.getByRole("searchbox").first();
  await searchbox.fill(offer.productName);
  await searchbox.press("Enter");
  await page.waitForURL(/\/search\?/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(offer.productName);

  // 3. Product detail.
  await page.getByRole("link", { name: offer.productName, exact: true }).first().click();
  await page.waitForURL(new RegExp(`/products/${offer.slug}`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(offer.productName);

  // 4. Add the lowest in-stock offer to the cart.
  await page.locator("#offers ~ div").getByRole("button", { name: "Sepete ekle" }).first().click();
  await expect(page.getByText("Sepete eklendi.")).toBeVisible();

  // 5. Cart → checkout (a new user has no address yet: the page asks for one).
  await page.goto("/cart", { waitUntil: "networkidle" });
  await expect(page.locator("main li").filter({ hasText: offer.productName })).toBeVisible();
  await page.getByRole("link", { name: "Siparişi tamamla" }).click();
  await page.waitForURL(/\/checkout/);
  await expect(page.getByText("Kayıtlı adresiniz yok.", { exact: false })).toBeVisible();
  await ensureAddress(page);

  // 6. Simulated successful payment. The request carries no price or total (ADR-007).
  await page.goto("/checkout", { waitUntil: "networkidle" });
  await expect(page.getByText("Test ödemesi", { exact: true })).toBeVisible();
  await expect(page.locator('input[autocomplete^="cc-"], input[name*="card" i]')).toHaveCount(0);
  const actionRequest = page.waitForRequest((r) => r.method() === "POST" && !!r.headers()["next-action"]);
  await page.getByLabel(/Ödeme başarılı \(test\)/).check();
  await page.getByRole("button", { name: /Siparişi onayla/ }).click();
  const body = (await actionRequest).postData() ?? "";
  expect(body).toContain("idempotencyKey");
  expect(body).not.toMatch(/price|total|amount/i);

  // 7. Order detail.
  await page.waitForURL(/\/orders\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Sipariş SM-\d{8}-\d+/);
  await expect(page.getByText("Ödendi").first()).toBeVisible();
  await expect(page.getByText("Test ödemesi").first()).toBeVisible();

  const orderId = orderIdFromUrl(page);
  const [order] = await sql<{
    user_id: string;
    status: string;
    total: string;
    shipping: string;
    items: string;
  }>(
    `SELECT o.user_id, o.status::text AS status, o.total::text AS total, o.shipping_total::text AS shipping,
            ((SELECT sum(line_total) FROM order_item WHERE order_id = o.id) + o.shipping_total)::text AS items
       FROM customer_order o WHERE o.id = $1`,
    [orderId],
  );
  expect(order).toMatchObject({ user_id: user!.id, status: "PAID", shipping: "49.90" });
  expect(order!.total).toBe(order!.items);
  const sale = await sql(`SELECT 1 FROM inventory_movement WHERE order_id = $1 AND reason = 'SALE'`, [
    orderId,
  ]);
  expect(sale).toHaveLength(1);

  // The cart is empty after a successful payment.
  await page.goto("/cart", { waitUntil: "networkidle" });
  await expect(page.getByText("Sepetiniz boş.")).toBeVisible();
});
