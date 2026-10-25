/** Maps a Better Auth client error to an i18n key without exposing server details. */
export function authErrorKey(
  error: { status?: number; code?: string } | null | undefined,
  fallback: string,
): string {
  if (!error) return fallback;
  if (error.status === 429) return "auth.login.rateLimited";
  if (error.status === 403) {
    // Only a blocked account is reported as such; other 403s are e.g. Better Auth's origin check
    // (app opened from an address other than BETTER_AUTH_URL).
    return error.code === "ACCOUNT_BANNED" ? "auth.login.blocked" : "auth.login.forbidden";
  }
  return fallback;
}
