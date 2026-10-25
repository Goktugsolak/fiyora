import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { closeDb, findOffer } from "./support/db";
import { storage } from "./support/ui";

test.afterAll(closeDb);

// Automated WCAG 2.1 A/AA checks (axe-core, includes color contrast) and keyboard checks.
// Console errors (including CSP violations) on the same pages fail the test too.

async function scan(page: Page, path: string) {
  const errors: string[] = [];
  const onConsole = (m: { type(): string; text(): string }) => {
    if (m.type() === "error") errors.push(m.text());
  };
  page.on("console", onConsole);
  await page.goto(path, { waitUntil: "networkidle" });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  page.off("console", onConsole);
  return {
    violations: violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    })),
    errors,
  };
}

async function scanAll(browser: Browser, role: "admin" | "customer" | null, paths: string[]) {
  const ctx = await browser.newContext(role ? { storageState: storage(role) } : {});
  const page = await ctx.newPage();
  const report: Record<string, Awaited<ReturnType<typeof scan>>> = {};
  for (const path of paths) report[path] = await scan(page, path);
  await ctx.close();
  return report;
}

function expectClean(report: Record<string, Awaited<ReturnType<typeof scan>>>) {
  for (const [path, r] of Object.entries(report)) {
    expect(r.violations, `${path} axe ihlalleri`).toEqual([]);
    expect(r.errors, `${path} konsol hataları`).toEqual([]);
  }
}

test("erişilebilirlik: ziyaretçi sayfaları", async ({ browser }) => {
  const offer = await findOffer(5, 5);
  expectClean(
    await scanAll(browser, null, [
      "/",
      `/search?q=${encodeURIComponent(offer.productName.split(" ")[0]!)}`,
      `/products/${offer.slug}`,
      "/compare",
      "/assistant",
      "/login",
      "/register",
    ]),
  );
});

test("erişilebilirlik: müşteri sayfaları", async ({ browser }) => {
  expectClean(
    await scanAll(browser, "customer", ["/cart", "/orders", "/favorites", "/addresses", "/profile"]),
  );
});

test("erişilebilirlik: yönetim sayfaları", async ({ browser }) => {
  expectClean(
    await scanAll(browser, "admin", [
      "/admin",
      "/admin/products",
      "/admin/reports",
      "/admin/users",
      "/admin/audit-logs",
    ]),
  );
});

test("klavye: içeriğe geç bağlantısı, arama ve giriş formu klavyeyle kullanılabilir", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "İçeriğe geç" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);

  // Search: reach the search box with Tab only and submit with Enter.
  await page.goto("/", { waitUntil: "networkidle" });
  const searchbox = page.getByRole("searchbox").first();
  for (let i = 0; i < 15 && !(await searchbox.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(searchbox).toBeFocused();
  await page.keyboard.type("telefon");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/search\?q=telefon/);

  // Login form: labels are wired to inputs; Tab order is e-mail → password; Enter submits and an
  // error is announced (role=alert) for wrong credentials.
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("E-posta").focus();
  await page.keyboard.type("yok@smartmarket.test");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Parola", { exact: true })).toBeFocused();
  await page.keyboard.type("yanlis-parola-1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "E-posta veya parola hatalı." })).toBeVisible();

  // Focus is visible (the focused element has a non-empty outline or ring box-shadow).
  const focusStyle = await page.getByLabel("E-posta").evaluate((el) => {
    (el as HTMLElement).focus();
    const s = getComputedStyle(el);
    return { outline: s.outlineStyle, shadow: s.boxShadow };
  });
  expect(focusStyle.outline !== "none" || focusStyle.shadow !== "none").toBe(true);
});
