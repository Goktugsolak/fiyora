/** Maps a Better Auth client error to an i18n key without exposing server details. */
export function authErrorKey(
  error: { status?: number; code?: string } | null | undefined,
  fallback: string,
): string {
  if (!error) return fallback;
  if (error.status === 429) return "auth.login.rateLimited";
  if (error.status === 403) return "auth.login.blocked";
  return fallback;
}
