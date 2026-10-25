import { assistantRequestSchema, runAssistant, type AssistantEvent } from "@/server/ai/assistant";
import { getActor } from "@/server/auth/session";
import { ASSISTANT_RATE_LIMIT, takeToken } from "@/server/rate-limit";

// POST /api/assistant → NDJSON stream of AssistantEvent. Signed-in users are limited per account,
// visitors per client address. The conversation is not stored.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const actor = await getActor();
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = actor ? `user:${actor.userId}` : `ip:${client}`;
  if (!takeToken(`assistant:${key}`, ASSISTANT_RATE_LIMIT)) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "60" } });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: AssistantEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        await runAssistant(parsed.data, emit);
      } catch (error) {
        console.error("[api:assistant] unexpected error:", error instanceof Error ? error.name : "unknown");
        emit({ type: "notice", messageKey: "assistant.errors.internal" });
        emit({ type: "done" });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
