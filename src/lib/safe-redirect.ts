/**
 * Returns `candidate` only if it is a same-origin relative path; otherwise `fallback`.
 * Prevents open redirects via `?next=https://evil.example` or `//evil.example`.
 */
export function safeRedirectPath(candidate: string | null | undefined, fallback = "/"): string {
  if (!candidate) return fallback;
  if (!candidate.startsWith("/")) return fallback;
  // Protocol-relative (`//host`) and backslash tricks (`/\host`) are treated as external by browsers.
  if (candidate.startsWith("//") || candidate.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(candidate)) return fallback;
  try {
    const url = new URL(candidate, "http://local.invalid");
    if (url.origin !== "http://local.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
