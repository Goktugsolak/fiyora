import Decimal from "decimal.js";

// All monetary arithmetic goes through this module (docs/DECISIONS.md ADR-006).
// Never use JS `number` arithmetic for prices or totals.

export const DEFAULT_CURRENCY = "TRY";
export const MONEY_SCALE = 2;

/** Anything with an exact decimal string form: string, Decimal, Prisma.Decimal, or integer number. */
export type MoneyInput = string | number | Decimal | { toString(): string };

const MoneyDecimal = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export function toMoney(value: MoneyInput): Decimal {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new RangeError("Para değeri sonlu bir sayı olmalı");
    // Floats like 0.1 + 0.2 cannot be represented exactly; only accept integers as numbers.
    if (!Number.isInteger(value)) {
      throw new TypeError("Ondalıklı para değerleri number olarak değil, string/Decimal olarak verilmeli");
    }
  }
  const d = new MoneyDecimal(value.toString());
  if (!d.isFinite()) throw new RangeError("Para değeri sonlu bir sayı olmalı");
  return d.toDecimalPlaces(MONEY_SCALE, Decimal.ROUND_HALF_UP);
}

export function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new RangeError("Miktar pozitif bir tam sayı olmalı");
  }
}

export function lineTotal(unitPrice: MoneyInput, quantity: number): Decimal {
  assertQuantity(quantity);
  return toMoney(unitPrice).times(quantity).toDecimalPlaces(MONEY_SCALE, Decimal.ROUND_HALF_UP);
}

export function sumMoney(values: readonly MoneyInput[]): Decimal {
  return values
    .reduce<Decimal>((acc, v) => acc.plus(toMoney(v)), new MoneyDecimal(0))
    .toDecimalPlaces(MONEY_SCALE, Decimal.ROUND_HALF_UP);
}

export function isPositiveMoney(value: MoneyInput): boolean {
  return toMoney(value).greaterThan(0);
}

/** Percentage change from `from` to `to`, rounded to one decimal place. Null when `from` is zero. */
export function percentChange(from: MoneyInput, to: MoneyInput): Decimal | null {
  const a = toMoney(from);
  if (a.isZero()) return null;
  return toMoney(to).minus(a).dividedBy(a).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP);
}

export function formatMoney(
  value: MoneyInput,
  currency: string = DEFAULT_CURRENCY,
  locale = "tr-TR",
): string {
  // Intl accepts numeric strings exactly, so no float conversion happens here.
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: MONEY_SCALE,
    maximumFractionDigits: MONEY_SCALE,
  });
  return formatter.format(toMoney(value).toFixed(MONEY_SCALE) as Intl.StringNumericLiteral);
}
