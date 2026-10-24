import { describe, expect, it } from "vitest";
import { demoPriceHistory } from "../../prisma/seed/catalog";

function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("demoPriceHistory (seed)", () => {
  const now = new Date("2026-10-24T12:00:00Z");

  it("ends at the current price, chains previousPrice and stays strictly chronological", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rows = demoPriceHistory("35999.90", prng(seed), now);
      expect(rows.length).toBeGreaterThanOrEqual(1);
      expect(rows.at(-1)!.price).toBe("35999.90");
      expect(rows[0]!.previousPrice).toBeNull();
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i]!.previousPrice).toBe(rows[i - 1]!.price);
        expect(rows[i]!.changedAt.getTime()).toBeGreaterThan(rows[i - 1]!.changedAt.getTime());
      }
      for (const r of rows) {
        expect(r.changedAt.getTime()).toBeLessThan(now.getTime());
        expect(Number(r.price)).toBeGreaterThan(0);
        expect(r.price).toMatch(/^\d+\.\d{2}$/);
      }
    }
  });
});
