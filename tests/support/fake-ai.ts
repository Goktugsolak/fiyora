import type { AIProvider, ChatRequest, ChatTurn, StructuredRequest } from "../../src/server/ai/provider";

/** Scripted provider for tests: returns queued answers in order and records every request. */
export class FakeAIProvider implements AIProvider {
  readonly id = "fake";
  readonly enabled = true;
  readonly structuredRequests: StructuredRequest[] = [];
  readonly chatRequests: ChatRequest[] = [];

  constructor(
    private structured: (unknown | Error)[] = [],
    private turns: (ChatTurn | Error)[] = [],
  ) {}

  queueStructured(...answers: (unknown | Error)[]) {
    this.structured.push(...answers);
    return this;
  }

  queueTurns(...turns: (ChatTurn | Error)[]) {
    this.turns.push(...turns);
    return this;
  }

  async generateStructured(req: StructuredRequest): Promise<unknown> {
    this.structuredRequests.push(req);
    const next = this.structured.shift();
    if (next === undefined) throw new Error("FakeAIProvider: no structured answer queued");
    if (next instanceof Error) throw next;
    return next;
  }

  async chat(req: ChatRequest): Promise<ChatTurn> {
    // Copy: the assistant keeps appending to the same array.
    this.chatRequests.push({ ...req, messages: [...req.messages] });
    const next = this.turns.shift();
    if (next === undefined) throw new Error("FakeAIProvider: no chat turn queued");
    if (next instanceof Error) throw next;
    return next;
  }
}
