import { describe, expect, it } from "vitest";
import { AIProviderHttpError, OpenAICompatibleProvider } from "@/server/ai/openai-compatible";
import { AITransientError } from "@/server/ai/provider";
import { parseAIEnv } from "@/server/env";

type Captured = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

function provider(respond: (captured: Captured) => Response) {
  const calls: Captured[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    const captured = {
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string) as Record<string, unknown>,
    };
    calls.push(captured);
    return respond(captured);
  }) as unknown as typeof fetch;
  const p = new OpenAICompatibleProvider({
    id: "test",
    baseUrl: "https://example.test/v1/",
    apiKey: "test-key",
    model: "test-model",
    reasoningEffort: "low",
    fetch: fakeFetch,
  });
  return { p, calls };
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

function sse(chunks: unknown[]): Response {
  const text = chunks.map((c) => `data: ${typeof c === "string" ? c : JSON.stringify(c)}\n\n`).join("");
  // Split mid-line to exercise buffering across reads.
  const mid = Math.floor(text.length / 2);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      controller.enqueue(enc.encode(text.slice(0, mid)));
      controller.enqueue(enc.encode(text.slice(mid)));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } });
}

const signal = () => new AbortController().signal;

describe("OpenAI-compatible adapter", () => {
  it("structured output: sends json_schema response_format and parses the JSON answer", async () => {
    const { p, calls } = provider(() =>
      json({ choices: [{ message: { content: '```json\n{"category":"telefon"}\n```' } }] }),
    );
    const out = await p.generateStructured({
      system: "sys",
      prompt: "30 bin TL altı telefon",
      schemaName: "search_filters",
      jsonSchema: { type: "object" },
      signal: signal(),
    });
    expect(out).toEqual({ category: "telefon" });
    expect(calls[0]!.url).toBe("https://example.test/v1/chat/completions");
    expect(calls[0]!.headers.authorization).toBe("Bearer test-key");
    expect(calls[0]!.body).toMatchObject({
      model: "test-model",
      reasoning_effort: "low",
      messages: [
        { role: "system", content: "sys" },
        { role: "user", content: "30 bin TL altı telefon" },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "search_filters", schema: { type: "object" }, strict: true },
      },
    });
  });

  it("structured output: unparseable text is returned as-is for the validator to reject", async () => {
    const { p } = provider(() => json({ choices: [{ message: { content: "not json" } }] }));
    await expect(
      p.generateStructured({ system: "", prompt: "", schemaName: "x", jsonSchema: {}, signal: signal() }),
    ).resolves.toBe("not json");
  });

  it("maps 429/5xx to a retryable error and 4xx to a final one, without the response body", async () => {
    const body = { error: { message: "secret echo" } };
    const req = { system: "", prompt: "", schemaName: "x", jsonSchema: {}, signal: signal() };
    for (const status of [429, 500, 503]) {
      const err = await provider(() => json(body, status))
        .p.generateStructured(req)
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AITransientError);
      expect(String((err as Error).message)).not.toContain("secret");
    }
    const final = await provider(() => json(body, 400))
      .p.generateStructured(req)
      .catch((e: unknown) => e);
    expect(final).toBeInstanceOf(AIProviderHttpError);
    expect(final).not.toBeInstanceOf(AITransientError);
  });

  it("chat (non-streaming): tools are sent in function format and tool calls parsed", async () => {
    const { p, calls } = provider(() =>
      json({
        choices: [
          {
            finish_reason: "tool_calls",
            message: {
              content: null,
              tool_calls: [
                {
                  id: "c1",
                  type: "function",
                  function: { name: "search_products", arguments: '{"query":"laptop"}' },
                  extra_content: { google: { thought_signature: "sig" } },
                },
              ],
            },
          },
        ],
      }),
    );
    const turn = await p.chat({
      system: "sys",
      messages: [{ role: "user", content: "laptop" }],
      tools: [{ name: "search_products", description: "d", inputSchema: { type: "object" } }],
      signal: signal(),
    });
    expect(calls[0]!.body.tools).toEqual([
      {
        type: "function",
        function: { name: "search_products", description: "d", parameters: { type: "object" } },
      },
    ]);
    expect(calls[0]!.body.stream).toBeUndefined();
    expect(turn).toEqual({
      text: "",
      stopReason: "tool_use",
      toolCalls: [
        {
          id: "c1",
          name: "search_products",
          input: { query: "laptop" },
          providerData: { extra_content: { google: { thought_signature: "sig" } } },
        },
      ],
    });
  });

  it("chat history: tool calls (with provider data) and tool results use the wire format", async () => {
    const { p, calls } = provider(() =>
      json({ choices: [{ finish_reason: "stop", message: { content: "ok" } }] }),
    );
    await p.chat({
      system: "sys",
      messages: [
        { role: "user", content: "q" },
        {
          role: "assistant",
          content: "",
          toolCalls: [
            {
              id: "c1",
              name: "get_stock_status",
              input: { slug: "x" },
              providerData: { extra_content: { a: 1 } },
            },
          ],
        },
        { role: "tool", toolCallId: "c1", name: "get_stock_status", content: '{"inStock":true}' },
      ],
      tools: [],
      signal: signal(),
    });
    expect(calls[0]!.body.tools).toBeUndefined();
    expect(calls[0]!.body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "q" },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          {
            extra_content: { a: 1 },
            id: "c1",
            type: "function",
            function: { name: "get_stock_status", arguments: '{"slug":"x"}' },
          },
        ],
      },
      { role: "tool", tool_call_id: "c1", content: '{"inStock":true}' },
    ]);
  });

  it("chat (streaming): text deltas are forwarded and split tool call chunks are joined", async () => {
    const { p, calls } = provider(() =>
      sse([
        { choices: [{ delta: { content: "Merhaba" } }] },
        { choices: [{ delta: { content: ", bakıyorum." } }] },
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  { index: 0, id: "c9", type: "function", function: { name: "search_", arguments: '{"que' } },
                ],
              },
            },
          ],
        },
        {
          choices: [
            { delta: { tool_calls: [{ index: 0, function: { name: "products", arguments: 'ry":"tv"}' } }] } },
          ],
        },
        { choices: [{ delta: {}, finish_reason: "tool_calls" }] },
        "[DONE]",
      ]),
    );
    const deltas: string[] = [];
    const turn = await p.chat({
      system: "",
      messages: [{ role: "user", content: "tv" }],
      tools: [],
      signal: signal(),
      onTextDelta: (d) => deltas.push(d),
    });
    expect(calls[0]!.body.stream).toBe(true);
    expect(deltas).toEqual(["Merhaba", ", bakıyorum."]);
    expect(turn).toEqual({
      text: "Merhaba, bakıyorum.",
      stopReason: "tool_use",
      toolCalls: [{ id: "c9", name: "search_products", input: { query: "tv" }, providerData: undefined }],
    });
  });

  it("chat (streaming): a length cut-off is reported as max_tokens", async () => {
    const { p } = provider(() =>
      sse([
        { choices: [{ delta: { content: "uzun" } }] },
        { choices: [{ delta: {}, finish_reason: "length" }] },
      ]),
    );
    const turn = await p.chat({
      system: "",
      messages: [],
      tools: [],
      signal: signal(),
      onTextDelta: () => {},
    });
    expect(turn).toMatchObject({ text: "uzun", stopReason: "max_tokens", toolCalls: [] });
  });
});

describe("OpenAI-compatible adapter: provider quirks", () => {
  it("streaming: complete tool calls without index (Gemini) stay separate", async () => {
    const call = (id: string, name: string) => ({
      id,
      type: "function",
      function: { name, arguments: "{}" },
      extra_content: { google: { thought_signature: id } },
    });
    const { p } = provider(() =>
      sse([
        { choices: [{ delta: { tool_calls: [call("a", "search_products")] } }] },
        { choices: [{ delta: { tool_calls: [call("b", "get_stock_status")] } }] },
        { choices: [{ delta: {}, finish_reason: "stop" }] },
      ]),
    );
    const turn = await p.chat({
      system: "",
      messages: [],
      tools: [],
      signal: signal(),
      onTextDelta: () => {},
    });
    expect(turn.toolCalls.map((c) => [c.id, c.name, c.providerData])).toEqual([
      ["a", "search_products", { extra_content: { google: { thought_signature: "a" } } }],
      ["b", "get_stock_status", { extra_content: { google: { thought_signature: "b" } } }],
    ]);
  });

  it("keeps only the provider status code from an error body", async () => {
    const body = [{ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "quota for <prompt text>" } }];
    const err = await provider(() => json(body, 429))
      .p.generateStructured({ system: "", prompt: "", schemaName: "x", jsonSchema: {}, signal: signal() })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AITransientError);
    const cause = (err as Error).cause as AIProviderHttpError;
    expect(cause.providerStatus).toBe("RESOURCE_EXHAUSTED");
    expect(cause.message).toBe("AI provider HTTP 429 RESOURCE_EXHAUSTED");
  });
});

describe("AI env: gemini", () => {
  it("accepts gemini with a model and key", () => {
    expect(parseAIEnv({ AI_PROVIDER: "gemini", AI_MODEL: "m", AI_API_KEY: "k" })).toMatchObject({
      AI_PROVIDER: "gemini",
      AI_MODEL: "m",
    });
  });
});
