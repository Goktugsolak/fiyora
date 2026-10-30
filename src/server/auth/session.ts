import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth/auth";
import { isRole, type Actor } from "@/server/auth/permissions";
import { safeRedirectPath } from "@/lib/safe-redirect";

export type CurrentUser = Actor & { name: string; email: string; isGuest: boolean };

/**
 * Resolves the signed-in user for this request (deduplicated per request with React `cache`).
 * Deliberately not `use cache: private`: a role change or ban must apply immediately.
 * Must be called inside a <Suspense> boundary (it reads request headers).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;

  const { id, name, email, role, banned, isAnonymous } = session.user;
  if (banned === true || !isRole(role)) return null;
  // A guest can only ever be a customer (ADR-036).
  const isGuest = isAnonymous === true;
  if (isGuest && role !== "CUSTOMER") return null;
  return { userId: id, role, name, email, isGuest };
});

export async function getActor(): Promise<Actor | null> {
  const user = await getCurrentUser();
  return user ? { userId: user.userId, role: user.role, isGuest: user.isGuest } : null;
}

/**
 * For pages: redirects to /login (preserving the return path) when nobody is signed in. Guests
 * (ADR-036) are let through only where `allowGuest` is set (cart, checkout, their orders).
 */
export async function requireUserOrRedirect(
  returnTo: string,
  { allowGuest = false }: { allowGuest?: boolean } = {},
): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || (user.isGuest && !allowGuest)) {
    redirect(`/login?next=${encodeURIComponent(safeRedirectPath(returnTo))}`);
  }
  return user;
}
