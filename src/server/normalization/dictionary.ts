import { foldText } from "./text";
import type { DictionaryAlias, DictionaryAttribute, NormalizationDictionary } from "./types";

// Default alias dictionary, seeded into the attribute_alias table (admins can extend it there).
// Aliases are written folded (lowercase, no accents, separators as spaces). The attribute key and
// its label are always aliases too (added by buildDictionary).
//
// Note on "bellek": on its own it means RAM, but "dahili bellek" (phones/tablets) is internal
// storage. Matching prefers the longest alias, so "dahili bellek" wins over "bellek".
export const DEFAULT_ALIASES: Readonly<Record<string, readonly string[]>> = {
  ram: [
    "ram",
    "ram kapasitesi",
    "ram bellek",
    "ram boyutu",
    "sistem bellegi",
    "memory",
    "system memory",
    "calisma bellegi",
    "ana bellek",
  ],
  storage_capacity: [
    "depolama",
    "depolama kapasitesi",
    "dahili depolama",
    "dahili hafiza",
    "dahili bellek",
    "hafiza",
    "storage",
    "storage capacity",
    "disk",
    "disk kapasitesi",
    "ssd",
    "ssd kapasitesi",
    "hdd",
    "harddisk",
    "hard disk",
    "emmc",
    "rom",
  ],
  cpu_model: ["islemci", "islemci modeli", "cpu", "processor", "yonga seti", "chipset"],
  gpu_model: ["ekran karti", "grafik karti", "gpu", "graphics", "grafik islemci"],
  screen_size: [
    "ekran",
    "ekran boyutu",
    "ekran buyuklugu",
    "ekran olcusu",
    "screen",
    "screen size",
    "display",
    "display size",
    "diyagonal",
  ],
  refresh_rate: ["yenileme hizi", "ekran yenileme hizi", "refresh rate", "tazeleme hizi"],
  panel_type: ["panel", "panel tipi", "panel turu", "ekran teknolojisi", "panel type"],
  weight: ["agirlik", "weight", "urun agirligi", "net agirlik"],
  color: ["renk", "color", "colour", "renk secenegi"],
  energy_class: ["enerji sinifi", "enerji verimlilik sinifi", "energy class", "enerji etiketi"],
  has_5g: ["5g", "5g destegi", "5g uyumlu", "5g support"],
  size: ["beden", "size", "olcu"],
  fabric_type: ["kumas", "kumas tipi", "materyal", "malzeme", "fabric", "material"],
  volume_ml: ["hacim", "volume", "icerik miktari", "kapasite ml"],
  skin_type: ["cilt tipi", "skin type", "cilt"],
  power_watt: ["guc", "power", "motor gucu", "guc tuketimi"],
  is_rechargeable: ["sarjli", "sarj edilebilir", "rechargeable", "kablosuz kullanim"],
  eco_friendly: ["cevre dostu", "eco friendly", "ekolojik", "dogaya duyarli"],
};

// Aliases that mean different things in different categories. In laptops "Bellek" is RAM; in
// phones and tablets sellers use it for internal storage as often as for RAM, so there it stays
// unknown and goes to review instead of being guessed. Keyed by category slug.
export const CATEGORY_ALIASES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "dizustu-bilgisayar": { bellek: "ram", "bellek kapasitesi": "ram", "bellek boyutu": "ram" },
};

// Value synonyms for ENUM attributes (folded synonym → allowed value). Matching against the
// allowed values themselves (folded) is always done first.
export const VALUE_ALIASES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  color: {
    black: "Siyah",
    "uzay siyahi": "Siyah",
    gray: "Gri",
    grey: "Gri",
    "uzay grisi": "Gri",
    "space gray": "Gri",
    silver: "Gümüş",
    white: "Beyaz",
    blue: "Mavi",
    green: "Yeşil",
    beige: "Bej",
    navy: "Lacivert",
    "navy blue": "Lacivert",
    "lacivert mavi": "Lacivert",
    khaki: "Haki",
  },
  panel_type: {
    "ips lcd": "IPS",
    "ips panel": "IPS",
    amoled: "OLED",
    "super amoled": "OLED",
    "va panel": "VA",
    "tn panel": "TN",
  },
  size: {
    small: "S",
    medium: "M",
    large: "L",
    "x large": "XL",
    "extra large": "XL",
    "2xl": "XXL",
    "xx large": "XXL",
    "x small": "XS",
    "extra small": "XS",
    "tek beden": "Standart",
    standard: "Standart",
    "one size": "Standart",
  },
  fabric_type: {
    pamuk: "%100 Pamuk",
    "100 pamuk": "%100 Pamuk",
    "100 cotton": "%100 Pamuk",
    cotton: "%100 Pamuk",
    linen: "Keten",
    "yun karisim": "Yün Karışımlı",
    "wool blend": "Yün Karışımlı",
    knit: "Triko",
  },
  skin_type: {
    "tum cilt tipleri": "Tüm Ciltler",
    "her cilt tipi": "Tüm Ciltler",
    "all skin types": "Tüm Ciltler",
    dry: "Kuru",
    oily: "Yağlı",
    combination: "Karma",
    "karma cilt": "Karma",
    sensitive: "Hassas",
    "hassas cilt": "Hassas",
    "kuru cilt": "Kuru",
    "yagli cilt": "Yağlı",
  },
  energy_class: Object.fromEntries(
    ["A", "B", "C", "D", "E", "F", "G"].flatMap((c) => {
      const l = c.toLowerCase();
      return [
        [`${l} sinifi`, c],
        [`${l} enerji sinifi`, c],
        [`class ${l}`, c],
      ];
    }),
  ),
};

export const BOOLEAN_TRUE = [
  "var",
  "evet",
  "yes",
  "true",
  "1",
  "mevcut",
  "destekli",
  "destekliyor",
  "desteklenir",
  "uyumlu",
  "✓",
];
export const BOOLEAN_FALSE = [
  "yok",
  "hayir",
  "no",
  "false",
  "0",
  "desteklemiyor",
  "desteklenmez",
  "mevcut degil",
  "destegi yok",
  "✗",
];

/** Builds the in-memory dictionary. Keys and labels become global aliases automatically. */
export function buildDictionary(
  attributes: readonly DictionaryAttribute[],
  aliases: readonly DictionaryAlias[],
): NormalizationDictionary {
  const byKey = new Map(attributes.map((a) => [a.key, a]));
  const seen = new Set<string>();
  const all: DictionaryAlias[] = [];
  const push = (a: DictionaryAlias) => {
    const id = `${a.alias}\u0000${a.categoryId ?? ""}`;
    if (!byKey.has(a.key) || !a.alias || seen.has(id)) return;
    seen.add(id);
    all.push(a);
  };
  for (const a of aliases) push({ ...a, alias: foldText(a.alias) });
  for (const a of attributes) {
    push({ alias: foldText(a.key), key: a.key, categoryId: null });
    push({ alias: foldText(a.label), key: a.key, categoryId: null });
  }
  return { attributes: byKey, aliases: all };
}

/** DEFAULT_ALIASES and CATEGORY_ALIASES as rows; `categoryIdOf` maps a category slug to its id. */
export function defaultAliasRows(categoryIdOf: (slug: string) => string | undefined): DictionaryAlias[] {
  const global = Object.entries(DEFAULT_ALIASES).flatMap(([key, list]) =>
    list.map((alias) => ({ alias: foldText(alias), key, categoryId: null })),
  );
  const scoped = Object.entries(CATEGORY_ALIASES).flatMap(([slug, map]) => {
    const categoryId = categoryIdOf(slug);
    return categoryId
      ? Object.entries(map).map(([alias, key]) => ({ alias: foldText(alias), key, categoryId }))
      : [];
  });
  return [...global, ...scoped];
}
