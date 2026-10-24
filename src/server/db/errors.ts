import { ConflictError } from "@/server/errors";

/** Prisma's unique-constraint violation code. */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/** Runs `fn`, turning a unique-constraint violation into a ConflictError with the given i18n key. */
export async function withUniqueConflict<T>(messageKey: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError(messageKey);
    throw error;
  }
}
