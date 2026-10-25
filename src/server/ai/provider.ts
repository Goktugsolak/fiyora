import "server-only";

// Provider-independent AI interface (ADR-012). Adapters translate these shapes to a vendor API.
// Nothing here trusts model output: callers validate every result with Zod (SECURITY.md S15).

/** `providerData` carries vendor fields that must be sent back unchanged (e.g. thought signatures). */
export type ToolCall = { id: string; name: string; input: unknown; providerData?: unknown };

export type AIMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string };

/** JSON Schema object handed to the model; the matching Zod schema validates the answer. */
export type JsonSchema = Record<string, unknown>;

export type ToolDefinition = { name: string; description: string; inputSchema: JsonSchema };

export type ChatRequest = {
  system: string;
  messages: AIMessage[];
  tools: ToolDefinition[];
  signal: AbortSignal;
  /** Adapters that support streaming call this with text deltas as they arrive. */
  onTextDelta?: (delta: string) => void;
};

export type ChatTurn = {
  text: string;
  toolCalls: ToolCall[];
  stopReason: "end" | "tool_use" | "max_tokens";
};

export type StructuredRequest = {
  system: string;
  prompt: string;
  /** Short identifier of the expected object, e.g. "search_filters". */
  schemaName: string;
  jsonSchema: JsonSchema;
  signal: AbortSignal;
};

export interface AIProvider {
  /** Provider id for logs/UI ("disabled", or a vendor name once an adapter exists). */
  readonly id: string;
  readonly enabled: boolean;
  /** Returns the parsed JSON the model produced (unvalidated). */
  generateStructured(req: StructuredRequest): Promise<unknown>;
  chat(req: ChatRequest): Promise<ChatTurn>;
}

/** Thrown by adapters for failures worth one retry (timeouts, 429, 5xx). */
export class AITransientError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AITransientError";
  }
}
