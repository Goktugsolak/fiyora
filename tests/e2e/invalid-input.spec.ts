import { expect, test, type Page } from "@playwright/test";
import { closeDb, findOffer, sql } from "./support/db";
import { addOfferToCart, cartLine, emptyCart, ensureAddress, orderIdFromUrl, storage } from "./support/ui";

test.afterAll(closeDb);

/**
 * Rewrites the body of the next Server Action request (a JSON-encoded argument list) — the way a
 * user could bypass the client-side form validation with browser tools. The returned function
 * removes the route and asserts that the rewrite really changed the request.
 */
async function tamperNextAction(page: Page, rewrite: (body: string) => string) {
  let changed: boolean | null = null;
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (changed !== null || req.method() !== "POST" || !req.headers()["next-action"]) return route.fallback();
    const original = req.postData() ?? "";
    const body = rewrite(original);
    changed = body !== original;
    await route.continue({ postData: body });
  });
  return async () => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    expect(changed, "Server Action isteği değiştirilmedi").toBe(true);
  };
}

const errorToast = (page: Page) => page.locator('[data-sonner-toast][data-type="error"]');

test.describe("geçersiz fiyat", () => {
  test.use({ storageState: storage("seller") });

  test("satıcı panelinde geçersiz fiyat istemcide ve sunucuda reddedilir", async ({ page }) => {
    const historyCount = async () =>
      (await sql<{ n: number }>(`SELECT count(*)::int AS n FROM price_history`))[0]!.n;
    const before = await historyCount();

    await page.goto("/seller", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Fiyatı değiştir" }).first().click();
    const dialog = page.getByRole("dialog");
    const input = dialog.getByLabel("Yeni fiyat (TRY)");

    // Client-side validation.
    for (const value of ["-5", "abc", "0"]) {
      await input.fill(value);
      await dialog.getByRole("button", { name: "Kaydet" }).click();
      await expect(dialog.locator('[aria-invalid="true"]')).toHaveCount(1);
    }

    // A valid value rewritten to a negative price in transit: the server rejects it.
    const restore = await tamperNextAction(page, (b) => b.replace(/"price":"[^"]*"/, '"price":"-5"'));
    await input.fill("123,45");
    await dialog.getByRole("button", { name: "Kaydet" }).click();
    await expect(errorToast(page)).toBeVisible();
    await restore();

    expect(await historyCount()).toBe(before);
  });
});

test.describe("geçersiz miktar ve istemciden fiyat", () => {
  test.use({ storageState: storage("customer") });

  test("sepette geçersiz miktar sunucuda reddedilir; istemciden gönderilen fiyat yok sayılır", async ({
    page,
  }) => {
    const offer = await findOffer(5, 3);
    await ensureAddress(page);
    await emptyCart(page);
    await addOfferToCart(page, offer);
    const quantity = async () =>
      (
        await sql<{ quantity: number }>(
          `SELECT ci.quantity FROM cart_item ci JOIN cart c ON c.id = ci.cart_id
             JOIN "user" u ON u.id = c.user_id WHERE u.email = $1 AND ci.listing_id = $2`,
          [process.env.SEED_CUSTOMER_EMAIL, offer.listingId],
        )
      )[0]?.quantity;

    await page.goto("/cart", { waitUntil: "networkidle" });
    const line = cartLine(page, offer.productName);
    // The UI does not allow going below 1.
    await expect(line.getByRole("button", { name: "Adedi azalt" })).toBeDisabled();

    for (const bad of ["-5", "0", "1.5", "100000", '"abc"']) {
      const restore = await tamperNextAction(page, (b) => b.replace(/"quantity":\d+/, `"quantity":${bad}`));
      await line.getByRole("button", { name: "Adedi artır" }).click();
      await expect(errorToast(page).last()).toBeVisible();
      await restore();
      expect(await quantity()).toBe(1);
    }

    // Price fields injected into the checkout request are ignored: the total comes from the server.
    await page.goto("/checkout", { waitUntil: "networkidle" });
    const restore = await tamperNextAction(page, (b) =>
      b.replace(
        /"simulatedOutcome":"SUCCESS"/,
        '"simulatedOutcome":"SUCCESS","unitPrice":"0.01","total":"0.01"',
      ),
    );
    await page.getByLabel(/Ödeme başarılı \(test\)/).check();
    await page.getByRole("button", { name: /Siparişi onayla/ }).click();
    await page.waitForURL(/\/orders\/[^/]+$/);
    await restore();
    const [order] = await sql<{ subtotal: string; shipping: string }>(
      `SELECT subtotal::text AS subtotal, shipping_total::text AS shipping FROM customer_order WHERE id = $1`,
      [orderIdFromUrl(page)],
    );
    expect(order).toEqual({ subtotal: offer.price, shipping: "49.90" });
  });
});
