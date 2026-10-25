import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getServerEnv } from "@/server/env";

/**
 * Session time zone is pinned to UTC (ADR-031): adapter-pg sends and reads timestamps without their
 * offset, so with a non-UTC server default (e.g. Europe/Istanbul) every value written by Prisma was
 * shifted and day boundaries in SQL (reports) were wrong between 00:00 and 03:00 Istanbul time.
 */
export const PG_SESSION_OPTIONS = "-c TimeZone=UTC";

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: getServerEnv().DATABASE_URL,
    options: PG_SESSION_OPTIONS,
  });
  return new PrismaClient({ adapter });
}

// Reuse one client across hot reloads in development.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Returns the shared Prisma client, creating it on first use.
 * Lazy so that importing a service never requires DATABASE_URL (e.g. during `next build`).
 */
export function getDb(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}
