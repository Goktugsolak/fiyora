import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { closeDb, findOffer, sql, stockOf } from "./support/db";
import { addOfferToCart, cartLine, orderIdFromUrl } from "./support/ui";

test.afterAll(closeDb);

// Guest checkout (ADR-036): no account → add to cart → checkout with e-mail and address → order;
// signing up afterwards moves the order to the new account.
test("üye olmadan sipariş ve sonradan kayıtla hesaba aktarma", async ({ page }) => {
  const offer = await findOffer(5, 8);
  const stockBefore = await stockOf(offer.listingId);

  // Signed out: the cart is empty instead of a login redirect.
  await page.goto("/cart", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText("Sepetiniz boş.")).toBeVisible();

  await addOfferToCart(page, offer);
  await page.goto("/cart", { waitUntil: "networkidle" });
  await expect(cartLine(page, offer.productName)).toBeVisible();
  await page.getByRole("link", { name: "Siparişi tamamla" }).click();
  await page.waitForURL(/\/checkout/);

  // Guest form: no saved addresses, contact e-mail + delivery address typed in.
  await expect(page.getByText("Üye olmadan sipariş verebilirsiniz.", { exact: false })).toBeVisible();
  // Client-side validation blocks an empty form.
  await page.getByRole("button", { name: /Siparişi onayla/ }).click();
  await expect(page.getByText("Geçerli bir e-posta adresi girin.")).toBeVisible();

  const contact = `misafir-${Date.now()}@example.com`;
  await page.getByLabel("E-posta").fill(contact);
  await page.getByLabel("Alıcı ad soyad").fill("Misafir Müşteri");
  await page.getByLabel("Cep telefonu").fill("05551112233");
  await page.getByLabel("İl", { exact: true }).fill("Ankara");
  await page.getByLabel("İlçe").fill("Çankaya");
  await page.getByLabel("Açık adres").fill("Atatürk Bulvarı No 1 Daire 2");
  await page.getByLabel(/Ödeme başarılı \(test\)/).check();
  const actionRequest = page.waitForRequest((r) => r.method() === "POST" && !!r.headers()["next-action"]);
  await page.getByRole("button", { name: /Siparişi onayla/ }).click();
  expect((await actionRequest).postData() ?? "").not.toMatch(/price|total|amount/i);

  await page.waitForURL(/\/orders\/[^/]+$/);
  await expect(page.getByText("Üye olmadan sipariş verdiniz")).toBeVisible();
  await expect(page.getByText(`İletişim e-postası: ${contact}`)).toBeVisible();
  const orderId = orderIdFromUrl(page);

  const [order] = await sql<{ status: string; contact_email: string; is_anonymous: boolean; user_id: string }>(
    `SELECT o.status::text AS status, o.contact_email, u.is_anonymous, o.user_id
       FROM customer_order o JOIN "user" u ON u.id = o.user_id WHERE o.id = $1`,
    [orderId],
  );
  expect(order).toMatchObject({ status: "PAID", contact_email: contact, is_anonymous: true });
  expect(await stockOf(offer.listingId)).toBe(stockBefore - 1);
  // Account pages stay closed to a guest.
  await page.goto("/profile");
  await page.waitForURL(/\/login\?next=%2Fprofile/);

  // Sign up from the order page: the order moves to the new account.
  await page.goto(`/orders/${orderId}`, { waitUntil: "networkidle" });
  await page.locator("main").getByRole("link", { name: "Kayıt ol" }).click();
  await page.waitForURL(/\/register/);
  const email = `e2e-misafir-${Date.now()}@smartmarket.test`;
  const password = `Test-${randomUUID()}`;
  await page.getByLabel("Ad soyad").fill("Eski Misafir");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Parola", { exact: true }).fill(password);
  await page.getByLabel("Parola (tekrar)").fill(password);
  await page.getByRole("button", { name: "Kayıt ol" }).last().click();
  await page.waitForURL(new RegExp(`/orders/${orderId}$`));
  await expect(page.getByText("Üye olmadan sipariş verdiniz")).toHaveCount(0);

  const [moved] = await sql<{ email: string }>(
    `SELECT u.email FROM customer_order o JOIN "user" u ON u.id = o.user_id WHERE o.id = $1`,
    [orderId],
  );
  expect(moved?.email).toBe(email);
});
