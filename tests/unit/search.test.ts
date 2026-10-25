import { describe, expect, it } from "vitest";
import { parseCompareIds } from "@/lib/compare";
import { normalizeSearchText, searchTokens, toPrefixTsQuery } from "@/lib/search-text";
import { normalizeTrNumber, parseSearchParams, toSearchParams } from "@/validators/search";

describe("normalizeSearchText (same key as SQL lower(unaccent(x)))", () => {
  it.each([
    ["Şarj", "sarj"],
    ["şarj", "sarj"],
    ["İPHONE", "iphone"],
    ["ıphone", "iphone"],
    ["Işık", "isik"],
    ["IŞIK", "isik"],
    ["Kılıf", "kilif"],
    ["ÇÖĞÜŞ", "cogus"],
    ["  Dizüstü   Bilgisayar ", "dizustu bilgisayar"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it("İ/i and I/ı collapse to the same key", () => {
    expect(normalizeSearchText("İstanbul")).toBe(normalizeSearchText("istanbul"));
    expect(normalizeSearchText("ılık")).toBe(normalizeSearchText("ILIK"));
  });
});

describe("tsquery building", () => {
  it("prefix-matches every token", () => {
    expect(toPrefixTsQuery("16 GB RAM")).toBe("16:* & gb:* & ram:*");
    expect(toPrefixTsQuery("Şarj  aleti")).toBe("sarj:* & aleti:*");
  });

  it("strips every tsquery operator, so input can never change the query structure", () => {
    expect(toPrefixTsQuery("a & b | !c (d) 'e' f:* \\g <-> h")).toBe(
      "a:* & b:* & c:* & d:* & e:* & f:* & g:* & h:*",
    );
    expect(toPrefixTsQuery("'; DROP TABLE product; --")).toBe("drop:* & table:* & product:*");
  });

  it("nothing searchable → null; at most 8 tokens", () => {
    expect(toPrefixTsQuery("  !!! ** ")).toBeNull();
    expect(searchTokens("a b c d e f g h i j")).toHaveLength(8);
  });
});

describe("parseSearchParams", () => {
  it("validates and normalizes", () => {
    const f = parseSearchParams({
      q: "  laptop ",
      category: "Dizustu-Bilgisayar",
      brand: "lumio,NOVABYTE,,lumio,<script>",
      min: "1.000",
      max: "25000,5",
      stock: "1",
      multi: "true",
      sort: "price_asc",
      page: "3",
    });
    expect(f).toMatchObject({
      q: "laptop",
      category: "dizustu-bilgisayar",
      brands: ["lumio", "novabyte"],
      minPrice: "1000",
      maxPrice: "25000.5",
      inStock: true,
      multiSeller: true,
      sort: "price_asc",
      page: 3,
    });
  });

  it("invalid values fall back to 'no filter' instead of throwing", () => {
    const f = parseSearchParams({
      q: "x".repeat(500),
      category: "../etc",
      min: "-5",
      max: "abc",
      sort: "DROP",
      page: "-1",
    });
    expect(f).toMatchObject({
      q: undefined,
      category: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      sort: "relevance",
      page: 1,
    });
  });

  it("repeated checkbox params are merged (GET form)", () => {
    expect(parseSearchParams({ brand: ["lumio", "novabyte"] }).brands).toEqual(["lumio", "novabyte"]);
    expect(parseSearchParams({ "f.ram": ["8", "16"] }).attributes).toEqual([
      { key: "ram", kind: "values", values: ["8", "16"] },
    ]);
  });

  it("attribute filters: values, ranges, invalid keys and empty values", () => {
    const f = parseSearchParams({
      "f.color": "Siyah,Gri",
      "f.ram.min": "8",
      "f.ram.max": "x",
      "f.Bad-Key": "1",
      "f.empty": "",
      "f.storage.weird": "5",
    });
    expect(f.attributes).toEqual([
      { key: "color", kind: "values", values: ["Siyah", "Gri"] },
      { key: "ram", kind: "range", min: "8", max: undefined },
    ]);
  });

  it("toSearchParams is the inverse of parseSearchParams", () => {
    const raw = {
      q: "telefon",
      category: "akilli-telefon",
      brand: "lumio",
      min: "100",
      "f.ram": "8,16",
      "f.size.min": "6",
      sort: "newest",
      page: "2",
    };
    const f = parseSearchParams(raw);
    expect(parseSearchParams(Object.fromEntries(toSearchParams(f)))).toEqual(f);
  });
});

describe("parseCompareIds", () => {
  it("dedupes, trims and caps at 4", () => {
    expect(parseCompareIds("a, b,,a,c,d,e")).toEqual(["a", "b", "c", "d"]);
    expect(parseCompareIds(undefined)).toEqual([]);
    expect(parseCompareIds("x".repeat(65))).toEqual([]);
  });
});

describe("normalizeTrNumber", () => {
  it.each([
    ["1.000", "1000"],
    ["12.999,90", "12999.90"],
    ["12999,9", "12999.9"],
    ["12999.90", "12999.90"],
    ["1 250", "1250"],
    ["15,6", "15.6"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeTrNumber(input)).toBe(expected);
  });
});
