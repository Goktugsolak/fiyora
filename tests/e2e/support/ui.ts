import { expect, type Page } from "@playwright/test";
import type { Offer } from "./db";

// UI steps shared by the scenarios. Selectors use visible Turkish labels (messages/tr.json), the
// same way a user finds them.

export const AUTH_DIR = "tests/e2e/.auth";
export const storage = (role: "admin" | "seller" | "customer") => `${AUTH_DIR}/${role}.json`;

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Parola").fill(password);
  await page.locator("form").getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Adds an address through /addresses unless the user already has one. */
export async function ensureAddress(page: Page) {
  await page.goto("/addresses", { waitUntil: "networkidle" });
  if (await page.getByText("Henüz kayıtlı adresiniz yok.").isHidden()) return;
  await page.getByRole("button", { name: "Yeni adres" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Adres başlığı").fill("Ev (test)");
  await dialog.getByLabel("Alıcı ad soyad").fill("Test Alıcı");
  await dialog.getByLabel("Cep telefonu").fill("05551112233");
  await dialog.getByLabel("İl", { exact: true }).fill("İstanbul");
  await dialog.getByLabel("İlçe").fill("Kadıköy");
  await dialog.getByLabel("Açık adres").fill("Deneme Sok. No: 1");
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("Adres kaydedildi.")).toBeVisible();
}

/** Opens the offer's product page (its variant) and adds that seller's offer to the cart. */
export async function addOfferToCart(page: Page, offer: Offer) {
  await page.goto(`/products/${offer.slug}?v=${encodeURIComponent(offer.sku)}`, { waitUntil: "networkidle" });
  const row = page.locator("#offers ~ div tbody tr").filter({ hasText: offer.sellerName });
  await row.getByRole("button", { name: "Sepete ekle" }).click();
  await expect(page.getByText("Sepete eklendi.")).toBeVisible();
}

export async function emptyCart(page: Page) {
  await page.goto("/cart", { waitUntil: "networkidle" });
  const remove = page.getByRole("button", { name: "Sepetten çıkar" });
  while ((await remove.count()) > 0) {
    const before = await remove.count();
    await remove.first().click();
    await expect(remove).toHaveCount(before - 1);
  }
}

export function cartLine(page: Page, productName: string) {
  return page.locator("main li").filter({ hasText: productName }).first();
}

/** On /checkout: chooses the demo outcome and submits. */
export async function placeOrder(page: Page, outcome: "SUCCESS" | "FAILED") {
  await page.goto("/checkout", { waitUntil: "networkidle" });
  await page
    .getByLabel(outcome === "SUCCESS" ? /Başarılı ödeme simüle et/ : /Başarısız ödeme simüle et/)
    .check();
  await page.getByRole("button", { name: /Siparişi onayla/ }).click();
}

/** "/orders/<id>" → id */
export function orderIdFromUrl(page: Page): string {
  const id = new URL(page.url()).pathname.split("/").pop();
  if (!id) throw new Error(`Sipariş adresi beklenmiyordu: ${page.url()}`);
  return id;
}
