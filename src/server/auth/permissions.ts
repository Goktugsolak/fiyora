// Pure authorization helpers (no I/O) so they are trivially unit-testable.
// Services call these; UI checks are convenience only (docs/DECISIONS.md ADR-004).
import { ForbiddenError, UnauthorizedError } from "@/server/errors";

export const ROLES = ["CUSTOMER", "SELLER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export type Actor = {
  userId: string;
  role: Role;
  /** Anonymous guest session (ADR-036); read from the session on the server, never from input. */
  isGuest?: boolean;
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function hasRole(actor: Actor | null | undefined, ...roles: readonly Role[]): boolean {
  return !!actor && roles.includes(actor.role);
}

export function assertAuthenticated(actor: Actor | null | undefined): asserts actor is Actor {
  if (!actor) throw new UnauthorizedError();
}

export function assertRole(
  actor: Actor | null | undefined,
  ...roles: readonly Role[]
): asserts actor is Actor {
  assertAuthenticated(actor);
  if (!roles.includes(actor.role)) throw new ForbiddenError();
}

/** Only admins assign roles; nobody can grant a role through self-service. */
export function canAssignRoles(actor: Actor | null | undefined): boolean {
  return hasRole(actor, "ADMIN");
}
