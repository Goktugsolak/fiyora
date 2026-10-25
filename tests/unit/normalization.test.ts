import { readFileSync } from "node:fs";
import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { normalizeAttribute, normalizeBatch, parseRawLines } from "@/server/normalization/pipeline";
import { foldText } from "@/server/normalization/text";
import { findUnit, NUMBER_RULES, toCanonical, UNIT_SYSTEMS } from "@/server/normalization/units";
import { extractNumber, parseNumberToken } from "@/server/normalization/values";
import { demoContext, demoDictionary, evaluateDataset, type DatasetCase } from "../support/normalization";

const dict = demoDictionary();
const laptop = demoContext("dizustu-bilgisayar");

describe("normalization dataset (tests/fixtures/normalization-dataset.json)", () => {
  const { cases } = JSON.parse(readFileSync("tests/fixtures/normalization-dataset.json", "utf8")) as {
    cases: DatasetCase[];
  };
  const report = evaluateDataset(cases, dict);

  it("has at least 100 cases including review and rejection cases", () => {
    expect(cases.length).toBeGreaterThanOrEqual(100);
    expect(cases.some((c) => c.expect.outcome === "review")).toBe(true);
    expect(cases.some((c) => c.expect.outcome === "rejected")).toBe(true);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it("reaches the 95% target", () => {
    const failed = report.results.filter((r) => !r.pass).map((r) => `${r.case.id}: ${r.problems.join("; ")}`);
    expect(failed).toEqual([]);
    expect(report.successRate).toBeGreaterThanOrEqual(0.95);
  });

  it("never auto-accepts a wrong conversion", () => {
    expect(report.silentWrong.map((r) => r.case.id)).toEqual([]);
  });
});

describe("text and numbers", () => {
  it.each([
    ["RAM_Kapasitesi:", "ram kapasitesi"],
    ["Ekran Boyutu (inç)", "ekran boyutu inc"],
    ["  DAHİLİ   HAFIZA ", "dahili hafiza"],
    ["Kuzey KX-8", "kuzey kx-8"],
    ["ekran-karti", "ekran karti"],
  ])("foldText(%s) = %s", (input, expected) => {
    expect(foldText(input)).toBe(expected);
  });

  it.each([
    ["16", "16"],
    ["15,6", "15.6"],
    ["15.6", "15.6"],
    ["0.125", "0.125"],
    ["1.000,5", "1000.5"],
    ["1,000.5", "1000.5"],
    ["1.000.000", "1000000"],
  ])("parseNumberToken(%s) = %s", (token, expected) => {
    const r = parseNumberToken(token);
    expect(r.ok && r.value.toString()).toBe(expected);
  });

  it.each(["1.000", "1,500", "12.345"])("%s is ambiguous (thousands or decimal) and never guessed", (t) => {
    expect(parseNumberToken(t)).toEqual({ ok: false, error: "AMBIGUOUS_NUMBER" });
  });

  it("extracts one number and its unit; letters glued before digits are not numbers", () => {
    expect(extractNumber("16 gb ddr5")).toMatchObject({ ok: true, unitSymbol: "gb", rest: "ddr5" });
    expect(extractNumber('15,6"')).toMatchObject({ ok: true, unitSymbol: '"' });
    expect(extractNumber("8 gb + 8 gb")).toEqual({ ok: false, error: "MULTIPLE_VALUES" });
    expect(extractNumber("-8 gb")).toEqual({ ok: false, error: "INVALID_NUMBER" });
    expect(extractNumber("yok")).toEqual({ ok: false, error: "INVALID_NUMBER" });
  });
});

describe("unit systems (ADR-011)", () => {
  const conv = (system: keyof typeof UNIT_SYSTEMS, symbol: string, value: string, key: string) =>
    toCanonical(
      new Decimal(value),
      findUnit(UNIT_SYSTEMS[system], symbol)!,
      NUMBER_RULES[key]!,
    ).value.toString();

  it("RAM is binary, storage is decimal — never mixed", () => {
    expect(conv("data_binary", "mb", "16384", "ram")).toBe("16");
    expect(conv("data_binary", "tb", "1", "ram")).toBe("1024");
    expect(conv("data_decimal", "tb", "1", "storage_capacity")).toBe("1000");
    expect(conv("data_decimal", "mb", "500", "storage_capacity")).toBe("0.5");
  });

  it("the same text means different values for RAM and storage", () => {
    const ram = normalizeAttribute({ name: "RAM", value: "1 TB" }, dict, laptop);
    const storage = normalizeAttribute({ name: "Depolama", value: "1 TB" }, dict, laptop);
    expect(ram.kind !== "rejected" && ram.value.valueNumber).toBe("1024");
    expect(storage.kind !== "rejected" && storage.value.valueNumber).toBe("1000");
  });

  it("length, mass and volume conversions", () => {
    expect(conv("length_inch", "cm", "39.6", "screen_size")).toBe("15.6");
    expect(conv("mass_kg", "g", "1800", "weight")).toBe("1.8");
    expect(conv("volume_ml", "l", "1.5", "volume_ml")).toBe("1500");
  });
});

describe("pipeline behaviour", () => {
  it("records the rule that produced a value", () => {
    expect(normalizeAttribute({ name: "RAM", value: "16384 MB" }, dict, laptop)).toMatchObject({
      kind: "accepted",
      attributeKey: "ram",
      ruleId: "ram.unit.mb_to_gb",
      confidence: 1,
      value: { valueNumber: "16", displayValue: "16 GB" },
    });
  });

  it("does not use an attribute outside the category's dictionary", () => {
    const r = normalizeAttribute({ name: "Enerji Sınıfı", value: "A" }, dict, laptop);
    expect(r).toMatchObject({ kind: "rejected", reason: "NOT_IN_CATEGORY" });
  });

  it("category-specific alias: 'Bellek' is RAM in laptops but unknown in phones", () => {
    expect(normalizeAttribute({ name: "Bellek", value: "16 GB" }, dict, laptop)).toMatchObject({
      attributeKey: "ram",
    });
    expect(
      normalizeAttribute({ name: "Bellek", value: "128 GB" }, dict, demoContext("akilli-telefon")),
    ).toMatchObject({
      kind: "rejected",
      reason: "UNKNOWN_ATTRIBUTE",
    });
  });

  it("rejected outcomes carry no suggested value", () => {
    const r = normalizeAttribute({ name: "RAM", value: "on altı" }, dict, laptop);
    expect(r.kind).toBe("rejected");
    expect("value" in r).toBe(false);
  });

  it("batch: the second line for the same attribute goes to review", () => {
    const out = normalizeBatch(
      [
        { name: "RAM", value: "16 GB" },
        { name: "Bellek", value: "8 GB" },
      ],
      dict,
      laptop,
    );
    expect(out[0]).toMatchObject({ kind: "accepted" });
    expect(out[1]).toMatchObject({ kind: "review", reason: "DUPLICATE_ATTRIBUTE" });
  });

  it("parses pasted lines with ':', '=' or tab; a line without separator is a bare value", () => {
    expect(parseRawLines("RAM: 16 GB\nDepolama = 512 GB\nRenk\tGri\n\n16 GB RAM\n")).toEqual([
      { name: "RAM", value: "16 GB" },
      { name: "Depolama", value: "512 GB" },
      { name: "Renk", value: "Gri" },
      { name: "", value: "16 GB RAM" },
    ]);
  });
});
