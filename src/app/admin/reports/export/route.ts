import { getActor } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { buildReportCsv } from "@/server/services/reports";
import { parseReportRange, reportKindSchema } from "@/validators/reports";

// GET /admin/reports/export?kind=orders&from=YYYY-MM-DD&to=YYYY-MM-DD → CSV download.
// Authorization is enforced in buildReportCsv (requireAdmin); proxy.ts only redirects visitors.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = reportKindSchema.safeParse(url.searchParams.get("kind"));
  if (!kind.success) return Response.json({ error: "invalid_kind" }, { status: 400 });
  const range = parseReportRange({ from: url.searchParams.get("from"), to: url.searchParams.get("to") });

  try {
    const { filename, csv } = await buildReportCsv(await getActor(), kind.data, range);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      const status = error.code === "UNAUTHORIZED" ? 401 : error.code === "FORBIDDEN" ? 403 : 400;
      return Response.json({ error: error.messageKey }, { status });
    }
    throw error;
  }
}
