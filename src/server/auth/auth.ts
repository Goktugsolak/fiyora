import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { anonymous } from "better-auth/plugins/anonymous";
import { getDb } from "@/server/db/client";
import { getAuthEnv } from "@/server/env";
import { takeToken, type RateLimitOptions } from "@/server/rate-limit";
import { transferGuestData } from "@/server/services/guest";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Per-account limits on top of Better Auth's per-IP limits. The client address comes from
 * X-Forwarded-For, which a client can set itself when no trusted proxy overwrites it, so the IP
 * limit alone can be bypassed by rotating the header. Keyed by the normalized e-mail instead.
 * Trade-off: someone hammering an address can delay its owner's sign-in for about a minute.
 */
const ACCOUNT_LIMITS: Record<string, RateLimitOptions> = {
  "/sign-in/email": { capacity: 10, refillPerMinute: 10 },
  "/request-password-reset": { capacity: 3, refillPerMinute: 3 },
};

const accountRateLimit = createAuthMiddleware(async (ctx) => {
  const limit = ACCOUNT_LIMITS[ctx.path];
  const email: unknown = ctx.body?.email;
  if (!limit || typeof email !== "string") return;
  if (!takeToken(`auth:${ctx.path}:${email.trim().toLowerCase()}`, limit)) {
    throw new APIError("TOO_MANY_REQUESTS", { code: "ACCOUNT_RATE_LIMITED", message: "Çok fazla deneme." });
  }
});

function createAuth() {
  const env = getAuthEnv();
  const db = getDb();

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [env.BETTER_AUTH_URL],
    database: prismaAdapter(db, { provider: "postgresql" }),
    telemetry: { enabled: false },
    // Explicit: Better Auth turns the origin check OFF by default when NODE_ENV=test, which would
    // make integration tests exercise a weaker configuration than development/production.
    advanced: { disableOriginCheck: false, disableCSRFCheck: false },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 30,
      // No e-mail provider in the MVP (docs/SECURITY.md §4): in development the link is written to
      // the server console; in production the flow refuses instead of pretending to send mail.
      sendResetPassword: async ({ user, url }) => {
        if (env.NODE_ENV === "production") {
          throw new APIError("NOT_IMPLEMENTED", { message: "E-posta sağlayıcısı yapılandırılmadı." });
        }
        console.info(`[auth][dev] Parola sıfırlama bağlantısı (${user.email}): ${url}`);
      },
    },

    user: {
      additionalFields: {
        // Server-assigned only: `input: false` makes Better Auth reject these in sign-up bodies.
        role: { type: "string", input: false, defaultValue: "CUSTOMER", required: false },
        banned: { type: "boolean", input: false, defaultValue: false, required: false },
        phone: { type: "string", input: false, required: false },
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // No cookie cache: role changes and bans must take effect on the next request.
      cookieCache: { enabled: false },
    },

    // Profile and account changes go through our own services (userService), not these endpoints.
    disabledPaths: ["/update-user", "/change-email", "/delete-user"],

    rateLimit: {
      enabled: true,
      // Single local process in the MVP; switch to "database" or Redis when scaled out.
      storage: "memory",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/reset-password": { window: 60, max: 5 },
        "/sign-in/anonymous": { window: 60, max: 10 },
      },
    },

    hooks: { before: accountRateLimit },

    plugins: [
      // Guest checkout (ADR-036): "Sepete ekle" without an account starts an anonymous session.
      // On sign-up/sign-in the guest's orders and cart move to the account; the guest row stays
      // because the append-only audit and stock ledgers reference it.
      anonymous({
        emailDomainName: "misafir.invalid",
        generateName: () => "Misafir",
        disableDeleteAnonymousUser: true,
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await transferGuestData(anonymousUser.user.id, newUser.user.id);
        },
      }),
    ],

    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await db.user.findUnique({
              where: { id: session.userId },
              select: { banned: true },
            });
            if (!user || user.banned) {
              // The code lets the login form tell a blocked account apart from other 403s (origin check).
              throw new APIError("FORBIDDEN", {
                code: "ACCOUNT_BANNED",
                message: "Hesap erişime kapatılmış.",
              });
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { auth?: Auth };

/** Lazily created so importing auth code never requires secrets at build time. */
export function getAuth(): Auth {
  globalForAuth.auth ??= createAuth();
  return globalForAuth.auth;
}
