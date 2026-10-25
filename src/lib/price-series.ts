// Pure price-series math shared by server (building) and client (range filtering, stats).
// Prices stay decimal strings; only chart pixel positions ever use JS numbers.
import Decimal from "decimal.js";
import { percentChange, toMoney } from "@/lib/money";

export type PriceRow = { listingId: string; price: string; changedAt: Date | string };
export type PricePoint = { at: string; price: string };

export const PRICE_RANGES = [30, 90, 180, 365] as const;
export type PriceRange = (typeof PRICE_RANGES)[number];

const ms = (d: Date | string) => (typeof d === "string" ? Date.parse(d) : d.getTime());

/**
 * Lowest offer price over time across listings, as a step series. Each listing's price holds from
 * one history row until the next. A point is emitted only when the minimum changes.
 * Only rows that really exist are used; nothing is interpolated or invented.
 */
export function buildLowestPriceSeries(rows: readonly PriceRow[]): PricePoint[] {
  const sorted = [...rows].sort((a, b) => ms(a.changedAt) - ms(b.changedAt));
  const current = new Map<string, Decimal>();
  const points: PricePoint[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i]!;
    current.set(row.listingId, toMoney(row.price));
    // Apply every change sharing this timestamp before reading the minimum.
    const next = sorted[i + 1];
    if (next && ms(next.changedAt) === ms(row.changedAt)) continue;

    const min = Decimal.min(...current.values());
    const last = points.at(-1);
    if (!last || !toMoney(last.price).equals(min)) {
      points.push({ at: new Date(ms(row.changedAt)).toISOString(), price: min.toFixed(2) });
    }
  }
  return points;
}

/**
 * Restricts a series to [now - days, now]. The price in force at the window start (the last point
 * before it) is carried to the start so the line begins with the real value at that moment.
 */
export function sliceSeries(
  points: readonly PricePoint[],
  days: number,
  now: Date = new Date(),
): PricePoint[] {
  const start = now.getTime() - days * 86_400_000;
  const before = points.filter((p) => ms(p.at) < start).at(-1);
  const inside = points.filter((p) => ms(p.at) >= start);
  return before ? [{ at: new Date(start).toISOString(), price: before.price }, ...inside] : inside;
}

export type SeriesStats = {
  min: string;
  max: string;
  first: string;
  last: string;
  /** Percent change first → last, one decimal; null when first is zero. */
  changePct: string | null;
  /** Number of real price changes inside the window (excludes the carried-in start value). */
  changes: number;
};

export function seriesStats(points: readonly PricePoint[]): SeriesStats | null {
  if (points.length === 0) return null;
  const values = points.map((p) => toMoney(p.price));
  const first = values[0]!;
  const last = values.at(-1)!;
  const pct = percentChange(first, last);
  return {
    min: Decimal.min(...values).toFixed(2),
    max: Decimal.max(...values).toFixed(2),
    first: first.toFixed(2),
    last: last.toFixed(2),
    changePct: pct === null ? null : pct.toFixed(1),
    changes: Math.max(0, points.length - 1),
  };
}

/** A chart is only meaningful with at least two distinct prices observed. */
export function hasEnoughHistory(points: readonly PricePoint[]): boolean {
  return new Set(points.map((p) => toMoney(p.price).toFixed(2))).size >= 2;
}
