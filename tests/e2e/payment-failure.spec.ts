import { expect, test } from "@playwright/test";
import { closeDb, findOffer, sql, stockOf } from "./support/db";
import {
  addOfferToCart,
  cartLine,
  emptyCart,
  ensureAddress,
  orderIdFromUrl,
  placeOrder,
  storage,
} from "./support/ui";

test.use({ storageState: storage("customer") });
test.afterAll(closeDb);

test("başarısız ödeme: sipariş kaydı tutulur, stok ve sepet değişmez", async ({ page }) => {
  const offer = await findOffer(5, 1);
  await ensureAddress(page);
  await emptyCart(page);
  await addOfferToCart(page, offer);
  const before = await stockOf(offer.listingId);

  await placeOrder(page, "FAILED");
  await expect(page.getByText("Ödeme başarısız oldu (simülasyon). Sepetiniz korunuyor.")).toBeVisible();
  await page.waitForURL(/\/orders\/[^/]+$/);
  await expect(page.getByText("Ödeme başarısız").first()).toBeVisible();
  await expect(page.getByText(/Ödeme başarısız olduğu için bu sipariş işleme alınmadı/)).toBeVisible();

  const orderId = orderIdFromUrl(page);
  const [order] = await sql<{ status: string }>(
    `SELECT status::text AS status FROM customer_order WHERE id = $1`,
    [orderId],
  );
  expect(order?.status).toBe("PAYMENT_FAILED");
  const [payment] = await sql<{ status: string }>(
    `SELECT status::text AS status FROM payment WHERE order_id = $1`,
    [orderId],
  );
  expect(payment?.status).toBe("FAILED");
  expect(await stockOf(offer.listingId)).toBe(before);
  expect(await sql(`SELECT 1 FROM inventory_movement WHERE order_id = $1`, [orderId])).toHaveLength(0);

  // The cart still holds the item, so the customer can retry.
  await page.goto("/cart", { waitUntil: "networkidle" });
  await expect(cartLine(page, offer.productName)).toBeVisible();
  await emptyCart(page);
});
