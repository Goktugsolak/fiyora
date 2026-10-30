import { describe, expect, it } from "vitest";
import { attributes, categories as baseCategories } from "../../prisma/seed/catalog";
import {
  laptopSubcategory,
  monitorSubcategory,
  techAttributes,
  techCatalog,
  techGroups,
} from "../../prisma/seed/tech-catalog";

const { categories, products } = techCatalog();
const defs = new Map([...attributes, ...techAttributes].map((a) => [a.key, a]));

describe("technology catalog seed data", () => {
  it("has unique category slugs that do not clash with the base catalog", () => {
    const slugs = [
      ...techGroups.filter((g) => !g.existing).map((g) => g.slug),
      ...categories.map((c) => c.slug),
    ];
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(baseCategories.some((c) => c.slug === s)).toBe(false);
  });

  it("puts products only into leaf categories and every leaf has products", () => {
    const parents = new Set(categories.map((c) => c.parent));
    const used = new Set(products.map((p) => p.category));
    for (const c of categories) expect(parents.has(c.slug) || used.has(c.slug)).toBe(true);
    for (const p of products) expect(parents.has(p.category)).toBe(false);
  });

  it("has unique product slugs and SKUs within the 64 character limit", () => {
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
    for (const p of products) {
      const skus = p.variants.map((v) => `SM-${p.slug}-${v.suffix}`);
      expect(new Set(skus).size).toBe(skus.length);
      for (const sku of skus) expect(sku.length).toBeLessThanOrEqual(64);
    }
  });

  it("uses only defined attributes with valid values", () => {
    for (const p of products) {
      for (const v of p.variants) {
        expect(v.basePrice).toBeGreaterThan(0);
        for (const [key, raw] of Object.entries(v.values)) {
          const def = defs.get(key);
          expect(def, `${p.slug}: ${key}`).toBeDefined();
          const value = typeof raw === "object" ? raw.value : raw;
          if (def!.dataType === "NUMBER") expect(typeof value, `${p.slug}: ${key}`).toBe("number");
          if (def!.dataType === "BOOLEAN") expect(typeof value, `${p.slug}: ${key}`).toBe("boolean");
          if (def!.dataType === "ENUM") expect(def!.allowedValues, `${p.slug}: ${key}`).toContain(value);
        }
      }
    }
  });

  it("marks every product as representative", () => {
    for (const p of products) expect(p.description).toContain("Temsilî ürün");
  });

  it("binds only defined attributes to the groups", () => {
    for (const g of techGroups) for (const key of g.attrs) expect(defs.has(key), key).toBe(true);
  });
});

describe("placing base-catalog laptops and monitors into subcategories", () => {
  it.each([
    ["Vira Gamer 17 Pro Dizüstü Bilgisayar", "gaming-laptop"],
    ["Novabyte Forge 16 Dizüstü Bilgisayar", "gaming-laptop"],
    ["Lumio Flex 14 2in1 Dizüstü Bilgisayar", "2si-1-arada-laptop"],
    ["Vira Galata Studio 16 Dizüstü Bilgisayar", "is-istasyonu-laptop"],
    ["Lumio Air 13 Dizüstü Bilgisayar", "ultrabook"],
    ["Vira Slim 14 Dizüstü Bilgisayar", "ultrabook"],
    ["Pera Elektronik Galata 13 Dizüstü Bilgisayar", "ogrenci-laptop"],
    ["Lumio Book 15 Dizüstü Bilgisayar", "ofis-laptop"],
  ])("%s → %s", (name, slug) => {
    expect(laptopSubcategory(name)).toBe(slug);
  });

  it.each([
    ["Vira Arena 27 Monitör", { panel: "OLED", size: 27, hz: 240 }, "oled-monitor"],
    ["Lumio Studio 34 Monitör", { panel: "IPS", size: 34, hz: 100 }, "ultrawide-monitor"],
    ["Novabyte Apex 32 4K Monitör", { panel: "IPS", size: 31.5, hz: 144 }, "4k-8k-monitor"],
    ["Vira Gamer 27 2K Monitör", { panel: "IPS", size: 27, hz: 240 }, "gaming-monitor"],
    ["Novabyte Vista 24 Monitör", { panel: "IPS", size: 23.8, hz: 75 }, "ofis-monitoru"],
    ["Pera Elektronik Horizon 24 Monitör", { panel: "IPS", size: 23.8, hz: 100 }, "ips-va-monitor"],
  ])("%s → %s", (name, specs, slug) => {
    expect(monitorSubcategory(name, specs)).toBe(slug);
  });

  it("every target is a subcategory of the technology catalog", () => {
    const slugs = new Set(categories.map((c) => c.slug));
    for (const s of [
      "gaming-laptop",
      "2si-1-arada-laptop",
      "is-istasyonu-laptop",
      "ultrabook",
      "ogrenci-laptop",
      "ofis-laptop",
    ])
      expect(slugs.has(s)).toBe(true);
    for (const s of [
      "oled-monitor",
      "ultrawide-monitor",
      "4k-8k-monitor",
      "gaming-monitor",
      "ofis-monitoru",
      "ips-va-monitor",
    ])
      expect(slugs.has(s)).toBe(true);
  });
});
