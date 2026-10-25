import { z } from "zod";
import { priceText } from "./catalog";
import { optionalTrimmed } from "./common";

// Reasons a person may choose. SALE / ORDER_CANCELLED are written only by orders, INITIAL only on creation.
export const MANUAL_STOCK_REASONS = ["RESTOCK", "MANUAL_ADJUSTMENT", "CORRECTION", "RETURN"] as const;
export type ManualStockReason = (typeof MANUAL_STOCK_REASONS)[number];

export const MAX_STOCK_DELTA = 100_000;

export const stockAdjustSchema = z
  .object({
    delta: z.coerce
      .number({ error: "validation.number" })
      .int("validation.integer")
      .min(-MAX_STOCK_DELTA, "validation.min")
      .max(MAX_STOCK_DELTA, "validation.max")
      .refine((v) => v !== 0, "validation.deltaNonZero"),
    reason: z.enum(MANUAL_STOCK_REASONS, { error: "validation.required" }),
    note: optionalTrimmed(200),
  })
  .refine((d) => !(d.reason === "RESTOCK" || d.reason === "RETURN") || d.delta > 0, {
    path: ["delta"],
    message: "validation.deltaMustBePositive",
  });

export const lowStockThresholdSchema = z.object({
  threshold: z.coerce
    .number({ error: "validation.number" })
    .int("validation.integer")
    .min(0, "validation.min")
    .max(10_000, "validation.max"),
});

export const priceChangeSchema = z.object({ price: priceText });

export const priceRangeSchema = z.coerce
  .number()
  .refine((v): v is 30 | 90 | 180 | 365 => [30, 90, 180, 365].includes(v))
  .catch(90);

export const recentPriceChangesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30).catch(30),
});

export type StockAdjustFormValues = z.input<typeof stockAdjustSchema>;
export type StockAdjustInput = z.output<typeof stockAdjustSchema>;
export type PriceChangeFormValues = z.input<typeof priceChangeSchema>;
export type PriceChangeInput = z.output<typeof priceChangeSchema>;
