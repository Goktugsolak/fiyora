import { z } from "zod";
import { isValidSlug } from "@/lib/slug";
import { email, optionalTrimmed, trimmed } from "./common";

// Shared by admin forms (client) and catalog services (server). Messages are i18n keys.

const optionalSlug = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || isValidSlug(v), "validation.slug")
  .transform((v) => (v === "" ? undefined : v))
  .optional();

const optionalId = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();

const requiredId = z.string({ error: "validation.required" }).trim().min(1, "validation.required").max(64);

/** Decimal money as text ("35999,90" or "35999.90"); converted with src/lib/money.ts on the server. */
export const priceText = z
  .string({ error: "validation.required" })
  .trim()
  .transform((v) => v.replace(",", "."))
  .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(v), "validation.price")
  .refine((v) => Number(v) > 0, "validation.pricePositive");

const intFromInput = (min: number, max: number) =>
  z.coerce
    .number({ error: "validation.number" })
    .int("validation.integer")
    .min(min, "validation.min")
    .max(max, "validation.max");

export const categorySchema = z.object({
  name: trimmed(2, 80),
  slug: optionalSlug,
  parentId: optionalId,
  sortOrder: intFromInput(0, 10_000).default(0),
  isActive: z.boolean().default(true),
});

export const brandSchema = z.object({
  name: trimmed(1, 80),
  slug: optionalSlug,
  isActive: z.boolean().default(true),
});

export const PRODUCT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;

export const productSchema = z.object({
  name: trimmed(3, 160),
  slug: optionalSlug,
  description: z.string().trim().max(5000, "validation.tooLong").default(""),
  categoryId: requiredId,
  brandId: requiredId,
  status: z.enum(PRODUCT_STATUSES).default("DRAFT"),
  warrantyMonths: z
    .union([z.literal(""), intFromInput(0, 240)])
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
});

const sku = z
  .string({ error: "validation.required" })
  .trim()
  .toUpperCase()
  .min(3, "validation.tooShort")
  .max(64, "validation.tooLong")
  .regex(/^[A-Z0-9][A-Z0-9-_.]*$/, "validation.sku");

/** Creating a product also creates its default variant. */
export const productCreateSchema = productSchema.extend({
  defaultVariantSku: sku,
  defaultVariantName: trimmed(1, 120).default("Standart"),
});

export const variantSchema = z.object({
  sku,
  name: trimmed(1, 120),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

/** Raw attribute inputs; typed per attribute definition inside the service. */
export const attributeValuesSchema = z.object({
  values: z
    .array(
      z.object({
        attributeId: requiredId,
        value: z.union([z.string().max(200, "validation.tooLong"), z.number(), z.boolean()]),
      }),
    )
    .max(100),
});

export const imageSchema = z.object({
  url: z
    .string({ error: "validation.required" })
    .trim()
    .max(500, "validation.tooLong")
    .refine((v) => v.startsWith("/placeholders/") || /^https:\/\/[^\s]+$/.test(v), "validation.imageUrl"),
  alt: trimmed(2, 160),
  isPlaceholder: z.boolean().default(true),
});

/** Seller photo upload: the file itself is validated by decoding it (server/images/process.ts). */
export const sellerImageSchema = z.object({
  alt: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    trimmed(2, 160).optional(),
  ),
});

export const SELLER_STATUSES = ["ACTIVE", "SUSPENDED"] as const;

export const sellerSchema = z.object({
  name: trimmed(2, 120),
  slug: optionalSlug,
  contactEmail: email,
  taxNumber: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10,11}$/.test(v), "validation.taxNumber")
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
  status: z.enum(SELLER_STATUSES).default("ACTIVE"),
});

export const sellerMemberSchema = z.object({ email });

export const LISTING_STATUSES = ["ACTIVE", "PAUSED", "ARCHIVED"] as const;

export const listingCreateSchema = z.object({
  variantId: requiredId,
  price: priceText,
  initialStock: intFromInput(0, 1_000_000),
  sellerSku: optionalTrimmed(64),
  status: z.enum(LISTING_STATUSES).default("ACTIVE"),
});

export const listingStatusSchema = z.object({ status: z.enum(LISTING_STATUSES) });

export const ADMIN_PRODUCT_SORTS = ["updated_desc", "name_asc", "name_desc", "created_desc"] as const;
export const MAX_PAGE_SIZE = 48;

/** Query-string driven list filters; every value is validated before reaching SQL. */
export const adminProductQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  categoryId: optionalId.catch(undefined),
  brandId: optionalId.catch(undefined),
  status: z.enum(PRODUCT_STATUSES).optional().catch(undefined),
  sort: z.enum(ADMIN_PRODUCT_SORTS).default("updated_desc").catch("updated_desc"),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20).catch(20),
});

export type CategoryFormValues = z.input<typeof categorySchema>;
export type CategoryInput = z.output<typeof categorySchema>;
export type BrandFormValues = z.input<typeof brandSchema>;
export type BrandInput = z.output<typeof brandSchema>;
export type ProductFormValues = z.input<typeof productSchema>;
export type ProductInput = z.output<typeof productSchema>;
export type ProductCreateFormValues = z.input<typeof productCreateSchema>;
export type ProductCreateInput = z.output<typeof productCreateSchema>;
export type VariantFormValues = z.input<typeof variantSchema>;
export type VariantInput = z.output<typeof variantSchema>;
export type ImageFormValues = z.input<typeof imageSchema>;
export type SellerImageFormValues = { alt?: string };
export type SellerFormValues = z.input<typeof sellerSchema>;
export type SellerInput = z.output<typeof sellerSchema>;
export type ListingCreateFormValues = z.input<typeof listingCreateSchema>;
export type ListingCreateInput = z.output<typeof listingCreateSchema>;
export type AdminProductQuery = z.output<typeof adminProductQuerySchema>;
