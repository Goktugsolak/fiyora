import { z } from "zod";

// Server-side environment. Never import this from client components.
// Grouped by concern so a missing auth secret does not break DB-only code paths (health, seed).
// AI variables are optional: the app must run without them (docs/DECISIONS.md ADR-012).
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string({ error: "DATABASE_URL tanımlı değil (.env dosyasını kontrol edin)" })
    .min(1, "DATABASE_URL boş olamaz")
    .refine((v) => v.startsWith("postgresql://") || v.startsWith("postgres://"), {
      message: "DATABASE_URL bir PostgreSQL bağlantı adresi olmalı",
    }),
});

const authEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Required explicitly: Better Auth would otherwise fall back to a public default secret in development.
  BETTER_AUTH_SECRET: z
    .string({ error: "BETTER_AUTH_SECRET tanımlı değil (.env dosyasını kontrol edin)" })
    .min(32, "BETTER_AUTH_SECRET en az 32 karakter olmalı"),
  BETTER_AUTH_URL: z.url("BETTER_AUTH_URL geçerli bir URL olmalı").default("http://localhost:3000"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;

function parseWith<S extends z.ZodType>(schema: S, source: Record<string, string | undefined>): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Only variable names and messages are reported, never values.
    const issues = result.error.issues
      .map((i) => `- ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Geçersiz ortam değişkenleri:\n${issues}`);
  }
  return result.data;
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  return parseWith(serverEnvSchema, source);
}

export function parseAuthEnv(source: Record<string, string | undefined>): AuthEnv {
  return parseWith(authEnvSchema, source);
}

let cachedServer: ServerEnv | undefined;
let cachedAuth: AuthEnv | undefined;

export function getServerEnv(): ServerEnv {
  cachedServer ??= parseServerEnv(process.env);
  return cachedServer;
}

export function getAuthEnv(): AuthEnv {
  cachedAuth ??= parseAuthEnv(process.env);
  return cachedAuth;
}
