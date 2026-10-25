// Application errors thrown by services. Entry points (actions, route handlers) map them to
// user-facing results; unexpected errors become a generic message (docs/ARCHITECTURE.md §5).

export type AppErrorCode =
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INSUFFICIENT_STOCK"
  | "AI_UNAVAILABLE";

export class AppError extends Error {
  readonly code: AppErrorCode;
  /** i18n key under `errors.*` shown to the user. */
  readonly messageKey: string;

  constructor(code: AppErrorCode, messageKey: string, options?: { cause?: unknown }) {
    super(`${code}: ${messageKey}`, options);
    this.name = new.target.name;
    this.code = code;
    this.messageKey = messageKey;
  }
}

export class ValidationError extends AppError {
  readonly fieldErrors: Record<string, string[]>;
  constructor(fieldErrors: Record<string, string[]> = {}, messageKey = "validation") {
    super("VALIDATION", messageKey);
    this.fieldErrors = fieldErrors;
  }
}

export class UnauthorizedError extends AppError {
  constructor(messageKey = "unauthorized") {
    super("UNAUTHORIZED", messageKey);
  }
}

export class ForbiddenError extends AppError {
  constructor(messageKey = "forbidden") {
    super("FORBIDDEN", messageKey);
  }
}

/** Also used for resources owned by someone else, so existence is not revealed (SECURITY.md S1). */
export class NotFoundError extends AppError {
  constructor(messageKey = "notFound") {
    super("NOT_FOUND", messageKey);
  }
}

export class ConflictError extends AppError {
  constructor(messageKey = "conflict") {
    super("CONFLICT", messageKey);
  }
}

/** A stock decrement would make quantity negative (conditional UPDATE affected no row). */
export class InsufficientStockError extends AppError {
  constructor(messageKey = "insufficientStock") {
    super("INSUFFICIENT_STOCK", messageKey);
  }
}

/** The AI provider is not configured, timed out, failed, or returned output that failed validation. */
export class AIUnavailableError extends AppError {
  constructor(messageKey = "aiUnavailable", options?: { cause?: unknown }) {
    super("AI_UNAVAILABLE", messageKey, options);
  }
}
