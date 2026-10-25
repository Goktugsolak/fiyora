import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Optimistic redirect only: checks that a session cookie exists, not that it is valid.
// Real authentication/authorization happens in pages and services (docs/DECISIONS.md ADR-004).
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/profile/:path*",
    "/addresses/:path*",
    "/favorites/:path*",
    "/orders/:path*",
    "/cart/:path*",
    "/checkout/:path*",
    "/admin/:path*",
    "/seller/:path*",
  ],
};
