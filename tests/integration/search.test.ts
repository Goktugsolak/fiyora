import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { normalizeSearchText } from "@/lib/search-text";
import { getDb } from "@/server/db/client";
import { NotFoundError, UnauthorizedError } from "@/server/errors";
import { getComparison } from "@/server/services/compare";
import { addFavorite, isFavorite, listMyFavorites, removeFavorite } from "@/server/services/favorite";
import { searchProducts } from "@/server/services/search";
import { parseSearchParams, type RawSearchParams } from "@/validators/search";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

// One shared, hand-built catalog (beforeAll) — every test only reads it, except where noted.

async function buildCatalog(db: PrismaClient) {
  const phones = await db.category.create({ data: { name: "Akıllı Telefonlar", slug: "telefon" } });
  const accessories = await db.category.create({ data: { name: "Aksesuar", slug: "aksesuar" } });
  const lumio = await db.brand.create({ data: { name: "Lumio", slug: "lumio" } });
  const inci = await db.brand.create({ data: { name: "İnci", slug: "inci" } });

  const ram = await db.attribute.create({
    data: { key: "ram", label: "RAM", dataType: "NUMBER", unitFamily: "DATA_SIZE", canonicalUnit: "GB" },
  });
  const color = await db.attribute.create({
    data: { key: "color", label: "Renk", dataType: "ENUM", allowedValues: ["Siyah", "Gri"] },
  });
  const nfc = await db.attribute.create({ data: { key: "nfc", label: "NFC", dataType: "BOOLEAN" } });
  const secret = await db.attribute.create({
    data: { key: "internal_code", label: "Kod", dataType: "TEXT" },
  });
  await db.categoryAttribute.createMany({
    data: [
      { categoryId: phones.id, attributeId: ram.id, isFilterable: true, sortOrder: 0 },
      { categoryId: phones.id, attributeId: color.id, isFilterable: true, sortOrder: 1 },
      { categoryId: phones.id, attributeId: nfc.id, isFilterable: true, sortOrder: 2 },
      { categoryId: phones.id, attributeId: secret.id, isFilterable: false, sortOrder: 3 },
    ],
  });

  const sellerA = await db.seller.create({
    data: { name: "Satıcı A", slug: "satici-a", contactEmail: "a@x.test" },
  });
  const sellerB = await db.seller.create({
    data: { name: "Satıcı B", slug: "satici-b", contactEmail: "b@x.test" },
  });

  async function product(
    name: string,
    slug: string,
    categoryId: string,
    brandId: string,
    variants: {
      name: string;
      attrs?: {
        attributeId: string;
        valueNumber?: string;
        valueText?: string;
        valueBool?: boolean;
        display: string;
      }[];
      offers?: { sellerId: string; price: string; stock: number }[];
    }[],
    status: "PUBLISHED" | "DRAFT" = "PUBLISHED",
  ) {
    const p = await db.product.create({ data: { name, slug, categoryId, brandId, status } });
    const variantIds: string[] = [];
    for (const [i, v] of variants.entries()) {
      const variant = await db.productVariant.create({
        data: { productId: p.id, sku: `${slug}-${i}`.toUpperCase(), name: v.name, isDefault: i === 0 },
      });
      variantIds.push(variant.id);
      for (const a of v.attrs ?? []) {
        await db.productAttributeValue.create({
          data: {
            variantId: variant.id,
            attributeId: a.attributeId,
            valueNumber: a.valueNumber ?? null,
            valueText: a.valueText ?? null,
            valueBool: a.valueBool ?? null,
            displayValue: a.display,
          },
        });
      }
      for (const o of v.offers ?? []) {
        await db.sellerListing.create({
          data: {
            sellerId: o.sellerId,
            variantId: variant.id,
            price: o.price,
            inventory: { create: { quantity: o.stock } },
            priceHistory: { create: { price: o.price, currency: "TRY", source: "INITIAL" } },
          },
        });
      }
    }
    return { ...p, variantIds };
  }

  const stand = await product("Işıklı Şarj Standı", "isikli-sarj-standi", accessories.id, lumio.id, [
    { name: "Standart", offers: [{ sellerId: sellerA.id, price: "300.00", stock: 0 }] },
  ]);
  const caseP = await product("İPHONE Uyumlu Kılıf", "iphone-uyumlu-kilif", accessories.id, inci.id, [
    {
      name: "Standart",
      offers: [
        { sellerId: sellerA.id, price: "150.00", stock: 3 },
        { sellerId: sellerB.id, price: "120.00", stock: 1 },
      ],
    },
  ]);
  const phone = await product("Novabyte Telefon X", "novabyte-telefon-x", phones.id, lumio.id, [
    {
      name: "8 GB / Siyah",
      attrs: [
        { attributeId: ram.id, valueNumber: "8", display: "8 GB" },
        { attributeId: color.id, valueText: "Siyah", display: "Siyah" },
        { attributeId: nfc.id, valueBool: true, display: "Var" },
      ],
      offers: [{ sellerId: sellerA.id, price: "10000.00", stock: 5 }],
    },
    {
      name: "16 GB / Gri",
      attrs: [
        { attributeId: ram.id, valueNumber: "16", display: "16 GB" },
        { attributeId: color.id, valueText: "Gri", display: "Gri" },
      ],
      offers: [{ sellerId: sellerB.id, price: "15000.00", stock: 2 }],
    },
  ]);
  const draft = await product(
    "Taslak Telefon",
    "taslak-telefon",
    phones.id,
    lumio.id,
    [{ name: "Standart", offers: [{ sellerId: sellerA.id, price: "1.00", stock: 1 }] }],
    "DRAFT",
  );
  const noOffer = await product("Teklifsiz Telefon", "teklifsiz-telefon", phones.id, inci.id, [
    { name: "Standart" },
  ]);

  return { phones, accessories, lumio, inci, stand, caseP, phone, draft, noOffer };
}

describe("public search, comparison and favorites (test DB)", () => {
  const db = getDb();
  let c: Awaited<ReturnType<typeof buildCatalog>>;
  const search = (params: RawSearchParams) => searchProducts(parseSearchParams(params));
  const slugs = async (params: RawSearchParams) => (await search(params)).items.map((i) => i.slug);

  beforeAll(async () => {
    requireTestDatabaseUrl();
    await resetAllTables(db);
    c = await buildCatalog(db);
  });
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  describe("Turkish normalization", () => {
    it("app normalizeSearchText equals SQL search_fold = lower(unaccent(x))", async () => {
      const samples = [
        "Şarj",
        "İPHONE",
        "Işık",
        "kılıf",
        "ÇÖĞÜŞ çöğüş",
        "İstanbul Iğdır",
        "Dizüstü  Bilgisayar",
      ];
      for (const s of samples) {
        const [row] = await db.$queryRaw<{ v: string }[]>`SELECT search_fold(${s}) AS v`;
        // SQL keeps double spaces; the app also collapses whitespace.
        expect(normalizeSearchText(s)).toBe(row!.v.replace(/\s+/g, " ").trim());
      }
    });

    it("şarj / sarj / ŞARJ find the same product", async () => {
      for (const q of ["şarj", "sarj", "ŞARJ", "Sarj standi"]) {
        expect(await slugs({ q })).toEqual(["isikli-sarj-standi"]);
      }
    });

    it("İ / i / ı and I / ı are matched (İPHONE, iphone, ıphone, ışıklı, ISIKLI)", async () => {
      for (const q of ["iphone", "İPHONE", "ıphone", "IPHONE kılıf"]) {
        expect(await slugs({ q })).toEqual(["iphone-uyumlu-kilif"]);
      }
      for (const q of ["ışıklı", "ISIKLI", "isikli"]) {
        expect(await slugs({ q })).toEqual(["isikli-sarj-standi"]);
      }
    });

    it("prefix and typo tolerance; brand and attribute values are searchable", async () => {
      expect(await slugs({ q: "novab" })).toEqual(["novabyte-telefon-x"]);
      expect(await slugs({ q: "novabite" })).toEqual(["novabyte-telefon-x"]);
      expect(await slugs({ q: "16 gb" })).toEqual(["novabyte-telefon-x"]);
      expect((await slugs({ q: "inci" })).sort()).toEqual(["iphone-uyumlu-kilif", "teklifsiz-telefon"]);
    });
  });

  describe("results and filters", () => {
    it("no match → empty result, no invented products", async () => {
      const r = await search({ q: "zzqxwv yokboyle" });
      expect(r.items).toEqual([]);
      expect(r.total).toBe(0);
    });

    it("hostile input is just text", async () => {
      const r = await search({ q: "'; DROP TABLE product; -- :* & | !" });
      expect(r.total).toBe(0);
      expect(await db.product.count()).toBeGreaterThan(0);
    });

    it("drafts never appear; products without offers appear with no price", async () => {
      const all = await search({});
      expect(all.items.map((i) => i.slug)).not.toContain("taslak-telefon");
      expect(all.total).toBe(4);
      expect(all.items.find((i) => i.slug === "teklifsiz-telefon")).toMatchObject({
        minPrice: null,
        offerCount: 0,
      });
    });

    it("lowest price, offer and seller counts come from active offers", async () => {
      const [card] = (await search({ q: "kılıf" })).items;
      expect(card).toMatchObject({ minPrice: "120.00", offerCount: 2, sellerCount: 2, inStock: true });
    });

    it("price range uses the lowest offer and excludes products without offers", async () => {
      expect(await slugs({ min: "100", max: "200" })).toEqual(["iphone-uyumlu-kilif"]);
      expect(await slugs({ min: "10000,00", sort: "price_asc" })).toEqual(["novabyte-telefon-x"]);
    });

    it("in-stock and multi-seller filters", async () => {
      expect(await slugs({ stock: "1" })).not.toContain("isikli-sarj-standi");
      // Product level: the phone has two sellers across its two variants.
      expect((await slugs({ multi: "1" })).sort()).toEqual(["iphone-uyumlu-kilif", "novabyte-telefon-x"]);
    });

    it("category and brand filters (unknown slugs are dropped, not errors)", async () => {
      expect((await slugs({ category: "aksesuar" })).sort()).toEqual([
        "iphone-uyumlu-kilif",
        "isikli-sarj-standi",
      ]);
      expect(await slugs({ category: "telefon", brand: "inci" })).toEqual(["teklifsiz-telefon"]);
      const r = await search({ category: "boyle-bir-kategori-yok" });
      expect(r.category).toBeNull();
      expect(r.total).toBe(4);
    });

    it("attribute filters match on the same variant and set the variant-level lowest price", async () => {
      const r16 = await search({ category: "telefon", "f.ram": "16" });
      expect(r16.items.map((i) => [i.slug, i.minPrice])).toEqual([["novabyte-telefon-x", "15000.00"]]);
      expect(await slugs({ category: "telefon", "f.ram": "8", "f.color": "Gri" })).toEqual([]);
      expect(await slugs({ category: "telefon", "f.ram.min": "12" })).toEqual(["novabyte-telefon-x"]);
      expect(await slugs({ category: "telefon", "f.nfc": "1" })).toEqual(["novabyte-telefon-x"]);
    });

    it("attribute filters outside the category's filterable dictionary are ignored", async () => {
      const r = await search({ category: "telefon", "f.internal_code": "x", "f.unknown": "1" });
      expect(r.applied.attributes).toEqual([]);
      expect(r.total).toBe(2);
      // Without a category no attribute filter applies at all.
      expect((await search({ "f.ram": "16" })).applied.attributes).toEqual([]);
    });

    it("sorting by price", async () => {
      expect(await slugs({ sort: "price_asc" })).toEqual([
        "iphone-uyumlu-kilif",
        "isikli-sarj-standi",
        "novabyte-telefon-x",
        "teklifsiz-telefon",
      ]);
      expect((await slugs({ sort: "price_desc" }))[0]).toBe("novabyte-telefon-x");
    });

    it("facets: category brands and filterable attribute options with counts", async () => {
      const r = await search({ category: "telefon" });
      expect(r.facets.brands.map((b) => [b.slug, b.count])).toEqual([
        ["inci", 1],
        ["lumio", 1],
      ]);
      const ram = r.facets.attributes.find((a) => a.key === "ram");
      expect(ram?.options.map((o) => [o.value, o.label])).toEqual([
        ["8", "8 GB"],
        ["16", "16 GB"],
      ]);
      expect(r.facets.attributes.map((a) => a.key)).not.toContain("internal_code");
    });

    it("search document follows brand renames (trigger)", async () => {
      await db.brand.update({ where: { id: c.inci.id }, data: { name: "Yenimarka" } });
      expect((await slugs({ q: "yenimarka" })).sort()).toEqual(["iphone-uyumlu-kilif", "teklifsiz-telefon"]);
      await db.brand.update({ where: { id: c.inci.id }, data: { name: "İnci" } });
      expect(await slugs({ q: "yenimarka" })).toEqual([]);
    });
  });

  describe("comparison", () => {
    it("missing attributes are null (shown as —) and never counted as equal", async () => {
      const [v8, v16] = c.phone.variantIds;
      const [kilif] = c.caseP.variantIds;
      const cmp = await getComparison([v8!, v16!, kilif!]);
      expect(cmp.items.map((i) => i.variantName)).toEqual(["8 GB / Siyah", "16 GB / Gri", "Standart"]);
      expect(cmp.items[2]?.bestOffer).toMatchObject({ price: "120.00", seller: "Satıcı B" });

      const nfc = cmp.rows.find((r) => r.key === "nfc");
      expect(nfc?.values).toEqual(["Var", null, null]);
      expect(nfc?.differs).toBe(false); // only one value present
      const ram = cmp.rows.find((r) => r.key === "ram");
      expect(ram?.values).toEqual(["8 GB", "16 GB", null]);
      expect(ram?.differs).toBe(true);
    });

    it("drafts and unknown ids are dropped; at most 4 items", async () => {
      const cmp = await getComparison([c.draft.variantIds[0]!, "yok", c.stand.variantIds[0]!]);
      expect(cmp.items.map((i) => i.product.slug)).toEqual(["isikli-sarj-standi"]);
      expect(cmp.missingIds).toHaveLength(2);
      const many = await getComparison([
        ...c.phone.variantIds,
        ...c.caseP.variantIds,
        ...c.stand.variantIds,
        ...c.noOffer.variantIds,
      ]);
      expect(many.items).toHaveLength(4);
    });
  });

  describe("favorites", () => {
    it("are private to their owner, idempotent, and only for published products", async () => {
      const me = await createTestUser(db);
      const other = await createTestUser(db);
      await addFavorite(me, c.phone.id);
      await addFavorite(me, c.phone.id);
      expect((await listMyFavorites(me)).map((f) => [f.slug, f.minPrice])).toEqual([
        ["novabyte-telefon-x", "10000.00"],
      ]);
      expect(await listMyFavorites(other)).toEqual([]);
      expect(await isFavorite(other, c.phone.id)).toBe(false);

      // Another user's remove call only touches their own rows.
      await removeFavorite(other, c.phone.id);
      expect(await isFavorite(me, c.phone.id)).toBe(true);

      await expect(addFavorite(me, c.draft.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(addFavorite(null, c.phone.id)).rejects.toBeInstanceOf(UnauthorizedError);

      await removeFavorite(me, c.phone.id);
      expect(await listMyFavorites(me)).toEqual([]);
    });
  });
});
