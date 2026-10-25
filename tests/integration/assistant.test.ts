import "dotenv/config";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setAIProviderForTests } from "@/server/ai";
import { runAssistant, type AssistantEvent } from "@/server/ai/assistant";
import { AITransientError } from "@/server/ai/provider";
import { getDb } from "@/server/db/client";
import { AIUnavailableError, ForbiddenError } from "@/server/errors";
import { createListing } from "@/server/services/listing";
import {
  listNormalizationResults,
  requestAISuggestion,
  submitRawAttributes,
} from "@/server/services/normalization";
import { understandQuery } from "@/server/services/query-understanding";
import { createCatalogFixture, createSellerFixture } from "../support/catalog";
import { FakeAIProvider } from "../support/fake-ai";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("AI layer with the database (test DB)", () => {
  const db = getDb();

  beforeAll(() => requireTestDatabaseUrl());
  beforeEach(async () => resetAllTables(db));
  afterEach(() => setAIProviderForTests(null));
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  /** Published product in a category with a filterable RAM attribute (16 GB) and one offer. */
  async function catalog() {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const f = await createCatalogFixture(db);
    await db.product.update({ where: { id: f.product.id }, data: { status: "PUBLISHED" } });
    await db.productAttributeValue.create({
      data: {
        variantId: f.variant.id,
        attributeId: f.attributes.ram.id,
        valueNumber: "16",
        displayValue: "16 GB",
      },
    });
    const seller = await createSellerFixture(db);
    await createListing(admin, seller.id, { variantId: f.variant.id, price: "21999.90", initialStock: 3 });
    return { admin, ...f };
  }

  async function collect(question: string, history: { role: "user" | "assistant"; content: string }[] = []) {
    const events: AssistantEvent[] = [];
    await runAssistant({ messages: [...history, { role: "user", content: question }] }, (e) =>
      events.push(e),
    );
    return events;
  }
  const productSlugs = (events: AssistantEvent[]) =>
    events.flatMap((e) => (e.type === "products" ? e.items.map((i) => i.slug) : []));

  describe("assistant without an AI provider (rules mode)", () => {
    it("reads category, attribute and price from the question and returns real products", async () => {
      const c = await catalog();
      const events = await collect(`${c.category.name} 16 GB RAM 30 bin TL altı`);
      expect(events[0]).toEqual({ type: "mode", mode: "rules" });
      const understood = events.find((e) => e.type === "understood");
      expect(understood).toMatchObject({
        items: expect.arrayContaining([
          { kind: "category", slug: c.category.slug, label: c.category.name },
          { kind: "attribute", key: "ram", label: "RAM", display: "16 GB" },
          { kind: "price", max: "30000" },
        ]),
      });
      expect(productSlugs(events)).toEqual([c.product.slug]);
      expect(events.at(-1)).toEqual({ type: "done" });
    });

    it("never shows products that do not match (draft products, other values)", async () => {
      const c = await catalog();
      expect(productSlugs(await collect(`${c.category.name} 32 GB RAM`))).toEqual([]);
      await db.product.update({ where: { id: c.product.id }, data: { status: "DRAFT" } });
      const events = await collect(`${c.category.name} 16 GB RAM`);
      expect(productSlugs(events)).toEqual([]);
      expect(events).toContainEqual(
        expect.objectContaining({ type: "notice", messageKey: "assistant.rules.none" }),
      );
    });
  });

  describe("product page context (floating widget)", () => {
    const ask = async (question: string, productSlug: string) => {
      const events: AssistantEvent[] = [];
      await runAssistant({ messages: [{ role: "user", content: question }], productSlug }, (e) =>
        events.push(e),
      );
      return events;
    };

    it("rules mode: a question without criteria is answered with that product's catalog data", async () => {
      const c = await catalog();
      const events = await ask("Bu ürün hakkında bilgi verir misin?", c.product.slug);
      expect(events).toContainEqual({
        type: "notice",
        messageKey: "assistant.product.summary",
        values: expect.objectContaining({ name: c.product.name, price: "21999.90", offers: 1, sellers: 1 }),
      });
      expect(events).toContainEqual(
        expect.objectContaining({ type: "notice", messageKey: "assistant.product.specs" }),
      );
      expect(productSlugs(events)).toEqual([c.product.slug]);
      expect(events.some((e) => e.type === "notice" && e.messageKey === "assistant.rules.none")).toBe(false);
    });

    it("rules mode: a question with criteria still searches the catalog", async () => {
      const c = await catalog();
      const events = await ask(`${c.category.name} 16 GB RAM`, c.product.slug);
      expect(events.find((e) => e.type === "understood")).toBeDefined();
      expect(productSlugs(events)).toEqual([c.product.slug]);
    });

    it("AI mode: the system prompt names the product; unknown or draft slugs add no context", async () => {
      const c = await catalog();
      const fake = new FakeAIProvider().queueTurns(
        { text: "Bilgi", stopReason: "end", toolCalls: [] },
        { text: "Bilgi", stopReason: "end", toolCalls: [] },
      );
      setAIProviderForTests(fake);
      await ask("Bu ürün nasıl?", c.product.slug);
      expect(fake.chatRequests[0]!.system).toContain(`slug: ${c.product.slug}`);
      expect(fake.chatRequests[0]!.system).toContain("SİTE BİLGİSİ");

      await db.product.update({ where: { id: c.product.id }, data: { status: "DRAFT" } });
      await ask("Bu ürün nasıl?", c.product.slug);
      expect(fake.chatRequests[1]!.system).not.toContain("BAĞLAM:");
    });
  });

  describe("assistant with a (fake) AI provider", () => {
    it("runs the tool loop; product cards come from tool results, not from the model's text", async () => {
      const c = await catalog();
      const fake = new FakeAIProvider().queueTurns(
        {
          text: "",
          stopReason: "tool_use",
          toolCalls: [
            {
              id: "t1",
              name: "search_products",
              input: {
                category: c.category.slug,
                attributes: [
                  { key: "ram", value: "16 GB" },
                  { key: "made_up_key", value: "x" },
                ],
              },
            },
          ],
        },
        { text: "Bulduğum ürün: …", stopReason: "end", toolCalls: [] },
      );
      setAIProviderForTests(fake);

      const events = await collect("16 GB RAM'li bir ürün öner");
      expect(events[0]).toEqual({ type: "mode", mode: "ai" });
      expect(events).toContainEqual({ type: "text", text: "Bulduğum ürün: …" });
      expect(productSlugs(events)).toEqual([c.product.slug]);

      // The tool result went back to the model, with the unknown key reported as ignored.
      const second = fake.chatRequests[1]!;
      const toolMessage = second.messages.find((m) => m.role === "tool");
      expect(toolMessage).toBeDefined();
      const content = JSON.parse((toolMessage as { content: string }).content);
      expect(content).toMatchObject({ total: 1, ignoredAttributeKeys: ["made_up_key"] });
      expect(content.products[0]).toMatchObject({ slug: c.product.slug, lowestPrice: "21999.90" });
      // Tools offered to the model are read-only catalog tools.
      expect(fake.chatRequests[0]!.tools.map((t) => t.name)).toEqual([
        "search_products",
        "get_product_details",
        "compare_products",
        "get_price_history",
        "get_stock_status",
      ]);
    });

    it("invalid tool input and unknown tools become error results, not crashes", async () => {
      await catalog();
      const fake = new FakeAIProvider().queueTurns(
        {
          text: "",
          stopReason: "tool_use",
          toolCalls: [
            { id: "a", name: "get_product_details", input: { slug: "../../etc/passwd" } },
            { id: "b", name: "delete_all_orders", input: {} },
          ],
        },
        { text: "Bu bilgiyi bulamadım.", stopReason: "end", toolCalls: [] },
      );
      setAIProviderForTests(fake);
      const events = await collect("ürün detayı");
      const toolContents = fake.chatRequests[1]!.messages.filter((m) => m.role === "tool").map((m) =>
        JSON.parse((m as { content: string }).content),
      );
      expect(toolContents).toEqual([{ error: "invalid_input" }, { error: "unknown_tool" }]);
      expect(productSlugs(events)).toEqual([]);
    });

    it("provider failure → user-facing notice and rule-based answer", async () => {
      const c = await catalog();
      setAIProviderForTests(
        new FakeAIProvider().queueTurns(new AITransientError("503"), new AITransientError("503")),
      );
      const events = await collect(`${c.category.name} 16 GB RAM`);
      expect(events).toContainEqual({ type: "notice", messageKey: "assistant.errors.aiUnavailable" });
      expect(events).toContainEqual({ type: "mode", mode: "rules" });
      expect(productSlugs(events)).toEqual([c.product.slug]);
    });
  });

  describe("natural-language search", () => {
    it("AI output with unknown keys is filtered; invalid output falls back to rules", async () => {
      const c = await catalog();
      setAIProviderForTests(
        new FakeAIProvider().queueStructured(
          {
            category: c.category.slug,
            minPrice: null,
            maxPrice: null,
            brands: [],
            attributes: [
              { key: "ram", value: "16 GB", min: null, max: null },
              { key: "gpu_vram", value: "8 GB", min: null, max: null },
            ],
            sort: null,
            text: null,
          },
          { category: 42 },
        ),
      );
      const ai = await understandQuery("16 gb ram ve 8 gb ekran kartı belleği");
      expect(ai).toMatchObject({ source: "ai", droppedKeys: ["gpu_vram"] });
      expect(ai.parsed.attributes).toEqual([{ key: "ram", kind: "values", values: ["16"] }]);

      const fallback = await understandQuery(`${c.category.name} 16 GB RAM`);
      expect(fallback).toMatchObject({ source: "rules", aiFallbackReason: "aiInvalidOutput" });
      expect(fallback.parsed.category).toBe(c.category.slug);
    });

    it("works with AI disabled", async () => {
      const c = await catalog();
      const r = await understandQuery(`${c.category.name} 16 GB RAM`);
      expect(r.source).toBe("rules");
      expect(r.aiFallbackReason).toBeUndefined();
      expect(r.parsed.attributes).toEqual([{ key: "ram", kind: "values", values: ["16"] }]);
    });
  });

  describe("AI suggestion in the normalization queue", () => {
    async function pending() {
      const c = await catalog();
      await submitRawAttributes(c.admin, c.variant.id, { text: "Bellek miktarı: on altı gigabayt" });
      const [item] = (await listNormalizationResults(c.admin, {})).items;
      return { c, item: item! };
    }

    it("disabled provider → AI_UNAVAILABLE; non-admin → forbidden", async () => {
      const { c, item } = await pending();
      await expect(requestAISuggestion(c.admin, item.id)).rejects.toBeInstanceOf(AIUnavailableError);
      const customer = await createTestUser(db);
      await expect(requestAISuggestion(customer, item.id)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("valid suggestion becomes a new AI result that still needs review", async () => {
      const { c, item } = await pending();
      setAIProviderForTests(
        new FakeAIProvider().queueStructured({
          attributeKey: "ram",
          value: "16",
          unit: "GB",
          explanation: "on altı gigabayt = 16 GB",
          confidence: 0.99,
        }),
      );
      const r = await requestAISuggestion(c.admin, item.id);
      expect(r.ok).toBe(true);
      const rows = await db.normalizationResult.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      expect(rows.map((x) => [x.method, x.status, x.reasonCode])).toEqual([
        ["RULE", "REJECTED", "UNKNOWN_ATTRIBUTE"],
        ["AI", "NEEDS_REVIEW", "AI_SUGGESTION"],
      ]);
      expect(rows[1]).toMatchObject({ displayValue: "16 GB" });
      expect(rows[1]!.confidence.toString()).toBe("0.89");
      expect(rows[1]!.aiRawResponse).toMatchObject({ attributeKey: "ram" });
      // Nothing was written to the product by the AI step.
      const value = await db.productAttributeValue.findFirst({ where: { variantId: c.variant.id } });
      expect(value?.normalizationResultId).toBeNull();
    });

    it("a key outside the dictionary is stored as a rejected AI attempt; the original stays pending", async () => {
      const { c, item } = await pending();
      setAIProviderForTests(
        new FakeAIProvider().queueStructured({
          attributeKey: "memory_speed",
          value: "16",
          unit: "GB",
          explanation: "",
          confidence: 1,
        }),
      );
      expect(await requestAISuggestion(c.admin, item.id)).toEqual({ ok: false, reason: "UNKNOWN_ATTRIBUTE" });
      const rows = await db.normalizationResult.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      expect(rows.map((x) => [x.method, x.status])).toEqual([
        ["RULE", "NEEDS_REVIEW"],
        ["AI", "REJECTED"],
      ]);
      expect(rows[1]!.aiRawResponse).toMatchObject({ attributeKey: "memory_speed" });
    });
  });
});
