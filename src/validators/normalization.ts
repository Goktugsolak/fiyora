import { z } from "zod";
import { entityId, optionalTrimmed } from "./common";

export const MAX_RAW_LINES = 50;

/** Pasted raw attributes, one per line ("Ad: Değer"). */
export const rawAttributesSchema = z.object({
  text: z
    .string({ error: "validation.required" })
    .trim()
    .min(1, "validation.required")
    .max(5000, "validation.tooLong")
    .refine(
      (t) => t.split(/\r?\n/).filter((l) => l.trim()).length <= MAX_RAW_LINES,
      "validation.tooManyLines",
    )
    .refine((t) => t.split(/\r?\n/).every((l) => l.length <= 500), "validation.tooLong"),
});

export const NORMALIZATION_STATUSES = ["NEEDS_REVIEW", "AUTO_ACCEPTED", "APPROVED", "REJECTED"] as const;
export type NormalizationStatusValue = (typeof NORMALIZATION_STATUSES)[number];

export const normalizationQuerySchema = z.object({
  status: z.enum(NORMALIZATION_STATUSES).default("NEEDS_REVIEW").catch("NEEDS_REVIEW"),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
});

export const reviewNoteSchema = z.object({ note: optionalTrimmed(200) });

export const rejectSchema = z.object({
  note: z
    .string({ error: "validation.required" })
    .trim()
    .min(1, "validation.required")
    .max(200, "validation.tooLong"),
});

/** Manual correction: the admin picks the attribute and types the value in its canonical unit. */
export const correctionSchema = z.object({
  attributeId: entityId,
  value: z.union([
    z.string().trim().min(1, "validation.required").max(200, "validation.tooLong"),
    z.boolean(),
  ]),
  note: optionalTrimmed(200),
});

export type CorrectionFormValues = z.input<typeof correctionSchema>;
