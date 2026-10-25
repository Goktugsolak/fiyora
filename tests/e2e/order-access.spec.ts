import { expect, test } from "@playwright/test";
import { closeDb, findOffer } from "./support/db";
import { addOfferToCart, emptyCart, ensureAddress, orderIdFromUrl, placeOrder, storage } from "./support/ui";

test.afterAll(closeDb);

test("başka kullanıcının siparişine erişim: 404, listede görünmez", async ({ browser }) => {
  // The customer places an order.
  const owner = await browser.newContext({ storageState: storage("customer") });
  const page = await owner.newPage();
  await ensureAddress(page);
  await emptyCart(page);
  await addOfferToCart(page, await findOffer(5, 4));
  await placeOrder(page, "SUCCESS");
  await page.waitForURL(/\/orders\/[^/]+$/);
  const orderId = orderIdFromUrl(page);
  const orderNumber = (await page.getByRole("heading", { level: 1 }).innerText()).match(/SM-\d{8}-\d+/)?.[0];
  expect(orderNumber).toBeTruthy();
  await owner.close();

  // Another signed-in user (the demo seller account, which can also shop) tries to open it.
  const other = await browser.newContext({ storageState: storage("seller") });
  const otherPage = await other.newPage();
  await otherPage.goto(`/orders/${orderId}`, { waitUntil: "networkidle" });
  await expect(otherPage.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
  await expect(otherPage.getByText(orderNumber!)).toHaveCount(0);
  await otherPage.goto("/orders", { waitUntil: "networkidle" });
  await expect(otherPage.getByText(orderNumber!)).toHaveCount(0);
  await other.close();

  // Signed out: redirected to the login page with a safe return path.
  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  await anonPage.goto(`/orders/${orderId}`, { waitUntil: "networkidle" });
  await expect(anonPage).toHaveURL(/\/login\?next=/);
  await expect(anonPage.getByText(orderNumber!)).toHaveCount(0);
  await anon.close();
});
