import { describe, expect, it } from "vitest";
import { isValidSlug, slugify } from "@/lib/slug";
import { toTypedAttributeValue, type AttributeDefinition } from "@/server/catalog/attribute-value";
import { buildAdminProductWhere } from "@/server/services/product";
import {
  adminProductQuerySchema,
  listingCreateSchema,
  priceText,
  productCreateSchema,
  variantSchema,
} from "@/validators/catalog";

describe("slugify", () => {
  it.each([
    ["Dizüstü Bilgisayar", "dizustu-bilgisayar"],
    ["Akıllı Telefon", "akilli-telefon"],
    ["İŞLEMCİ & Güç", "islemci-guc"],
    ["  Çok   Boşluk  ", "cok-bosluk"],
    ["Ğğ Öö Şş Üü Iı", "gg-oo-ss-uu-ii"],
    ["Café Crème", "cafe-creme"],
    ["---", ""],
  ])("%j → %j", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("always produces slugs accepted by the DB CHECK pattern", () => {
    for (const s of ["Lumio Book 15", "Ada X1 Pro (2026)", "Kuzey/K9 · 5G"]) {
      expect(isValidSlug(slugify(s))).toBe(true);
    }
  });

  it("caps length without leaving a trailing hyphen", () => {
    const s = slugify(`${"a".repeat(119)} b`);
    expect(s.length).toBeLessThanOrEqual(120);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("toTypedAttributeValue", () => {
  const ram: AttributeDefinition = {
    key: "ram",
    dataType: "NUMBER",
    canonicalUnit: "GB",
    allowedValues: null,
  };
  const screen: AttributeDefinition = {
    key: "screen_size",
    dataType: "NUMBER",
    canonicalUnit: "inç",
    allowedValues: null,
  };
  const color: AttributeDefinition = {
    key: "color",
    dataType: "ENUM",
    canonicalUnit: null,
    allowedValues: ["Siyah", "Gri"],
  };
  const g5: AttributeDefinition = {
    key: "has_5g",
    dataType: "BOOLEAN",
    canonicalUnit: null,
    allowedValues: null,
  };
  const cpu: AttributeDefinition = {
    key: "cpu_model",
    dataType: "TEXT",
    canonicalUnit: null,
    allowedValues: null,
  };

  it("types numbers in the canonical unit with a Turkish display value", () => {
    expect(toTypedAttributeValue(ram, "16")).toEqual({
      ok: true,
      value: { valueNumber: "16", valueText: null, valueBool: null, displayValue: "16 GB" },
    });
    const s = toTypedAttributeValue(screen, "15,6");
    expect(s.ok && s.value).toMatchObject({ valueNumber: "15.6", displayValue: "15,6 inç" });
  });

  it("rejects unit-bearing or malformed numbers instead of guessing (normalization is Phase 7)", () => {
    for (const bad of ["16GB", "16 GB", "abc", "-4", "1.23456", ""]) {
      expect(toTypedAttributeValue(ram, bad)).toEqual({ ok: false, error: "validation.attributeNumber" });
    }
  });

  it("only accepts listed ENUM values", () => {
    expect(toTypedAttributeValue(color, "Siyah").ok).toBe(true);
    expect(toTypedAttributeValue(color, "Mor")).toEqual({ ok: false, error: "validation.attributeEnum" });
  });

  it("handles booleans from form strings", () => {
    const r = toTypedAttributeValue(g5, "true");
    expect(r.ok && r.value).toMatchObject({ valueBool: true, displayValue: "Var" });
    expect(toTypedAttributeValue(g5, "evet").ok).toBe(false);
  });

  it("bounds free text", () => {
    const trimmed = toTypedAttributeValue(cpu, "  Octa 7 H ");
    expect(trimmed.ok && trimmed.value.valueText).toBe("Octa 7 H");
    expect(toTypedAttributeValue(cpu, "x".repeat(201)).ok).toBe(false);
    expect(toTypedAttributeValue(cpu, "   ").ok).toBe(false);
  });
});

describe("catalog validators", () => {
  it("priceText accepts comma/dot decimals with at most 2 places", () => {
    expect(priceText.parse("35999,90")).toBe("35999.90");
    expect(priceText.parse("100")).toBe("100");
    for (const bad of ["0", "0,00", "-5", "12,345", "1e3", "abc", ""]) {
      expect(priceText.safeParse(bad).success).toBe(false);
    }
  });

  it("listing input requires a non-negative integer stock", () => {
    const base = { variantId: "v1", price: "10,00", sellerSku: "", status: "ACTIVE" as const };
    expect(listingCreateSchema.safeParse({ ...base, initialStock: "5" }).success).toBe(true);
    expect(listingCreateSchema.safeParse({ ...base, initialStock: -1 }).success).toBe(false);
    expect(listingCreateSchema.safeParse({ ...base, initialStock: 1.5 }).success).toBe(false);
  });

  it("SKU is upper-cased and restricted", () => {
    expect(variantSchema.parse({ sku: "sm-abc-1", name: "X" }).sku).toBe("SM-ABC-1");
    expect(variantSchema.safeParse({ sku: "a b", name: "X" }).success).toBe(false);
  });

  it("product create requires category, brand and a default variant SKU", () => {
    const r = productCreateSchema.safeParse({
      name: "Ürün adı",
      categoryId: "",
      brandId: "",
      defaultVariantSku: "",
    });
    expect(r.success).toBe(false);
    const keys = r.error?.issues.map((i) => i.path[0]);
    expect(keys).toEqual(expect.arrayContaining(["categoryId", "brandId", "defaultVariantSku"]));
  });

  it("admin product query falls back to safe defaults for invalid params", () => {
    const q = adminProductQuerySchema.parse({
      page: "-3",
      pageSize: "10000",
      sort: "DROP TABLE",
      status: "x",
    });
    expect(q).toMatchObject({ page: 1, pageSize: 20, sort: "updated_desc", status: undefined });
  });

  it("builds an insensitive name/slug/SKU search without raw SQL", () => {
    const where = buildAdminProductWhere(adminProductQuerySchema.parse({ q: "Lumio", status: "PUBLISHED" }));
    expect(where.status).toBe("PUBLISHED");
    expect(where.OR).toHaveLength(3);
  });
});
