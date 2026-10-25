import { afterEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { callAI, DisabledAIProvider, getAIProvider, setAIProviderForTests } from "@/server/ai";
import { AITransientError } from "@/server/ai/provider";
import { AI_MAX_CONFIDENCE, validateAIAttribute, validateAISearch } from "@/server/ai/validate";
import { parseAIEnv } from "@/server/env";
import { AIUnavailableError } from "@/server/errors";
import { parseShoppingQuery } from "@/server/normalization/query";
import { takeToken } from "@/server/rate-limit";
import { brands, categories, categoryAttributes } from "../../prisma/seed/catalog";
import { FakeAIProvider } from "../support/fake-ai";
import { demoContext, demoDictionary } from "../support/normalization";

const dict = demoDictionary();
const cats = categories.map((c) => ({
  slug: c.slug,
  name: c.name,
  filterableKeys: new Set(categoryAttributes[c.slug].filter(([, filterable]) => filterable).map(([k]) => k)),
}));
const laptop = demoContext("dizustu-bilgisayar");

const aiSearch = (patch: Record<string, unknown> = {}) => ({
  category: "dizustu-bilgisayar",
  minPrice: null,
  maxPrice: 30000,
  brands: [],
  attributes: [{ key: "ram", value: "16 GB", min: null, max: null }],
  sort: null,
  text: null,
  ...patch,
});

afterEach(() => setAIProviderForTests(null));

describe("AI provider selection and env", () => {
  it("defaults to the disabled provider; the app needs no key", () => {
    expect(parseAIEnv({})).toMatchObject({ AI_PROVIDER: "disabled", AI_TIMEOUT_MS: 20000 });
    expect(parseAIEnv({ AI_PROVIDER: "", AI_API_KEY: "" })).toMatchObject({ AI_PROVIDER: "disabled" });
    expect(() => parseAIEnv({ AI_PROVIDER: "made-up-vendor" })).toThrow(/AI_PROVIDER/);
    expect(getAIProvider()).toBeInstanceOf(DisabledAIProvider);
    expect(getAIProvider().enabled).toBe(false);
  });

  it("the disabled provider fails with a controlled AI_UNAVAILABLE error", async () => {
    await expect(new DisabledAIProvider().chat()).rejects.toMatchObject({
      code: "AI_UNAVAILABLE",
      messageKey: "aiNotConfigured",
    });
  });

  it("env errors never echo values", () => {
    try {
      parseAIEnv({ AI_PROVIDER: "secret-looking-value-123" });
    } catch (e) {
      expect(String(e)).not.toContain("secret-looking-value-123");
    }
  });
});

describe("callAI: timeout, retry and error mapping", () => {
  it("retries one transient failure", async () => {
    let calls = 0;
    const r = await callAI("t", async () => {
      calls += 1;
      if (calls === 1) throw new AITransientError("429");
      return "ok";
    });
    expect(r).toBe("ok");
    expect(calls).toBe(2);
  });

  it("maps a timeout to aiTimeout", async () => {
    const never = (signal: AbortSignal) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    await expect(callAI("t", never, { timeoutMs: 20, retries: 0 })).rejects.toMatchObject({
      messageKey: "aiTimeout",
    });
  });

  it("maps other failures to aiUnavailable without retrying them", async () => {
    let calls = 0;
    const err = await callAI("t", async () => {
      calls += 1;
      throw new Error("500 with details");
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AIUnavailableError);
    expect(calls).toBe(1);
  });
});

describe("validateAISearch (model output is never trusted)", () => {
  it("accepts a valid answer and normalizes values through the rule engine", () => {
    const { parsed, droppedKeys } = validateAISearch(aiSearch(), dict, cats, brands);
    expect(parsed).toMatchObject({
      category: "dizustu-bilgisayar",
      maxPrice: "30000",
      attributes: [{ key: "ram", kind: "values", values: ["16"] }],
    });
    expect(droppedKeys).toEqual([]);
  });

  it("rejects malformed output (wrong types, extra fields)", () => {
    expect(() => validateAISearch({ ...aiSearch(), maxPrice: "30000" }, dict, cats, brands)).toThrow(
      ZodError,
    );
    expect(() => validateAISearch({ ...aiSearch(), sql: "DROP TABLE" }, dict, cats, brands)).toThrow(
      ZodError,
    );
    expect(() => validateAISearch("not json", dict, cats, brands)).toThrow(ZodError);
  });

  it("drops attribute keys that are not in the category dictionary", () => {
    const { parsed, droppedKeys } = validateAISearch(
      aiSearch({
        attributes: [
          { key: "gpu_vram", value: "8 GB", min: null, max: null },
          { key: "energy_class", value: "A", min: null, max: null },
          { key: "ram", value: "on altı", min: null, max: null },
        ],
      }),
      dict,
      cats,
      brands,
    );
    expect(parsed.attributes).toEqual([]);
    expect(droppedKeys).toEqual(["gpu_vram", "energy_class", "ram"]);
  });

  it("ignores unknown categories and brands", () => {
    const { parsed } = validateAISearch(
      aiSearch({ category: "uzay-gemisi", brands: ["acme", "novabyte"], attributes: [] }),
      dict,
      cats,
      brands,
    );
    expect(parsed.category).toBeUndefined();
    expect(parsed.brands).toEqual(["novabyte"]);
  });
});

describe("validateAIAttribute", () => {
  const answer = (patch: Record<string, unknown> = {}) => ({
    attributeKey: "ram",
    value: "16384",
    unit: "MB",
    explanation: "RAM değeri MB olarak yazılmış.",
    confidence: 0.97,
    ...patch,
  });

  it("valid suggestion → review (never auto-accepted), value converted by the engine", () => {
    const r = validateAIAttribute(answer(), dict, laptop);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.outcome).toMatchObject({ kind: "review", attributeKey: "ram", reason: "AI_SUGGESTION" });
    expect(r.outcome.value.valueNumber).toBe("16");
    expect(r.outcome.confidence).toBe(AI_MAX_CONFIDENCE);
  });

  it("rejects keys outside the dictionary or the category, and values the engine refuses", () => {
    expect(validateAIAttribute(answer({ attributeKey: "battery_mah" }), dict, laptop)).toEqual({
      ok: false,
      reason: "UNKNOWN_ATTRIBUTE",
    });
    expect(
      validateAIAttribute(answer({ attributeKey: "energy_class", value: "A", unit: null }), dict, laptop),
    ).toEqual({ ok: false, reason: "NOT_IN_CATEGORY" });
    expect(validateAIAttribute(answer({ value: "16", unit: "kg" }), dict, laptop)).toEqual({
      ok: false,
      reason: "INVALID_VALUE",
    });
    expect(validateAIAttribute({ attributeKey: "ram" }, dict, laptop)).toEqual({
      ok: false,
      reason: "INVALID_AI_OUTPUT",
    });
    expect(validateAIAttribute(answer({ attributeKey: null }), dict, laptop)).toEqual({
      ok: false,
      reason: "NO_ANSWER",
    });
  });
});

describe("parseShoppingQuery (rule-based, used when AI is off)", () => {
  const parse = (q: string) => parseShoppingQuery(q, dict, cats, brands);

  it("16 GB RAM ve 512 GB SSD olan laptoplar", () => {
    expect(parse("16 GB RAM ve 512 GB SSD olan laptoplar")).toMatchObject({
      category: "dizustu-bilgisayar",
      attributes: [
        { key: "ram", kind: "values", values: ["16"] },
        { key: "storage_capacity", kind: "values", values: ["512"] },
      ],
    });
  });

  it("30 bin TL altı telefon", () => {
    const r = parse("30 bin TL altı telefon");
    expect(r).toMatchObject({ category: "akilli-telefon", maxPrice: "30000" });
    expect(r.q).toBeUndefined();
  });

  it("price ranges, brands, enum values and sorting", () => {
    expect(parse("15.000-25.000 TL arası siyah novabyte laptop")).toMatchObject({
      minPrice: "15000",
      maxPrice: "25000",
      brands: ["novabyte"],
      attributes: [{ key: "color", values: ["Siyah"] }],
    });
    expect(parse("en ucuz monitör").sort).toBe("price_asc");
  });

  it("'en az' becomes a range; booleans and units infer attributes in the category", () => {
    expect(parse("en az 8 gb ram 5g telefon").attributes).toEqual([
      { key: "ram", kind: "range", min: "8" },
      { key: "has_5g", kind: "bool", value: true },
    ]);
    expect(parse("144 Hz IPS monitör").attributes).toEqual([
      { key: "refresh_rate", kind: "values", values: ["144"] },
      { key: "panel_type", kind: "values", values: ["IPS"] },
    ]);
  });

  it("does not guess: no category → no attribute filters; unknown words stay as text", () => {
    const r = parse("oyun için uygun dizüstü bilgisayar");
    expect(r).toMatchObject({ category: "dizustu-bilgisayar", q: "oyun", attributes: [] });
    expect(parse("16 GB RAM").attributes).toEqual([]);
    expect(parse("512 GB altı laptop").maxPrice).toBeUndefined();
  });
});

describe("rate limit (token bucket)", () => {
  it("allows the capacity, then refills over time", () => {
    const opts = { capacity: 3, refillPerMinute: 3 };
    const t0 = 1_000_000;
    expect([1, 2, 3, 4].map(() => takeToken("k1", opts, t0))).toEqual([true, true, true, false]);
    expect(takeToken("k1", opts, t0 + 20_000)).toBe(true); // one token back after 20 s
    expect(takeToken("k1", opts, t0 + 20_000)).toBe(false);
    expect(takeToken("other", opts, t0)).toBe(true);
  });
});

describe("fake provider", () => {
  it("can be injected for tests", () => {
    const fake = new FakeAIProvider();
    setAIProviderForTests(fake);
    expect(getAIProvider()).toBe(fake);
  });
});
