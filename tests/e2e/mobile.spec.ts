import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { closeDb, findOffer } from "./support/db";
import { emptyCart, storage } from "./support/ui";

test.afterAll(closeDb);

// Phone layout (iPhone 13 viewport, 390×664, touch): no page may scroll sideways. Wide content such
// as tables must scroll inside its own container, never the whole page.
const phone = (({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent }) => ({
  viewport,
  deviceScaleFactor,
  isMobile,
  hasTouch,
  userAgent,
}))(devices["iPhone 13"]);

/** Elements that stick out of the viewport (outside any horizontally scrolling container). */
async function overflow(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= vw) return [];
    const clipped = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true;
      }
      return false;
    };
    const out: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= vw + 1 || clipped(el)) continue;
      const cls = typeof el.className === "string" ? el.className.slice(0, 80) : "";
      out.push(`<${el.tagName.toLowerCase()} class="${cls}"> right=${Math.round(r.right)}`);
      if (out.length >= 5) break;
    }
    return out.length ? out : [`scrollWidth=${document.documentElement.scrollWidth} > ${vw}`];
  });
}

async function checkAll(browser: Browser, role: "admin" | "seller" | "customer" | null, paths: string[]) {
  const ctx = await browser.newContext({ ...phone, ...(role ? { storageState: storage(role) } : {}) });
  const page = await ctx.newPage();
  const report: Record<string, string[]> = {};
  for (const path of paths) {
    const found = await overflow(page, path);
    if (found.length) report[path] = found;
  }
  await ctx.close();
  expect(report, "telefonda yatay taşan sayfalar").toEqual({});
}

test("telefon: ziyaretçi sayfaları yatay taşmaz", async ({ browser }) => {
  const offer = await findOffer(5, 5);
  await checkAll(browser, null, [
    "/",
    "/products",
    `/search?q=${encodeURIComponent(offer.productName.split(" ")[0]!)}`,
    `/products/${offer.slug}`,
    "/compare",
    "/assistant",
    "/cart",
    "/login",
    "/register",
    "/forgot-password",
  ]);
});

test("telefon: teklif kartından sepete eklenir, sepet ve ödeme taşmaz", async ({ browser }) => {
  const offer = await findOffer(5, 5);
  const ctx = await browser.newContext({ ...phone, storageState: storage("customer") });
  const page = await ctx.newPage();
  await page.goto(`/products/${offer.slug}?v=${encodeURIComponent(offer.sku)}`, { waitUntil: "networkidle" });
  // On a phone the offers are cards, not a table: the buy button is reachable without sideways scrolling.
  const card = page.locator("#offers ~ ul li").filter({ hasText: offer.sellerName });
  const button = card.getByRole("button", { name: "Sepete ekle" });
  await button.scrollIntoViewIfNeeded();
  const box = (await button.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await button.tap();
  await expect(page.getByText("Sepete eklendi.")).toBeVisible();

  await checkAll(browser, "customer", [
    "/cart",
    "/checkout",
    "/orders",
    "/favorites",
    "/addresses",
    "/profile",
  ]);
  await emptyCart(page);
  await ctx.close();
});

test("telefon: satıcı paneli yatay taşmaz", async ({ browser }) => {
  await checkAll(browser, "seller", ["/seller", "/seller/products"]);
});

test("telefon: yönetim sayfaları yatay taşmaz", async ({ browser }) => {
  await checkAll(browser, "admin", [
    "/admin",
    "/admin/products",
    "/admin/categories",
    "/admin/brands",
    "/admin/sellers",
    "/admin/inventory",
    "/admin/prices",
    "/admin/orders",
    "/admin/normalization",
    "/admin/users",
    "/admin/reports",
    "/admin/audit-logs",
  ]);
});
