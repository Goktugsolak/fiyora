import { connection } from "next/server";
import { checkHealth } from "@/server/services/health";

export async function GET() {
  // Always evaluate at request time; a prerendered health check would be meaningless.
  await connection();
  const report = await checkHealth();
  return Response.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
