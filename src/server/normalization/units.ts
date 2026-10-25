import Decimal from "decimal.js";

// Explicit unit tables (ADR-011). A conversion is only possible inside one system; there is no
// generic "any number with any unit" path. Symbols are folded (foldText): "inç" → "inc".
//
// Data sizes: RAM uses binary steps (16384 MB = 16 GB, 1 TB = 1024 GB) because memory modules
// are sized in powers of two; storage uses the manufacturers' decimal steps (1 TB = 1000 GB,
// 500 MB = 0,5 GB). The two systems are never mixed.

type UnitDef = { id: string; symbols: readonly string[]; toCanonical: string };
export type UnitSystem = { id: string; canonical: string; units: readonly UnitDef[] };

const dataUnits = (step: "1024" | "1000"): UnitDef[] => {
  const s = new Decimal(step);
  return [
    {
      id: "KB",
      symbols: ["kb", "kilobayt", "kilobyte"],
      toCanonical: new Decimal(1).div(s.pow(2)).toString(),
    },
    {
      id: "MB",
      symbols: ["mb", "megabayt", "megabyte", "mbyte"],
      toCanonical: new Decimal(1).div(s).toString(),
    },
    { id: "GB", symbols: ["gb", "gigabayt", "gigabyte", "gbyte"], toCanonical: "1" },
    { id: "TB", symbols: ["tb", "terabayt", "terabyte", "tbyte"], toCanonical: s.toString() },
  ];
};

export const UNIT_SYSTEMS = {
  data_binary: { id: "data_binary", canonical: "GB", units: dataUnits("1024") },
  data_decimal: { id: "data_decimal", canonical: "GB", units: dataUnits("1000") },
  length_inch: {
    id: "length_inch",
    canonical: "inç",
    units: [
      { id: "inç", symbols: ["inc", "inch", "inches", "in", "inc.", '"', "''", "”", "″"], toCanonical: "1" },
      {
        id: "cm",
        symbols: ["cm", "santimetre", "santim"],
        toCanonical: new Decimal(1).div("2.54").toString(),
      },
      { id: "mm", symbols: ["mm", "milimetre"], toCanonical: new Decimal(1).div("25.4").toString() },
    ],
  },
  mass_kg: {
    id: "mass_kg",
    canonical: "kg",
    units: [
      { id: "kg", symbols: ["kg", "kilogram", "kilo", "kgs"], toCanonical: "1" },
      { id: "g", symbols: ["g", "gr", "gram", "grams"], toCanonical: "0.001" },
      { id: "lb", symbols: ["lb", "lbs", "pound", "pounds"], toCanonical: "0.45359237" },
    ],
  },
  frequency_hz: {
    id: "frequency_hz",
    canonical: "Hz",
    units: [
      { id: "Hz", symbols: ["hz", "hertz"], toCanonical: "1" },
      { id: "kHz", symbols: ["khz"], toCanonical: "1000" },
    ],
  },
  power_w: {
    id: "power_w",
    canonical: "W",
    units: [
      { id: "W", symbols: ["w", "watt", "vat"], toCanonical: "1" },
      { id: "kW", symbols: ["kw", "kilowatt"], toCanonical: "1000" },
    ],
  },
  volume_ml: {
    id: "volume_ml",
    canonical: "ml",
    units: [
      { id: "ml", symbols: ["ml", "mililitre", "milliliter", "millilitre"], toCanonical: "1" },
      { id: "cl", symbols: ["cl", "santilitre"], toCanonical: "10" },
      { id: "l", symbols: ["l", "lt", "litre", "liter"], toCanonical: "1000" },
    ],
  },
} as const satisfies Record<string, UnitSystem>;

export type UnitSystemId = keyof typeof UNIT_SYSTEMS;

/** Every symbol of every system, used to tell "unknown word" from "unit of another system". */
const ALL_SYMBOLS = new Set<string>(
  Object.values(UNIT_SYSTEMS).flatMap((s) => s.units.flatMap((u) => [...u.symbols])),
);

export function isKnownUnitSymbol(symbol: string): boolean {
  return ALL_SYMBOLS.has(symbol);
}

export function findUnit(system: UnitSystem, symbol: string): UnitDef | undefined {
  return system.units.find((u) => u.symbols.includes(symbol));
}

/** Per-attribute rules: which unit system, plausible range (canonical unit) and precision. */
export type NumberRule = {
  system: UnitSystemId;
  min: string;
  max: string;
  integer?: boolean;
  decimals: number;
  /** false: a number without unit is only a suggestion (e.g. storage "1" could mean 1 TB). */
  assumeUnit: boolean;
};

export const NUMBER_RULES: Readonly<Record<string, NumberRule>> = {
  ram: { system: "data_binary", min: "1", max: "512", integer: true, decimals: 0, assumeUnit: true },
  storage_capacity: { system: "data_decimal", min: "1", max: "100000", decimals: 2, assumeUnit: false },
  screen_size: { system: "length_inch", min: "3", max: "120", decimals: 1, assumeUnit: true },
  refresh_rate: {
    system: "frequency_hz",
    min: "24",
    max: "1000",
    integer: true,
    decimals: 0,
    assumeUnit: true,
  },
  weight: { system: "mass_kg", min: "0.01", max: "100", decimals: 3, assumeUnit: true },
  power_watt: { system: "power_w", min: "0.1", max: "10000", decimals: 1, assumeUnit: true },
  volume_ml: { system: "volume_ml", min: "1", max: "20000", decimals: 1, assumeUnit: true },
};

/** Converts to the system's canonical unit and rounds to the rule's precision (half up). */
export function toCanonical(
  value: Decimal,
  unit: UnitDef,
  rule: NumberRule,
): { value: Decimal; exact: boolean } {
  const converted = value.times(unit.toCanonical);
  const rounded = converted.toDecimalPlaces(rule.decimals, Decimal.ROUND_HALF_UP);
  return { value: rounded, exact: rounded.equals(converted) };
}

/** Rule id fragment: "mb_to_gb", "cm_to_inc"; empty when already canonical. */
export function conversionId(unit: UnitDef, system: UnitSystem): string {
  if (unit.id === system.canonical) return "";
  const slug = (s: string) => s.toLowerCase().replace("ç", "c");
  return `${slug(unit.id)}_to_${slug(system.canonical)}`;
}
