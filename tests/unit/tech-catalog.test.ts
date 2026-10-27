import { describe, expect, it } from "vitest";
import { attributes, categories as baseCategories } from "../../prisma/seed/catalog";
import { techAttributes, techCatalog, techGroups } from "../../prisma/seed/tech-catalog";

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
