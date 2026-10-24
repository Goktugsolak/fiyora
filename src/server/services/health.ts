import "server-only";
import { getDb } from "@/server/db/client";

export type HealthReport = {
  status: "ok" | "degraded";
  checks: { database: "ok" | "unavailable" };
  timestamp: string;
};

export async function checkHealth(): Promise<HealthReport> {
  let database: HealthReport["checks"]["database"] = "ok";
  try {
    await getDb().$queryRaw`SELECT 1`;
  } catch (error) {
    database = "unavailable";
    // Log server-side only; the response must not leak connection details.
    console.error("[health] database check failed:", error instanceof Error ? error.name : "unknown");
  }
  return {
    status: database === "ok" ? "ok" : "degraded",
    checks: { database },
    timestamp: new Date().toISOString(),
  };
}
