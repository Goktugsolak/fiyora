import { chromium } from "@playwright/test";

// Usage: tsx tmp-debug.mts <baseUrl> <tabs> <path>
const [base, tabsArg, path] = process.argv.slice(2);
const tabs = Number(tabsArg);
const browser = await chromium.launch();
const counts = Array.from({ length: tabs }, () => 0);
const pages = await Promise.all(
  counts.map(async (_, i) => {
    const page = await browser.newPage();
    page.on("framenavigated", (f) => f === page.mainFrame() && counts[i]!++);
    await page.goto(`${base}${path}`, { waitUntil: "commit", timeout: 20000 });
    return page;
  }),
);
await new Promise((r) => setTimeout(r, 6000));
console.log(`${tabs} tab ${path}: navigations per tab = ${counts.join(", ")}`);
await Promise.all(pages.map((p) => p.close()));
await browser.close();
