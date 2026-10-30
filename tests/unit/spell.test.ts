import { describe, expect, it } from "vitest";
import { correctTokens, osaDistance } from "@/lib/spell";

const lexicon = new Map<string, number>([
  ["tablet", 24],
  ["triko", 10],
  ["vitamini", 3],
  ["serum", 10],
  ["kulaklik", 5],
  ["laptop", 1],
  ["kamera", 4],
  ["ram", 30],
]);

describe("osaDistance", () => {
  it.each([
    ["tablet", "tablet", 0],
    ["tabelt", "tablet", 1],
    ["trko", "triko", 1],
    ["laptp", "laptop", 1],
    ["kitten", "sitting", 3],
  ])("%s ~ %s = %i", (a, b, d) => {
    expect(osaDistance(a, b)).toBe(d);
  });
});

describe("correctTokens", () => {
  it.each([
    [["tabelt"], ["tablet"]],
    [["trko"], ["triko"]],
    [
      ["vitamn", "serum"],
      ["vitamini", "serum"],
    ],
    [["kulakik"], ["kulaklik"]],
    [["laptp"], ["laptop"]],
  ])("%j → %j", (tokens, expected) => {
    expect(correctTokens(tokens, lexicon)).toEqual(expected);
  });

  it("returns null when every token already matches a catalog word prefix", () => {
    expect(correctTokens(["tab", "serum"], lexicon)).toBeNull();
  });

  it("leaves short tokens, numbers and hopeless words alone", () => {
    expect(correctTokens(["rm", "16", "s23"], lexicon)).toBeNull();
    expect(correctTokens(["buzdolabi"], lexicon)).toBeNull();
  });
});
