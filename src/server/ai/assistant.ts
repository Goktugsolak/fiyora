import "server-only";
import { z } from "zod";
import { AIUnavailableError } from "@/server/errors";
import type { ParsedQuery, Understood } from "@/server/normalization/query";
import {
  loadQueryVocabulary,
  toSearchFilters,
  understandQuery,
  type QueryVocabulary,
} from "@/server/services/query-understanding";
import { searchProducts, type SearchResultCard } from "@/server/services/search";
import { toSearchParams } from "@/validators/search";
import { callAI, getAIProvider } from "./index";
import type { AIMessage } from "./provider";
import { runTool, toolDefinitions } from "./tools";

// Shopping assistant (ARCHITECTURE §4.6). With a configured provider the model answers using the
// read-only tools; without one (or when it fails) the last question is answered by the rule-based
// query reader + catalog search, and the UI says so. Conversations are not stored.

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_MESSAGES = 12;
const MAX_TOOL_ROUNDS = 4;
const MAX_CARDS = 8;

export const assistantRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
      }),
    )
    .min(1)
    .max(MAX_MESSAGES)
    .refine((m) => m.at(-1)?.role === "user", "last message must be from the user"),
});
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;

/** Streamed to the client as NDJSON. Texts the UI shows itself are i18n keys (assistant.*). */
export type AssistantEvent =
  | { type: "mode"; mode: "ai" | "rules" }
  | { type: "text_delta"; delta: string }
  | { type: "text"; text: string }
  | { type: "understood"; items: Understood[]; searchHref: string }
  | { type: "products"; items: SearchResultCard[] }
  | { type: "notice"; messageKey: string; values?: Record<string, string | number> }
  | { type: "done" };

const SYSTEM_PROMPT = [
  "Sen SmartMarket adlı demo e-ticaret sitesinin alışveriş asistanısın. Türkçe, kısa ve net yanıt ver.",
  "Ürün, fiyat, stok ve özellik bilgisini YALNIZCA araç sonuçlarından al; araçta olmayan hiçbir ürünü,",
  "fiyatı, indirimi, kampanyayı veya kargo bilgisini uydurma. Bilgi yoksa bunu açıkça söyle.",
  "Fiyatlar Türk lirasıdır ve satıcıların güncel teklifleridir. Sipariş verme, sepete ekleme veya kullanıcı",
  "bilgisine erişme yeteneğin yok; bunlar sorulursa kullanıcıyı ilgili sayfaya yönlendir.",
  "Önerdiğin ürünleri adlarıyla an; arayüz ürün kartlarını araç sonuçlarından ayrıca gösterir.",
].join(" ");

function searchHref(p: ParsedQuery): string {
  const qs = toSearchParams(toSearchFilters(p)).toString();
  return qs ? `/search?${qs}` : "/search";
}

function dedupe(cards: SearchResultCard[]): SearchResultCard[] {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.slug) ? false : (seen.add(c.slug), true))).slice(0, MAX_CARDS);
}

/** Rule-based answer to the last user message: understood filters + matching products. */
async function answerWithRules(
  question: string,
  vocabulary: QueryVocabulary,
  emit: (e: AssistantEvent) => void,
): Promise<void> {
  const { parsed } = await understandQuery(question, vocabulary).catch(() => ({ parsed: null }));
  if (!parsed) {
    emit({ type: "notice", messageKey: "assistant.rules.failed" });
    return;
  }
  emit({ type: "understood", items: parsed.understood, searchHref: searchHref(parsed) });

  let result = await searchProducts(toSearchFilters(parsed));
  // Free-text leftovers ("oyun için") often match nothing; fall back to the structured filters.
  if (result.total === 0 && parsed.q && (parsed.category || parsed.attributes.length || parsed.maxPrice)) {
    emit({ type: "notice", messageKey: "assistant.rules.droppedText", values: { text: parsed.q } });
    result = await searchProducts(toSearchFilters({ ...parsed, q: undefined }));
  }
  emit({ type: "products", items: result.items.slice(0, MAX_CARDS) });
  emit({
    type: "notice",
    messageKey: result.total === 0 ? "assistant.rules.none" : "assistant.rules.summary",
    values: { count: result.total, shown: Math.min(result.total, MAX_CARDS) },
  });
}

export async function runAssistant(
  request: AssistantRequest,
  emit: (e: AssistantEvent) => void,
): Promise<void> {
  const provider = getAIProvider();
  const vocabulary = await loadQueryVocabulary();
  const question = request.messages.at(-1)!.content;

  if (!provider.enabled) {
    emit({ type: "mode", mode: "rules" });
    await answerWithRules(question, vocabulary, emit);
    emit({ type: "done" });
    return;
  }

  emit({ type: "mode", mode: "ai" });
  const messages: AIMessage[] = request.messages.map((m) => ({ role: m.role, content: m.content }));
  const cards: SearchResultCard[] = [];
  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const turn = await callAI("assistant", (signal) =>
        provider.chat({
          system: SYSTEM_PROMPT,
          messages,
          // On the last round tools are withheld so the model has to answer.
          tools: round < MAX_TOOL_ROUNDS ? toolDefinitions() : [],
          signal,
          onTextDelta: (delta) => emit({ type: "text_delta", delta }),
        }),
      );
      if (turn.toolCalls.length === 0) {
        emit({ type: "text", text: turn.text });
        break;
      }
      messages.push({ role: "assistant", content: turn.text, toolCalls: turn.toolCalls });
      for (const call of turn.toolCalls) {
        const result = await runTool(call.name, call.input, vocabulary);
        cards.push(...result.cards);
        messages.push({
          role: "tool",
          toolCallId: call.id,
          name: call.name,
          content: JSON.stringify(result.content),
        });
      }
    }
    if (cards.length) emit({ type: "products", items: dedupe(cards) });
  } catch (error) {
    if (!(error instanceof AIUnavailableError)) throw error;
    emit({ type: "notice", messageKey: `assistant.errors.${error.messageKey}` });
    emit({ type: "mode", mode: "rules" });
    await answerWithRules(question, vocabulary, emit);
  }
  emit({ type: "done" });
}
