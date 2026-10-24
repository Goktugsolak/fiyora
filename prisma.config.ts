import "dotenv/config";
import { defineConfig } from "prisma/config";

// DATABASE_URL already set in the process (e.g. by scripts/with-test-db.mjs) wins over .env,
// because dotenv never overrides existing variables.
// The URL is optional here so `prisma generate` works on a fresh clone without .env;
// migrate/seed commands fail with Prisma's own error when it is missing.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed/index.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
