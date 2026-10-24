import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { createBrand } from "@/server/services/brand";
import { createCategory, deleteCategory, updateCategory } from "@/server/services/category";
import {
  createProduct,
  createVariant,
  listProductsAdmin,
  setVariantAttributes,
  updateProduct,
  updateVariant,
} from "@/server/services/product";
import { createCatalogFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("catalog administration (test DB)", () => {
  const db = getDb();

  beforeAll(() => {
    requireTestDatabaseUrl();
  });
  beforeEach(async () => {
    await resetAllTables(db);
  });
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  describe("authorization", () => {
    it.each(["CUSTOMER", "SELLER"] as const)(
      "%s cannot manage the catalog; attempts are audited",
      async (role) => {
        const actor = await createTestUser(db, { role });
        const { category, brand } = await createCatalogFixture(db);

        await expect(createCategory(actor, { name: "Yeni" })).rejects.toBeInstanceOf(ForbiddenError);
        await expect(createBrand(actor, { name: "Yeni" })).rejects.toBeInstanceOf(ForbiddenError);
        await expect(
          createProduct(actor, {
            name: "Ürün",
            categoryId: category.id,
            brandId: brand.id,
            defaultVariantSku: "X-1",
          }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(listProductsAdmin(actor, {})).rejects.toBeInstanceOf(ForbiddenError);

        expect(await db.auditLog.count({ where: { actorId: actor.userId, action: "access.denied" } })).toBe(
          4,
        );
        expect(await db.category.count()).toBe(1);
      },
    );
  });

  describe("categories & brands", () => {
    it("generates Turkish-aware slugs and rejects duplicates", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      await createCategory(admin, { name: "Akıllı Saat" });
      expect(await db.category.findUnique({ where: { slug: "akilli-saat" } })).not.toBeNull();
      await expect(createCategory(admin, { name: "Akıllı Saat" })).rejects.toBeInstanceOf(ConflictError);
      await expect(createCategory(admin, { name: "Geçersiz", slug: "Büyük Harf" })).rejects.toBeInstanceOf(
        ValidationError,
      );
    });

    it("prevents category cycles", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const parent = await createCategory(admin, { name: "Elektronik" });
      const child = await createCategory(admin, { name: "Bilgisayar", parentId: parent.id });
      await expect(
        updateCategory(admin, parent.id, { name: "Elektronik", parentId: child.id }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        updateCategory(admin, parent.id, { name: "Elektronik", parentId: parent.id }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it("refuses to delete categories that still have products", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { category } = await createCatalogFixture(db);
      await expect(deleteCategory(admin, category.id)).rejects.toBeInstanceOf(ConflictError);
    });

    it("the database enforces the slug format even if the service is bypassed", async () => {
      await expect(db.brand.create({ data: { name: "Kötü", slug: "Kötü Slug" } })).rejects.toThrow();
    });
  });

  describe("products & variants", () => {
    it("creating a product also creates exactly one default variant", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { category, brand } = await createCatalogFixture(db);
      const { id } = await createProduct(admin, {
        name: "Novabyte Aero 14",
        categoryId: category.id,
        brandId: brand.id,
        defaultVariantSku: "nb-aero-14",
      });
      const variants = await db.productVariant.findMany({ where: { productId: id } });
      expect(variants).toHaveLength(1);
      expect(variants[0]).toMatchObject({ sku: "NB-AERO-14", isDefault: true });
      expect((await db.product.findUniqueOrThrow({ where: { id } })).slug).toBe("novabyte-aero-14");
    });

    it("validates category/brand references and SKU uniqueness", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { category, brand, variant } = await createCatalogFixture(db);
      await expect(
        createProduct(admin, {
          name: "Ürün X",
          categoryId: "yok",
          brandId: brand.id,
          defaultVariantSku: "OK-1",
        }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        createProduct(admin, {
          name: "Ürün Y",
          categoryId: category.id,
          brandId: brand.id,
          defaultVariantSku: variant.sku,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it("moves the default flag between variants and keeps exactly one default", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { product } = await createCatalogFixture(db);
      const second = await createVariant(admin, product.id, { sku: "V-2", name: "16 GB", isDefault: true });
      const defaults = await db.productVariant.findMany({
        where: { productId: product.id, isDefault: true },
      });
      expect(defaults.map((v) => v.id)).toEqual([second.id]);
    });

    it("a published product cannot lose its last active variant", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { product, variant } = await createCatalogFixture(db);
      await db.product.update({ where: { id: product.id }, data: { status: "PUBLISHED" } });
      await expect(
        updateVariant(admin, variant.id, { sku: variant.sku, name: variant.name, isActive: false }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it("types attribute values by definition and rejects attributes outside the category", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { variant, attributes } = await createCatalogFixture(db);
      const foreign = await db.attribute.create({
        data: { key: `foreign_${Date.now()}`, label: "Yabancı", dataType: "TEXT" },
      });

      await setVariantAttributes(admin, variant.id, {
        values: [
          { attributeId: attributes.ram.id, value: "16" },
          { attributeId: attributes.color.id, value: "Siyah" },
        ],
      });
      const rows = await db.productAttributeValue.findMany({ where: { variantId: variant.id } });
      expect(rows.find((r) => r.attributeId === attributes.ram.id)).toMatchObject({ displayValue: "16 GB" });
      expect(rows.find((r) => r.attributeId === attributes.ram.id)?.valueNumber?.toString()).toBe("16");

      await expect(
        setVariantAttributes(admin, variant.id, { values: [{ attributeId: foreign.id, value: "x" }] }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        setVariantAttributes(admin, variant.id, {
          values: [{ attributeId: attributes.color.id, value: "Mor" }],
        }),
      ).rejects.toBeInstanceOf(ValidationError);
      // Required attribute cannot be cleared.
      await expect(
        setVariantAttributes(admin, variant.id, { values: [{ attributeId: attributes.ram.id, value: "" }] }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it("the database requires exactly one typed value per attribute row", async () => {
      const { variant, attributes } = await createCatalogFixture(db);
      await expect(
        db.productAttributeValue.create({
          data: {
            variantId: variant.id,
            attributeId: attributes.ram.id,
            valueNumber: "8",
            valueText: "8",
            displayValue: "8",
          },
        }),
      ).rejects.toThrow();
    });

    it("changing category drops attribute values the new category does not define", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const a = await createCatalogFixture(db);
      await setVariantAttributes(admin, a.variant.id, {
        values: [{ attributeId: a.attributes.ram.id, value: "8" }],
      });
      const emptyCategory = await db.category.create({ data: { name: "Boş", slug: `bos-${Date.now()}` } });
      await updateProduct(admin, a.product.id, {
        name: a.product.name,
        categoryId: emptyCategory.id,
        brandId: a.brand.id,
        status: "DRAFT",
      });
      expect(await db.productAttributeValue.count({ where: { variantId: a.variant.id } })).toBe(0);
    });

    it("returns NotFound for unknown ids", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      await expect(createVariant(admin, "yok", { sku: "X-9", name: "X" })).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });

  describe("product list query", () => {
    it("filters, searches (case-insensitive, by SKU too) and paginates from validated params", async () => {
      const admin = await createTestUser(db, { role: "ADMIN" });
      const { category, brand } = await createCatalogFixture(db);
      for (let i = 1; i <= 5; i++) {
        await createProduct(admin, {
          name: `Lumio Telefon ${i}`,
          categoryId: category.id,
          brandId: brand.id,
          status: i <= 2 ? "PUBLISHED" : "DRAFT",
          defaultVariantSku: `LUM-${i}`,
        });
      }
      const published = await listProductsAdmin(admin, { status: "PUBLISHED" });
      expect(published.total).toBe(2);

      const search = await listProductsAdmin(admin, { q: "lumio telefon" });
      expect(search.total).toBe(5);
      expect((await listProductsAdmin(admin, { q: "lum-3" })).items.map((p) => p.name)).toEqual([
        "Lumio Telefon 3",
      ]);

      const page2 = await listProductsAdmin(admin, { pageSize: "2", page: "2", sort: "name_asc" });
      expect(page2.items).toHaveLength(2);
      expect(page2.pageCount).toBe(3); // 6 products incl. fixture
      // tr-TR collation: "Lumio Telefon 1..5" come before the fixture "Ürün …", so page 2 = items 3–4.
      expect(page2.items.map((p) => p.name)).toEqual(["Lumio Telefon 3", "Lumio Telefon 4"]);

      // Garbage params never reach SQL; defaults apply.
      const garbage = await listProductsAdmin(admin, { page: "abc", sort: "1;DROP TABLE product" });
      expect(garbage.page).toBe(1);
      expect(await db.product.count()).toBe(6);
    });
  });
});
