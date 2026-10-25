import { describe, expect, it } from "vitest";
import { buildLowestPriceSeries, hasEnoughHistory, seriesStats, sliceSeries } from "@/lib/price-series";
import { stockAdjustSchema } from "@/validators/inventory";

const d = (iso: string) => new Date(iso);

describe("buildLowestPriceSeries", () => {
  it("tracks the lowest offer across sellers as a step series", () => {
    const points = buildLowestPriceSeries([
      { listingId: "A", price: "100.00", changedAt: d("2026-01-01T00:00:00Z") },
      { listingId: "B", price: "120.00", changedAt: d("2026-01-02T00:00:00Z") }, // min stays 100 → no point
      { listingId: "A", price: "130.00", changedAt: d("2026-01-03T00:00:00Z") }, // min becomes B=120
      { listingId: "B", price: "90.00", changedAt: d("2026-01-04T00:00:00Z") },
    ]);
    expect(points).toEqual([
      { at: "2026-01-01T00:00:00.000Z", price: "100.00" },
      { at: "2026-01-03T00:00:00.000Z", price: "120.00" },
      { at: "2026-01-04T00:00:00.000Z", price: "90.00" },
    ]);
  });

  it("applies simultaneous changes together and accepts unsorted input", () => {
    const points = buildLowestPriceSeries([
      { listingId: "B", price: "80.00", changedAt: "2026-02-01T00:00:00Z" },
      { listingId: "A", price: "70.00", changedAt: "2026-02-01T00:00:00Z" },
    ]);
    expect(points).toEqual([{ at: "2026-02-01T00:00:00.000Z", price: "70.00" }]);
  });

  it("returns an empty series for no rows (nothing is invented)", () => {
    expect(buildLowestPriceSeries([])).toEqual([]);
  });
});

describe("sliceSeries", () => {
  const now = d("2026-06-30T00:00:00Z");
  const points = [
    { at: "2026-01-01T00:00:00.000Z", price: "100.00" },
    { at: "2026-06-10T00:00:00.000Z", price: "95.00" },
    { at: "2026-06-20T00:00:00.000Z", price: "99.00" },
  ];

  it("carries the price in force at the window start", () => {
    const s = sliceSeries(points, 30, now);
    expect(s[0]).toEqual({ at: "2026-05-31T00:00:00.000Z", price: "100.00" });
    expect(s.map((p) => p.price)).toEqual(["100.00", "95.00", "99.00"]);
  });

  it("returns only in-window points when nothing precedes the window", () => {
    expect(sliceSeries(points.slice(1), 30, now)).toHaveLength(2);
  });
});

describe("seriesStats / hasEnoughHistory", () => {
  it("computes min, max, first, last and signed change with decimals", () => {
    const stats = seriesStats([
      { at: "a", price: "40000.00" },
      { at: "b", price: "35999.90" },
      { at: "c", price: "36000.00" },
    ]);
    expect(stats).toEqual({
      min: "35999.90",
      max: "40000.00",
      first: "40000.00",
      last: "36000.00",
      changePct: "-10.0",
      changes: 2,
    });
  });

  it("needs two distinct prices to be meaningful", () => {
    expect(hasEnoughHistory([{ at: "a", price: "10.00" }])).toBe(false);
    expect(
      hasEnoughHistory([
        { at: "a", price: "10.00" },
        { at: "b", price: "10" },
      ]),
    ).toBe(false);
    expect(
      hasEnoughHistory([
        { at: "a", price: "10.00" },
        { at: "b", price: "11.00" },
      ]),
    ).toBe(true);
    expect(seriesStats([])).toBeNull();
  });
});

describe("stockAdjustSchema", () => {
  it("rejects zero and fractional deltas", () => {
    expect(stockAdjustSchema.safeParse({ delta: 0, reason: "CORRECTION" }).success).toBe(false);
    expect(stockAdjustSchema.safeParse({ delta: 1.5, reason: "CORRECTION" }).success).toBe(false);
  });

  it("requires positive deltas for RESTOCK and RETURN", () => {
    expect(stockAdjustSchema.safeParse({ delta: -3, reason: "RESTOCK" }).success).toBe(false);
    expect(stockAdjustSchema.safeParse({ delta: -3, reason: "MANUAL_ADJUSTMENT" }).success).toBe(true);
  });

  it("does not let users write SALE or INITIAL movements", () => {
    expect(stockAdjustSchema.safeParse({ delta: -1, reason: "SALE" }).success).toBe(false);
    expect(stockAdjustSchema.safeParse({ delta: 5, reason: "INITIAL" }).success).toBe(false);
  });
});
