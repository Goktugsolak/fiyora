import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { closeDb, findOffer } from "./support/db";

test.afterAll(closeDb);

// Floating assistant (bottom right). E2E runs with AI disabled, so answers come from rule mode:
// on a product page the first answer is that product's catalog summary.

test("asistan widget: ana sayfada açılır, site sorusu sorulabilir, Escape ile kapanır", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: "AI asistanı aç" });
  await expect(trigger).toBeVisible();
  await trigger.click();

  const panel = page.getByRole("dialog", { name: "Fiyora Asistan" });
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Sorunuz")).toBeFocused();
  await expect(panel.getByRole("button", { name: "Bu site nasıl çalışıyor?" })).toBeVisible();

  // Scan after the opening animation; mid-fade colors are not the real contrast.
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
  const axe = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await panel.getByLabel("Sorunuz").fill("30 bin TL altı telefon");
  await panel.getByLabel("Sorunuz").press("Enter");
  await expect(panel.getByText("Kural tabanlı arama")).toBeVisible();
  await expect(
    panel
      .getByRole("link")
      .filter({ hasText: /başlayan fiyatlarla/ })
      .first(),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("asistan widget: ürün sayfasında doğrudan o ürünü anlatır, sonra sohbet sürer", async ({ page }) => {
  const offer = await findOffer(5, 7);
  await page.goto(`/products/${offer.slug}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Bu ürün hakkında AI asistana sor" }).click();

  const panel = page.getByRole("dialog", { name: "Fiyora Asistan" });
  await expect(panel.getByText("Bu ürün hakkında konuşuyorsunuz")).toBeVisible();
  // The question is sent automatically and answered with this product's data.
  await expect(panel.getByText("Bu ürün hakkında bilgi verir misin?")).toBeVisible();
  await expect(panel.getByText(new RegExp(`${offer.productName}.*en düşük fiyat`))).toBeVisible();
  await expect(panel.getByText(/Öne çıkan özellikler:/)).toBeVisible();
  await expect(panel.getByRole("link", { name: new RegExp(offer.productName) })).toHaveAttribute(
    "href",
    `/products/${offer.slug}`,
  );

  // Follow-up in the same conversation (product context kept).
  await panel.getByLabel("Sorunuz").fill("Kaç satıcı var?");
  await panel.getByLabel("Sorunuz").press("Enter");
  await expect(panel.getByText("Kaç satıcı var?")).toBeVisible();
  await expect(panel.getByText(new RegExp(`${offer.productName}.*en düşük fiyat`))).toHaveCount(2);

  // The full assistant page has no floating button.
  await page.goto("/assistant", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "AI asistanı aç" })).toHaveCount(0);
});
