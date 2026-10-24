import "dotenv/config";
import { chromium } from "@playwright/test";

const B = "http://localhost:3000";
const OUT = process.argv[2]!;
const browser = await chromium.launch();
const errors: string[] = [];

async function session(email: string, password: string, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, locale: "tr-TR" });
  const res = await ctx.request.post(`${B}/api/auth/sign-in/email`, {
    data: { email, password },
    headers: { origin: B },
  });
  if (!res.ok()) throw new Error(`login failed ${res.status()}`);
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(`[console] ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message}`));
  return page;
}

const admin = await session(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!, { width: 1280, height: 900 });
await admin.goto(`${B}/admin/products?q=forge`);
const link = admin.locator('a[href^="/admin/products/c"]').first();
await link.waitFor();
await link.click();
await admin.waitForURL((url) => url.pathname.startsWith("/admin/products/c"));
const section = admin.locator("section", { has: admin.getByRole("heading", { name: "Fiyat geçmişi" }) });
await section.scrollIntoViewIfNeeded();
await section.locator(".recharts-line-curve").waitFor({ timeout: 15000 });
await section.screenshot({ path: `${OUT}/chart-desktop-90.png` });
await section.getByRole("radio", { name: "1 yıl" }).click();
await section.screenshot({ path: `${OUT}/chart-desktop-365.png` });
// Hover the middle of the plot to show crosshair + tooltip.
const plot = section.locator(".recharts-surface").first();
const box = (await plot.boundingBox())!;
await admin.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
await admin.waitForTimeout(300);
await section.screenshot({ path: `${OUT}/chart-desktop-hover.png` });
const pathD = await section.locator(".recharts-line-curve").getAttribute("d");
console.log("line path length:", pathD?.length ?? 0);

await admin.goto(`${B}/admin/inventory`);
await admin.screenshot({ path: `${OUT}/admin-inventory.png`, fullPage: false });
await admin.getByRole("button", { name: "Stoğu güncelle" }).first().click();
await admin.getByRole("dialog").waitFor();
await admin.screenshot({ path: `${OUT}/stock-dialog.png` });

const mobile = await session(process.env.SEED_SELLER_EMAIL!, process.env.SEED_SELLER_PASSWORD!, { width: 390, height: 844 });
await mobile.goto(`${B}/seller`);
await mobile.getByRole("table").waitFor();
await mobile.screenshot({ path: `${OUT}/seller-mobile.png`, fullPage: false });

console.log(errors.length ? errors.join("\n") : "tarayıcı konsolunda hata yok");
await browser.close();
