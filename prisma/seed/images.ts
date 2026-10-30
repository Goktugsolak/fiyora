import type { PrismaClient } from "../../src/generated/prisma/client";
import { categories } from "./catalog";
import { IMAGE_SELECTION } from "./image-selection";
import { imageTypeFor } from "./image-types";
import { techCatalog } from "./tech-catalog";

// Assigns the reviewed stock photos (public/products) to products by product type (ADR-033).
// The photos show the product type, not the exact product, so they stay flagged as placeholders and
// carry the "Temsilî görsel" label. Only seed-owned images are touched (SVG placeholders or earlier
// assignments from /products/); images uploaded through the admin panel are never replaced.
// Deterministic: the same product always gets the same photo.

const SEED_OWNED = /^\/(placeholders|products)\//;

// Technology subcategories whose products are of the root's type (other subcategories, e.g. monitor
// arms or projectors, keep their placeholder).
const ROOT_TYPE_EXCEPTIONS = new Set(["monitor-aksesuar", "projektor"]);

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** SVG placeholder of a category (same files the catalog seeds use). */
function placeholderUrl(categorySlug: string, techImages: Map<string, string>): string {
  const image =
    categories.find((c) => c.slug === categorySlug)?.image ?? techImages.get(categorySlug) ?? "product";
  return `/placeholders/${image}.svg`;
}

export async function seedProductImages(prisma: PrismaClient) {
  const techImages = techCatalog().imageFor;
  const products = await prisma.product.findMany({
    select: {
      id: true,
      slug: true,
      name: true,
      category: { select: { slug: true, parent: { select: { slug: true } } } },
      images: { orderBy: { sortOrder: "asc" }, take: 1, select: { id: true, url: true } },
    },
  });

  let photos = 0;
  let placeholders = 0;
  for (const p of products) {
    const image = p.images[0];
    if (!image || !SEED_OWNED.test(image.url)) continue;

    const parent = p.category.parent?.slug;
    const categorySlug =
      (parent === "dizustu-bilgisayar" || parent === "monitor") && !ROOT_TYPE_EXCEPTIONS.has(p.category.slug)
        ? parent
        : p.category.slug;
    const type = imageTypeFor(p.name, categorySlug);
    const pool = type ? IMAGE_SELECTION[type] : undefined;
    if (!pool?.length) {
      // A photo assigned by an earlier selection goes back to the category drawing.
      const fallback = placeholderUrl(p.category.slug, techImages);
      if (image.url.startsWith("/products/")) {
        await prisma.productImage.update({
          where: { id: image.id },
          data: { url: fallback, isPlaceholder: true },
        });
      }
      placeholders++;
      continue;
    }

    const file = pool[hash(p.slug) % pool.length]!;
    const url = `/products/${file}.webp`;
    if (image.url !== url) {
      await prisma.productImage.update({
        where: { id: image.id },
        data: { url, alt: `${p.name} (temsilî görsel)`, isPlaceholder: true },
      });
    }
    photos++;
  }
  return { photos, placeholders };
}
