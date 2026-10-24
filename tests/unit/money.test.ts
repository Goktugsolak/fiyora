import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { formatMoney, isPositiveMoney, lineTotal, percentChange, sumMoney, toMoney } from "@/lib/money";

describe("toMoney", () => {
  it("accepts exact decimal strings and integers", () => {
    expect(toMoney("35999.90").toFixed(2)).toBe("35999.90");
    expect(toMoney(100).toFixed(2)).toBe("100.00");
    expect(toMoney(new Decimal("0.1")).toFixed(2)).toBe("0.10");
  });

  it("rejects non-integer JS numbers to avoid float drift", () => {
    expect(() => toMoney(0.1)).toThrow(TypeError);
  });

  it("rejects non-finite values", () => {
    expect(() => toMoney(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => toMoney("NaN")).toThrow(RangeError);
  });

  it("rounds half up to 2 decimals", () => {
    expect(toMoney("1.005").toFixed(2)).toBe("1.01");
    expect(toMoney("1.004").toFixed(2)).toBe("1.00");
  });
});

describe("sumMoney / lineTotal", () => {
  it("avoids the classic 0.1 + 0.2 float error", () => {
    expect(sumMoney(["0.1", "0.2"]).toFixed(2)).toBe("0.30");
  });

  it("computes line totals exactly", () => {
    expect(lineTotal("35999.99", 3).toFixed(2)).toBe("107999.97");
  });

  it("rejects zero, negative and fractional quantities", () => {
    expect(() => lineTotal("10.00", 0)).toThrow(RangeError);
    expect(() => lineTotal("10.00", -1)).toThrow(RangeError);
    expect(() => lineTotal("10.00", 1.5)).toThrow(RangeError);
  });

  it("sums an order of mixed lines", () => {
    const lines = [lineTotal("35999.00", 1), lineTotal("249.90", 2), lineTotal("0.01", 99)];
    expect(sumMoney(lines).toFixed(2)).toBe("36499.79");
  });

  it("returns zero for an empty list", () => {
    expect(sumMoney([]).toFixed(2)).toBe("0.00");
  });
});

describe("percentChange", () => {
  it("computes signed change rounded to one decimal", () => {
    expect(percentChange("40000", "36000")?.toFixed(1)).toBe("-10.0");
    expect(percentChange("300", "400")?.toFixed(1)).toBe("33.3");
  });

  it("returns null when the base is zero", () => {
    expect(percentChange("0", "10")).toBeNull();
  });
});

describe("isPositiveMoney", () => {
  it("is true only for amounts above zero", () => {
    expect(isPositiveMoney("0.01")).toBe(true);
    expect(isPositiveMoney("0")).toBe(false);
    expect(isPositiveMoney("-5")).toBe(false);
  });
});

describe("formatMoney", () => {
  it("formats TRY in Turkish locale", () => {
    // Intl may use a narrow no-break space; normalize whitespace for the assertion.
    const out = formatMoney("35999.9").replace(/\s/g, " ");
    expect(out).toContain("35.999,90");
    expect(out).toContain("₺");
  });

  it("keeps precision for large values", () => {
    expect(formatMoney("1234567890.12").replace(/\s/g, " ")).toContain("1.234.567.890,12");
  });
});
