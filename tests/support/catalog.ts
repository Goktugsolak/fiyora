import type { PrismaClient } from "@/generated/prisma/client";

let n = 0;
const next = () => `${++n}-${Date.now().toString(36)}`;

/** Minimal catalog fixture: category (+ RAM/color attributes), brand, product with default variant. */
export async function createCatalogFixture(db: PrismaClient) {
  const id = next();
  const category = await db.category.create({ data: { name: `Kategori ${id}`, slug: `kategori-${id}` } });
  const brand = await db.brand.create({ data: { name: `Marka ${id}`, slug: `marka-${id}` } });
  const ram = await db.attribute.upsert({
    where: { key: "ram" },
    update: {},
    create: { key: "ram", label: "RAM", dataType: "NUMBER", unitFamily: "DATA_SIZE", canonicalUnit: "GB" },
  });
  const color = await db.attribute.upsert({
    where: { key: "color" },
    update: {},
    create: { key: "color", label: "Renk", dataType: "ENUM", allowedValues: ["Siyah", "Gri"] },
  });
  await db.categoryAttribute.createMany({
    data: [
      { categoryId: category.id, attributeId: ram.id, isRequired: true, isFilterable: true },
      { categoryId: category.id, attributeId: color.id },
    ],
  });
  const product = await db.product.create({
    data: {
      name: `Ürün ${id}`,
      slug: `urun-${id}`,
      categoryId: category.id,
      brandId: brand.id,
      variants: { create: { sku: `SKU-${id}`.toUpperCase(), name: "Standart", isDefault: true } },
    },
    include: { variants: true },
  });
  return { category, brand, product, variant: product.variants[0]!, attributes: { ram, color } };
}

export async function createSellerFixture(db: PrismaClient, status: "ACTIVE" | "SUSPENDED" = "ACTIVE") {
  const id = next();
  return db.seller.create({
    data: {
      name: `Satıcı ${id}`,
      slug: `satici-${id}`,
      contactEmail: `satici-${id}@smartmarket.test`,
      status,
    },
  });
}
