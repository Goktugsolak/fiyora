import "server-only";
import { ZodError } from "zod";
import { AppError, ValidationError, type AppErrorCode } from "@/server/errors";
import { toFieldErrors } from "@/validators/common";

/** Serializable result returned by every Server Action. `messageKey` is under `errors.*`. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: AppErrorCode | "INTERNAL";
      messageKey: string;
      fieldErrors?: Record<string, string[]>;
    };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

/** Maps service errors to a safe result; unknown errors never leak details to the client. */
export function toActionError(error: unknown, context: string): ActionResult<never> {
  if (error instanceof ValidationError) {
    return { ok: false, code: error.code, messageKey: error.messageKey, fieldErrors: error.fieldErrors };
  }
  if (error instanceof ZodError) {
    return { ok: false, code: "VALIDATION", messageKey: "validation", fieldErrors: toFieldErrors(error) };
  }
  if (error instanceof AppError) {
    return { ok: false, code: error.code, messageKey: error.messageKey };
  }
  console.error(`[action:${context}] unexpected error:`, error instanceof Error ? error.name : "unknown");
  return { ok: false, code: "INTERNAL", messageKey: "internal" };
}
