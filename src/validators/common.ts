import { z } from "zod";

// Error messages are i18n keys under `validation.*` (messages/tr.json), so the same schema
// runs on client and server and the UI translates the key.

export const trimmed = (min: number, max: number) =>
  z
    .string({ error: "validation.required" })
    .trim()
    .min(min, min <= 1 ? "validation.required" : "validation.tooShort")
    .max(max, "validation.tooLong");

export const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "validation.tooLong")
    .transform((v) => (v === "" ? undefined : v))
    .optional();

/** Turkish mobile number; stored normalized as +905XXXXXXXXX. */
export const trPhone = z
  .string({ error: "validation.required" })
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => /^(\+90|0090|90|0)?5\d{9}$/.test(v), "validation.phone")
  .transform((v) => `+90${v.slice(-10)}`);

export const email = z
  .string({ error: "validation.required" })
  .trim()
  .toLowerCase()
  .pipe(z.email("validation.email").max(254, "validation.tooLong"));

export const entityId = z.string().min(1).max(64);

export function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const { fieldErrors } = z.flattenError(error);
  const out: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages) && messages.length > 0) out[key] = messages as string[];
  }
  return out;
}
