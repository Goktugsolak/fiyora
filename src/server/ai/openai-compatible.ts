import "server-only";
import {
  AITransientError,
  type AIMessage,
  type AIProvider,
  type ChatRequest,
  type ChatTurn,
  type StructuredRequest,
  type ToolCall,
} from "./provider";

// Adapter for OpenAI-compatible Chat Completions endpoints (ADR-026). Gemini is used through its
// OpenAI compatibility layer (https://ai.google.dev/gemini-api/docs/openai). Plain fetch, no SDK.
// Errors never include the request body or the key; callAI logs only the error name.

export type OpenAICompatibleOptions = {
  id: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Sent as `reasoning_effort` when set (Gemini maps it to its thinking level). */
  reasoningEffort?: "minimal" | "low" | "medium" | "high";
  /** Injected by tests. */
  fetch?: typeof fetch;
};

type WireToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  [extra: string]: unknown;
};

type WireMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: WireToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type Choice = {
  message?: { content?: string | null; tool_calls?: WireToolCall[] };
  delta?: { content?: string | null; tool_calls?: (Partial<WireToolCall> & { index?: number })[] };
  finish_reason?: string | null;
};

/** HTTP status → error class: 408/429/5xx are worth one retry, everything else is final. */
export class AIProviderHttpError extends Error {
  /** Provider status code such as RESOURCE_EXHAUSTED (no request content, safe to log). */
  constructor(
    readonly status: number,
    readonly providerStatus?: string,
  ) {
    super(`AI provider HTTP ${status}${providerStatus ? ` ${providerStatus}` : ""}`);
    this.name = "AIProviderHttpError";
  }
}

async function providerStatusOf(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as unknown;
    const err = (Array.isArray(body) ? body[0] : body) as { error?: { status?: unknown } } | undefined;
    const status = err?.error?.status;
    return typeof status === "string" && /^[A-Z_]{1,40}$/.test(status) ? status : undefined;
  } catch {
    return undefined;
  }
}

function toWire(messages: AIMessage[]): WireMessage[] {
  return messages.map((m): WireMessage => {
    if (m.role === "tool") return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
    if (m.role === "user") return { role: "user", content: m.content };
    if (!m.toolCalls?.length) return { role: "assistant", content: m.content };
    return {
      role: "assistant",
      content: m.content || null,
      // Provider-specific fields (e.g. Gemini thought signatures) are sent back unchanged.
      tool_calls: m.toolCalls.map((c) => ({
        ...(c.providerData as Record<string, unknown> | undefined),
        id: c.id,
        type: "function",
        function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) },
      })),
    };
  });
}

function fromWire(call: WireToolCall, index: number): ToolCall {
  const { id, type: _type, function: fn, index: _index, ...providerData } = call;
  let input: unknown = {};
  try {
    input = fn.arguments ? JSON.parse(fn.arguments) : {};
  } catch {
    // Invalid JSON arguments reach the tool runner as-is and fail its Zod validation.
    input = fn.arguments;
  }
  return {
    id: id || `call_${index}`,
    name: fn.name,
    input,
    providerData: Object.keys(providerData).length ? providerData : undefined,
  };
}

function stopReason(finish: string | null | undefined, toolCalls: ToolCall[]): ChatTurn["stopReason"] {
  if (toolCalls.length) return "tool_use";
  return finish === "length" ? "max_tokens" : "end";
}

export class OpenAICompatibleProvider implements AIProvider {
  readonly enabled = true;
  readonly id: string;
  readonly #opts: OpenAICompatibleOptions;

  constructor(opts: OpenAICompatibleOptions) {
    this.id = opts.id;
    this.#opts = opts;
  }

  async #post(body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
    const { baseUrl, apiKey, model, reasoningEffort } = this.#opts;
    const doFetch = this.#opts.fetch ?? fetch;
    let res: Response;
    try {
      res = await doFetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
          ...body,
        }),
        signal,
      });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new AITransientError("AI provider network error", { cause: error });
    }
    if (!res.ok) {
      // The response body may echo the request; only the provider's status code is kept.
      const err = new AIProviderHttpError(res.status, await providerStatusOf(res));
      if (res.status === 408 || res.status === 429 || res.status >= 500) {
        throw new AITransientError(err.message, { cause: err });
      }
      throw err;
    }
    return res;
  }

  async generateStructured(req: StructuredRequest): Promise<unknown> {
    const res = await this.#post(
      {
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.prompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: req.schemaName, schema: req.jsonSchema, strict: true },
        },
      },
      req.signal,
    );
    const data = (await res.json()) as { choices?: Choice[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;
    // Some models wrap JSON in a Markdown fence despite response_format.
    const json = content
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    try {
      return JSON.parse(json) as unknown;
    } catch {
      // Unparseable output is handed to the Zod validator, which rejects it.
      return content;
    }
  }

  async chat(req: ChatRequest): Promise<ChatTurn> {
    const body: Record<string, unknown> = {
      messages: [{ role: "system", content: req.system }, ...toWire(req.messages)],
      ...(req.tools.length
        ? {
            tools: req.tools.map((t) => ({
              type: "function",
              function: { name: t.name, description: t.description, parameters: t.inputSchema },
            })),
          }
        : {}),
    };
    if (!req.onTextDelta) {
      const res = await this.#post(body, req.signal);
      const data = (await res.json()) as { choices?: Choice[] };
      const choice = data.choices?.[0];
      const toolCalls = (choice?.message?.tool_calls ?? []).map(fromWire);
      return {
        text: choice?.message?.content ?? "",
        toolCalls,
        stopReason: stopReason(choice?.finish_reason, toolCalls),
      };
    }
    const res = await this.#post({ ...body, stream: true }, req.signal);
    return this.#readStream(res, req.onTextDelta);
  }

  /** Reads a Server-Sent Events stream of chat completion chunks. */
  async #readStream(res: Response, onTextDelta: (delta: string) => void): Promise<ChatTurn> {
    if (!res.body) throw new AITransientError("AI provider returned no body");
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let text = "";
    let finish: string | null | undefined;
    const partial = new Map<number, WireToolCall>();

    const handle = (payload: string) => {
      if (payload === "[DONE]") return;
      const chunk = JSON.parse(payload) as { choices?: Choice[] };
      const choice = chunk.choices?.[0];
      if (!choice) return;
      if (choice.finish_reason) finish = choice.finish_reason;
      const delta = choice.delta;
      if (delta?.content) {
        text += delta.content;
        onTextDelta(delta.content);
      }
      for (const d of delta?.tool_calls ?? []) {
        // Gemini sends each call complete and without `index`; a new id then means a new call.
        const last = partial.size - 1;
        const index =
          d.index ??
          (last < 0 || (d.id && partial.get(last)?.id && partial.get(last)?.id !== d.id) ? last + 1 : last);
        const { function: fn, index: _index, ...rest } = d;
        const current = partial.get(index) ?? {
          id: "",
          type: "function",
          function: { name: "", arguments: "" },
        };
        partial.set(index, {
          ...current,
          ...rest,
          id: d.id || current.id,
          type: "function",
          function: {
            name: current.function.name + (fn?.name ?? ""),
            arguments: current.function.arguments + (fn?.arguments ?? ""),
          },
        });
      }
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (value) buffer += value;
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : (lines.pop() ?? "");
      for (const line of lines) {
        if (line.startsWith("data:")) handle(line.slice(5).trim());
      }
      if (done) break;
    }

    const toolCalls = [...partial.entries()]
      .sort(([a], [b]) => a - b)
      .map(([index, call]) => fromWire(call, index));
    return { text, toolCalls, stopReason: stopReason(finish, toolCalls) };
  }
}
