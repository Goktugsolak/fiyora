import { expect, test } from "@playwright/test";
import { closeDb, findOffer, setStock, sql, stockOf } from "./support/db";
import { addOfferToCart, cartLine, emptyCart, ensureAddress, storage } from "./support/ui";

test.use({ storageState: storage("customer") });
test.afterAll(closeDb);

test("stok yetersizliği: sepette uyarı, checkout'ta sunucu reddi, stok eksiye düşmez", async ({ page }) => {
  const offer = await findOffer(5, 2);
  await ensureAddress(page);
  await emptyCart(page);
  await setStock(offer.listingId, 1);
  await addOfferToCart(page, offer);

  // More than the available quantity: the cart flags the line and blocks checkout.
  await page.goto("/cart", { waitUntil: "networkidle" });
  const line = cartLine(page, offer.productName);
  await line.getByRole("button", { name: "Adedi artır" }).click();
  await expect(line.getByText("Stokta yalnızca 1 adet var.")).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "Bazı ürünler şu an satın alınamıyor" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Siparişi tamamla" })).toBeDisabled();
  await page.goto("/checkout", { waitUntil: "networkidle" });
  await expect(page.getByText("Sepetinizde satın alınamayan ürünler var.")).toBeVisible();

  // Back to 1, open checkout, then the last unit is sold elsewhere before the customer submits.
  await page.goto("/cart", { waitUntil: "networkidle" });
  await line.getByRole("button", { name: "Adedi azalt" }).click();
  await expect(line.getByText("Stokta yalnızca 1 adet var.")).toBeHidden();
  await page.goto("/checkout", { waitUntil: "networkidle" });
  await setStock(offer.listingId, 0);
  const ordersBefore = await sql(`SELECT id FROM customer_order`);
  await page.getByLabel(/Başarılı ödeme simüle et/).check();
  await page.getByRole("button", { name: /Siparişi onayla/ }).click();

  await expect(page.getByText(/stoğu siz sipariş verirken azaldı/)).toBeVisible();
  await expect(page).toHaveURL(/\/checkout/);
  expect(await sql(`SELECT id FROM customer_order`)).toHaveLength(ordersBefore.length);
  expect(await stockOf(offer.listingId)).toBe(0);

  await setStock(offer.listingId, offer.quantity);
  await emptyCart(page);
});
