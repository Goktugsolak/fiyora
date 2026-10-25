import "server-only";
import { getAIEnv } from "@/server/env";
import { AIUnavailableError } from "@/server/errors";
import { AITransientError, type AIProvider } from "./provider";

// Provider selection (ADR-012). Only "disabled" exists until the user picks a provider and model
// (Phase 8 prerequisite); no vendor, model id or key is assumed here.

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

export function getAIProvider(): AIProvider {
  if (override) return override;
  const env = getAIEnv();
  switch (env.AI_PROVIDER) {
    case "disabled":
      return new DisabledAIProvider();
  }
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
      console.error(`[ai:${context}] failed:`, error instanceof Error ? error.name : "unknown");
      throw new AIUnavailableError(controller.signal.aborted ? "aiTimeout" : "aiUnavailable", {
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
