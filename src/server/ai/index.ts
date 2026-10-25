import "server-only";
import { getAIEnv } from "@/server/env";
import { AIUnavailableError } from "@/server/errors";
import { AIProviderHttpError, OpenAICompatibleProvider } from "./openai-compatible";
import { AITransientError, type AIProvider } from "./provider";

// Provider selection (ADR-012, ADR-026). "gemini" uses Google's OpenAI-compatible endpoint; the model
// id and key always come from .env, nothing is assumed here. A provider without a key or model runs
// as disabled so the app keeps working.

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

export class DisabledAIProvider implements AIProvider {
  readonly id = "disabled";
  readonly enabled = false;
  async generateStructured(): Promise<never> {
    throw new AIUnavailableError("aiNotConfigured");
  }
  async chat(): Promise<never> {
    throw new AIUnavailableError("aiNotConfigured");
  }
}

let override: AIProvider | null = null;

/** Tests inject a fake provider; pass null to restore the configured one. */
export function setAIProviderForTests(provider: AIProvider | null): void {
  override = provider;
}

let configured: AIProvider | undefined;

function createProvider(): AIProvider {
  const env = getAIEnv();
  switch (env.AI_PROVIDER) {
    case "disabled":
      return new DisabledAIProvider();
    case "gemini":
      if (!env.AI_API_KEY || !env.AI_MODEL) {
        console.warn("[ai] AI_PROVIDER=gemini but AI_API_KEY or AI_MODEL is missing; AI is disabled.");
        return new DisabledAIProvider();
      }
      return new OpenAICompatibleProvider({
        id: "gemini",
        baseUrl: GEMINI_BASE_URL,
        apiKey: env.AI_API_KEY,
        model: env.AI_MODEL,
        // Lower thinking level: shorter latency and fewer tokens on the free tier.
        reasoningEffort: "low",
      });
  }
}

export function getAIProvider(): AIProvider {
  if (override) return override;
  configured ??= createProvider();
  return configured;
}

export function isAIEnabled(): boolean {
  return getAIProvider().enabled;
}

/**
 * Runs one provider call with a timeout and a single retry for transient failures. Every failure
 * becomes AIUnavailableError; details are logged without request content or secrets.
 */
export async function callAI<T>(
  context: string,
  fn: (signal: AbortSignal) => Promise<T>,
  opts: { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? getAIEnv().AI_TIMEOUT_MS;
  const retries = opts.retries ?? 1;
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fn(controller.signal);
    } catch (error) {
      if (error instanceof AIUnavailableError) throw error;
      const transient = error instanceof AITransientError || controller.signal.aborted;
      if (transient && attempt < retries) continue;
      // Name and HTTP/provider status only (e.g. "AIProviderHttpError 429 RESOURCE_EXHAUSTED").
      const http = error instanceof AITransientError ? error.cause : error;
      const detail = http instanceof AIProviderHttpError ? ` ${http.message}` : "";
      console.error(`[ai:${context}] failed:`, `${error instanceof Error ? error.name : "unknown"}${detail}`);
      throw new AIUnavailableError(controller.signal.aborted ? "aiTimeout" : "aiUnavailable", {
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
