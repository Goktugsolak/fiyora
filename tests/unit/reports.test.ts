import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";
import { addDays, parseReportRange, todayInIstanbul } from "@/validators/reports";

describe("CSV escaping", () => {
  it.each([
    ["plain", "plain"],
    ["a,b", '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ["line\nbreak", '"line\nbreak"'],
    [" padded ", '" padded "'],
    ["Çağrı Öztürk", "Çağrı Öztürk"],
  ])("%j → %j", (input, expected) => {
    expect(csvCell(input)).toBe(expected);
  });

  it.each([
    ['=HYPERLINK("http://x")', '\'=HYPERLINK("http://x")'],
    ["+90 555", "'+90 555"],
    ["-2+3", "'-2+3"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\tcmd", "'\tcmd"],
  ])("formula-looking text %j is neutralized", (input, expected) => {
    const out = csvCell(input);
    expect(out.replace(/^"|"$/g, "").replace(/""/g, '"')).toBe(expected);
  });

  it("numbers stay numbers (negative values are not prefixed); null is empty", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(12.5)).toBe("12.5");
    expect(csvCell("-10.0")).toBe("-10.0");
    expect(csvCell("-1e3")).toBe("'-1e3");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("toCsv: BOM, header, CRLF rows", () => {
    expect(toCsv(["a", "b"], [["x,y", 1]])).toBe('﻿a,b\r\n"x,y",1\r\n');
  });
});

describe("report date range", () => {
  const now = new Date("2026-10-25T21:30:00Z"); // 00:30 on the 26th in Istanbul

  it("uses Istanbul calendar days and defaults to the last 30 days", () => {
    expect(todayInIstanbul(now)).toBe("2026-10-26");
    expect(parseReportRange({}, now)).toEqual({ from: "2026-09-27", to: "2026-10-26" });
  });

  it("invalid, reversed or too long ranges fall back safely", () => {
    expect(parseReportRange({ from: "nope", to: "2026-10-10" }, now)).toEqual({
      from: "2026-09-11",
      to: "2026-10-10",
    });
    expect(parseReportRange({ from: "2026-10-20", to: "2026-10-01" }, now)).toEqual({
      from: "2026-09-02",
      to: "2026-10-01",
    });
    expect(parseReportRange({ from: "2020-01-01", to: "2026-10-01" }, now).from).toBe(
      addDays("2026-10-01", -365),
    );
    expect(parseReportRange({ from: "2026-02-31'; --", to: "2026-10-01" }, now).from).toBe("2026-09-02");
  });
});

describe("impossible dates", () => {
  it("2026-02-31 is rejected (would otherwise fail as SQL date)", () => {
    expect(parseReportRange({ from: "2026-02-31", to: "2026-03-10" }).from).toBe("2026-02-09");
  });
});
