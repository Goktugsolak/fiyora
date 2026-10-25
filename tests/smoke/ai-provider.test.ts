import "dotenv/config";
import { describe, expect, it } from "vitest";
import { callAI, getAIProvider } from "@/server/ai";
import { runAssistant, type AssistantEvent } from "@/server/ai/assistant";
import { AI_ATTRIBUTE_JSON_SCHEMA, validateAIAttribute } from "@/server/ai/validate";
import { AI_NORMALIZE_SYSTEM } from "@/server/services/normalization";
import { understandQuery } from "@/server/services/query-understanding";
import { demoContext, demoDictionary } from "../support/normalization";

// Live smoke test against the provider configured in .env (`npm run test:ai`). Read-only: it uses the
// development database only for catalog reads. Skipped when no provider is configured. Each run makes
// about 5–8 requests, well inside free-tier limits.

const provider = getAIProvider();
const live = provider.enabled ? describe : describe.skip;

live(`AI provider smoke test (${provider.id})`, { timeout: 120_000 }, () => {
  it("natural-language search becomes validated filters", async () => {
    const result = await understandQuery("16 GB RAM ve 512 GB SSD olan laptoplar");
    expect(result.aiFallbackReason).toBeUndefined();
    expect(result.source).toBe("ai");
    expect(result.parsed.category).toBe("dizustu-bilgisayar");
    const keys = result.parsed.attributes.map((a) => a.key);
    expect(keys).toEqual(expect.arrayContaining(["ram", "storage_capacity"]));
  });

  it("price queries are understood", async () => {
    const result = await understandQuery("30 bin TL altı telefon");
    expect(result.source).toBe("ai");
    expect(result.parsed.category).toBe("akilli-telefon");
    expect(Number(result.parsed.maxPrice)).toBe(30000);
  });

  it("normalization suggestion passes the dictionary and rule-engine validation", async () => {
    const dict = demoDictionary();
    const ctx = demoContext("dizustu-bilgisayar");
    const allowed = [...dict.attributes.values()]
      .filter((a) => ctx.categoryKeys?.has(a.key))
      .map((a) => ({
        key: a.key,
        label: a.label,
        type: a.dataType,
        unit: a.canonicalUnit,
        values: a.allowedValues,
      }));
    const raw = await callAI("smoke", (signal) =>
      provider.generateStructured({
        system: AI_NORMALIZE_SYSTEM,
        prompt: JSON.stringify({ rawName: "Sistem belleği (çalışma)", rawValue: "16 gigabayt", allowed }),
        schemaName: "attribute_suggestion",
        jsonSchema: AI_ATTRIBUTE_JSON_SCHEMA,
        signal,
      }),
    );
    const checked = validateAIAttribute(raw, dict, ctx);
    expect(checked.ok, JSON.stringify(raw)).toBe(true);
  });

  it("assistant answers with tools and real catalog data", async () => {
    const events: AssistantEvent[] = [];
    await runAssistant(
      { messages: [{ role: "user", content: "30 bin TL altı bir telefon önerir misin? Stokta olsun." }] },
      (e) => events.push(e),
    );
    const notices = events.filter((e) => e.type === "notice");
    expect(notices, JSON.stringify(notices)).toEqual([]);
    expect(events.filter((e) => e.type === "mode").map((e) => e.mode)).toEqual(["ai"]);
    const text = events.find((e) => e.type === "text");
    expect(text && text.text.trim().length).toBeGreaterThan(0);
    expect(events.some((e) => e.type === "text_delta")).toBe(true);
    const products = events.find((e) => e.type === "products");
    expect(products && products.items.length).toBeGreaterThan(0);
  });
});
