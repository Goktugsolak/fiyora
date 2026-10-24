import type { z } from "zod";
import { ValidationError } from "@/server/errors";
import { toFieldErrors } from "@/validators/common";

/** Parses untrusted input with a shared schema; failures become ValidationError (field i18n keys). */
export function parseInput<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw);
  if (!result.success) throw new ValidationError(toFieldErrors(result.error));
  return result.data;
}
