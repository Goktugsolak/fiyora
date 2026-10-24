import { z } from "zod";
import { optionalTrimmed, trimmed, trPhone } from "./common";

export const addressSchema = z.object({
  title: trimmed(1, 40),
  fullName: trimmed(3, 100),
  phone: trPhone,
  city: trimmed(2, 50),
  district: trimmed(2, 50),
  neighborhood: optionalTrimmed(80),
  line: trimmed(10, 250),
  postalCode: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{5}$/.test(v), "validation.postalCode")
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
  isDefault: z.boolean().default(false),
});

export const profileSchema = z.object({
  name: trimmed(2, 80),
  phone: z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : v))
    .pipe(trPhone.optional()),
});

/** Form-level input types (before transforms) for react-hook-form. */
export type AddressFormValues = z.input<typeof addressSchema>;
export type AddressInput = z.output<typeof addressSchema>;
export type ProfileFormValues = z.input<typeof profileSchema>;
export type ProfileInput = z.output<typeof profileSchema>;
