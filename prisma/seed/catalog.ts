import type { AttributeDataType, PrismaClient, UnitFamily } from "../../src/generated/prisma/client";
import { slugify } from "../../src/lib/slug";

// DEMO catalog. Brands, sellers and products are fictional; real trademarks are avoided on purpose.
// Deterministic (seeded PRNG) and idempotent: re-running upserts catalog rows and never duplicates
// listings or their price history.

export const categories = [
  { slug: "dizustu-bilgisayar", name: "Dizüstü Bilgisayar", sortOrder: 10, image: "laptop" },
  { slug: "akilli-telefon", name: "Akıllı Telefon", sortOrder: 20, image: "phone" },
  { slug: "tablet", name: "Tablet", sortOrder: 30, image: "tablet" },
  { slug: "monitor", name: "Monitör & Görüntü", sortOrder: 40, image: "monitor" },
  { slug: "kisisel-bakim", name: "Kişisel Bakım", sortOrder: 50, image: "care" },
  { slug: "giyim-moda", name: "Giyim & Moda", sortOrder: 60, image: "fashion" },
  { slug: "kozmetik-makyaj", name: "Makyaj & Kozmetik", sortOrder: 70, image: "cosmetics" },
  { slug: "ev-bakim-temizlik", name: "Ev Bakım & Temizlik", sortOrder: 80, image: "homecare" },
] as const;

export const brands = [
  // Teknoloji
  { slug: "novabyte", name: "Novabyte" },
  { slug: "kuzey-teknoloji", name: "Kuzey Teknoloji" },
  { slug: "pera-elektronik", name: "Pera Elektronik" },
  { slug: "lumio", name: "Lumio" },
  { slug: "ada-mobil", name: "Ada Mobil" },
  { slug: "vira", name: "Vira" },
  // Kişisel Bakım
  { slug: "silkcare", name: "SilkCare" },
  { slug: "dermapure", name: "DermaPure" },
  { slug: "barberpro", name: "BarberPro" },
  { slug: "botanica", name: "Botanica" },
  // Giyim & Moda
  { slug: "urbanwear", name: "UrbanWear" },
  { slug: "nordic-knit", name: "Nordic Knit" },
  { slug: "denimco", name: "Denim & Co" },
  { slug: "peramoda", name: "Pera Moda" },
  // Makyaj & Kozmetik
  { slug: "glowlab", name: "GlowLab" },
  { slug: "velvet-touch", name: "Velvet Touch" },
  { slug: "auracosmetics", name: "Aura Cosmetics" },
  // Ev Bakım & Temizlik
  { slug: "cleantech", name: "CleanTech" },
  { slug: "biopure", name: "BioPure" },
  { slug: "homecare-pro", name: "HomeCare Pro" },
  { slug: "ecofresh", name: "EcoFresh" },
] as const;

type AttrSeed = {
  key: string;
  label: string;
  dataType: AttributeDataType;
  unitFamily?: UnitFamily;
  canonicalUnit?: string;
  allowedValues?: string[];
};

const COLORS = ["Siyah", "Gri", "Gümüş", "Beyaz", "Mavi", "Yeşil", "Bej", "Lacivert", "Haki"];

export const attributes: AttrSeed[] = [
  { key: "ram", label: "RAM", dataType: "NUMBER", unitFamily: "DATA_SIZE", canonicalUnit: "GB" },
  {
    key: "storage_capacity",
    label: "Depolama",
    dataType: "NUMBER",
    unitFamily: "DATA_SIZE",
    canonicalUnit: "GB",
  },
  { key: "cpu_model", label: "İşlemci", dataType: "TEXT" },
  { key: "gpu_model", label: "Ekran kartı", dataType: "TEXT" },
  {
    key: "screen_size",
    label: "Ekran boyutu",
    dataType: "NUMBER",
    unitFamily: "LENGTH",
    canonicalUnit: "inç",
  },
  {
    key: "refresh_rate",
    label: "Yenileme hızı",
    dataType: "NUMBER",
    unitFamily: "FREQUENCY",
    canonicalUnit: "Hz",
  },
  {
    key: "panel_type",
    label: "Panel tipi",
    dataType: "ENUM",
    allowedValues: ["IPS", "VA", "OLED", "QD-OLED", "TN"],
  },
  { key: "weight", label: "Ağırlık", dataType: "NUMBER", unitFamily: "MASS", canonicalUnit: "kg" },
  { key: "color", label: "Renk", dataType: "ENUM", allowedValues: COLORS },
  {
    key: "energy_class",
    label: "Enerji sınıfı",
    dataType: "ENUM",
    allowedValues: ["A", "B", "C", "D", "E", "F", "G"],
  },
  { key: "has_5g", label: "5G desteği", dataType: "BOOLEAN" },
  // Yeni Alanlar
  {
    key: "size",
    label: "Beden",
    dataType: "ENUM",
    allowedValues: ["XS", "S", "M", "L", "XL", "XXL", "Standart"],
  },
  {
    key: "fabric_type",
    label: "Kumaş",
    dataType: "ENUM",
    allowedValues: ["%100 Pamuk", "Keten", "Denim", "Yün Karışımlı", "Polyester", "Triko"],
  },
  { key: "volume_ml", label: "Hacim", dataType: "NUMBER", unitFamily: "NONE", canonicalUnit: "ml" },
  {
    key: "skin_type",
    label: "Cilt Tipi",
    dataType: "ENUM",
    allowedValues: ["Tüm Ciltler", "Kuru", "Yağlı", "Karma", "Hassas"],
  },
  { key: "power_watt", label: "Güç", dataType: "NUMBER", unitFamily: "POWER", canonicalUnit: "W" },
  { key: "is_rechargeable", label: "Şarjlı", dataType: "BOOLEAN" },
  { key: "eco_friendly", label: "Çevre Dostu", dataType: "BOOLEAN" },
];

export const categoryAttributes: Record<(typeof categories)[number]["slug"], [string, boolean, boolean][]> = {
  "dizustu-bilgisayar": [
    ["ram", true, true],
    ["storage_capacity", true, true],
    ["cpu_model", true, false],
    ["gpu_model", false, false],
    ["screen_size", true, false],
    ["weight", false, false],
    ["color", true, false],
  ],
  "akilli-telefon": [
    ["ram", true, true],
    ["storage_capacity", true, true],
    ["screen_size", true, false],
    ["refresh_rate", false, false],
    ["has_5g", true, false],
    ["color", true, false],
  ],
  tablet: [
    ["ram", true, false],
    ["storage_capacity", true, true],
    ["screen_size", true, false],
    ["color", true, false],
  ],
  monitor: [
    ["screen_size", true, true],
    ["refresh_rate", true, false],
    ["panel_type", true, false],
    ["energy_class", true, false],
  ],
  "kisisel-bakim": [
    ["power_watt", true, false],
    ["is_rechargeable", true, false],
    ["skin_type", true, false],
    ["color", true, false],
  ],
  "giyim-moda": [
    ["size", true, true],
    ["fabric_type", true, true],
    ["color", true, true],
  ],
  "kozmetik-makyaj": [
    ["volume_ml", true, false],
    ["skin_type", true, true],
    ["color", true, false],
  ],
  "ev-bakim-temizlik": [
    ["power_watt", true, false],
    ["volume_ml", true, false],
    ["eco_friendly", true, false],
    ["is_rechargeable", true, false],
  ],
};

export const sellers = [
  {
    slug: "anadolu-teknoloji",
    name: "Anadolu Teknoloji Mağazası",
    contactEmail: "iletisim@anadolu-teknoloji.test",
  },
  {
    slug: "bogazici-elektronik",
    name: "Boğaziçi Elektronik",
    contactEmail: "destek@bogazici-elektronik.test",
  },
  { slug: "kapadokya-dijital", name: "Kapadokya Dijital", contactEmail: "info@kapadokya-dijital.test" },
  { slug: "ege-bilisim", name: "Ege Bilişim", contactEmail: "satis@ege-bilisim.test" },
  { slug: "marmara-market", name: "Marmara Market", contactEmail: "merhaba@marmara-market.test" },
  { slug: "trend-kozmetik", name: "Trend Kozmetik & Bakım", contactEmail: "destek@trend-kozmetik.test" },
  { slug: "moda-dunyasi", name: "Moda Dünyası Mağazacılık", contactEmail: "siparis@moda-dunyasi.test" },
  { slug: "ev-yasam-market", name: "Ev & Yaşam Pazaryeri", contactEmail: "iletisim@ev-yasam.test" },
] as const;

function productName(brandSlug: string, model: string, suffix = ""): string {
  const brand = brands.find((b) => b.slug === brandSlug)!.name;
  const base = model.startsWith(brand) ? model : `${brand} ${model}`;
  return suffix ? `${base} ${suffix}` : base;
}

/** Power and charging values only for electric items; a 0 W product simply has neither. */
function electricSpecs(item: { power: number; rec: boolean }): VariantSeed["values"] {
  return item.power > 0 ? { power_watt: item.power, is_rechargeable: item.rec } : {};
}

export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type VariantSeed = {
  suffix: string;
  name: string;
  values: Record<string, string | boolean | number | { value: number; display: string }>;
  basePrice: number;
};

export type ProductSeed = {
  slug: string;
  name: string;
  category: string;
  brand: string;
  warrantyMonths: number | null;
  description: string;
  variants: VariantSeed[];
};

// ---------------------------------------------------------------------------
// 1. Dizüstü Bilgisayar (35 Ürün)
// ---------------------------------------------------------------------------
function laptops(): ProductSeed[] {
  const brandList = ["novabyte", "kuzey-teknoloji", "pera-elektronik", "lumio", "vira"] as const;
  const models = [
    { name: "Aero 14", cpu: "Octa 7 H", screen: "14", base: 32000 },
    { name: "Aero 15", cpu: "Octa 7 H", screen: "15.6", base: 34500 },
    { name: "Aero 16 OLED", cpu: "Octa 9 H", screen: "16", base: 49000 },
    { name: "Forge 15", cpu: "Hexa 5 H", screen: "15.6", base: 38000 },
    { name: "Forge 16 Pro", cpu: "Octa 9 HX", screen: "16", base: 56000 },
    { name: "Forge 17 Ultra", cpu: "Octa 9 HX", screen: "17.3", base: 68000 },
    { name: "Neo 14", cpu: "Quad 3 U", screen: "14", base: 22000 },
    { name: "Neo 15 Air", cpu: "Hexa 5 U", screen: "15.6", base: 26000 },
    { name: "Kutup 14", cpu: "Hexa 5 U", screen: "14", base: 23500 },
    { name: "Kutup 15", cpu: "Hexa 5 U", screen: "15.6", base: 24000 },
    { name: "Kutup 16 Max", cpu: "Octa 7 H", screen: "16", base: 36000 },
    { name: "Kutup Pro 14", cpu: "Octa 7 U", screen: "14", base: 36500 },
    { name: "Kutup Pro 16", cpu: "Octa 9 H", screen: "16", base: 51000 },
    { name: "Zirve 14", cpu: "Quad 3 U", screen: "14", base: 19500 },
    { name: "Zirve 15 Studio", cpu: "Octa 7 H", screen: "15.6", base: 37500 },
    { name: "Zirve 16 Gaming", cpu: "Octa 9 HX", screen: "16", base: 59000 },
    { name: "Galata 13", cpu: "Quad 3 U", screen: "13.3", base: 18500 },
    { name: "Galata 14 Slim", cpu: "Hexa 5 U", screen: "14", base: 23000 },
    { name: "Galata Studio 15", cpu: "Octa 7 H", screen: "15.6", base: 42000 },
    { name: "Galata Studio 16", cpu: "Octa 9 H", screen: "16", base: 61000 },
    { name: "Beyoglu 14", cpu: "Hexa 5 U", screen: "14", base: 25500 },
    { name: "Beyoglu 15 Pro", cpu: "Octa 7 H", screen: "15.6", base: 39000 },
    { name: "Lumio Book 13", cpu: "Quad 3 U", screen: "13.3", base: 19900 },
    { name: "Lumio Book 14", cpu: "Hexa 5 U", screen: "14", base: 24500 },
    { name: "Lumio Book 15", cpu: "Hexa 5 H", screen: "15.6", base: 29500 },
    { name: "Lumio Book 16 Pro", cpu: "Octa 7 H", screen: "16", base: 45000 },
    { name: "Lumio Flex 13", cpu: "Quad 3 U", screen: "13.3", base: 21000 },
    { name: "Lumio Flex 14 2in1", cpu: "Hexa 5 U", screen: "14", base: 27500 },
    { name: "Lumio Air 13", cpu: "Hexa 5 U", screen: "13.3", base: 28000 },
    { name: "Vira Slim 13", cpu: "Quad 3 U", screen: "13.3", base: 22500 },
    { name: "Vira Slim 14", cpu: "Octa 7 U", screen: "14", base: 34000 },
    { name: "Vira Slim 15", cpu: "Octa 7 H", screen: "15.6", base: 37000 },
    { name: "Vira Gamer 15", cpu: "Hexa 5 H", screen: "15.6", base: 41000 },
    { name: "Vira Gamer 16", cpu: "Octa 7 H", screen: "16", base: 52000 },
    { name: "Vira Gamer 17 Pro", cpu: "Octa 9 HX", screen: "17.3", base: 74000 },
  ];

  return models.map((m, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${m.name}-laptop`);
    return {
      slug,
      name: productName(brand, m.name, "Dizüstü Bilgisayar"),
      category: "dizustu-bilgisayar",
      brand,
      warrantyMonths: 24,
      description: `${m.name}, ${m.screen} inç ekran ve ${m.cpu} yüksek performanslı işlemciye sahip dizüstü bilgisayar.`,
      variants: [
        {
          suffix: "8-256",
          name: "8 GB / 256 GB SSD",
          basePrice: m.base,
          values: {
            ram: 8,
            storage_capacity: 256,
            cpu_model: m.cpu,
            screen_size: Number(m.screen),
            color: COLORS[i % 4]!,
          },
        },
        {
          suffix: "16-512",
          name: "16 GB / 512 GB SSD",
          basePrice: m.base + 5500,
          values: {
            ram: 16,
            storage_capacity: 512,
            cpu_model: m.cpu,
            screen_size: Number(m.screen),
            color: COLORS[(i + 1) % 4]!,
          },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 2. Akıllı Telefon (35 Ürün)
// ---------------------------------------------------------------------------
function phones(): ProductSeed[] {
  const brandList = ["ada-mobil", "lumio", "kuzey-teknoloji", "vira", "novabyte"] as const;
  const models = [
    { name: "Ada X1", screen: "6.1", base: 21000 },
    { name: "Ada X1 Pro", screen: "6.7", base: 33000 },
    { name: "Ada X2", screen: "6.3", base: 24500 },
    { name: "Ada X2 Pro Ultra", screen: "6.8", base: 39000 },
    { name: "Ada Lite 1", screen: "6.5", base: 9500 },
    { name: "Ada Lite 2", screen: "6.6", base: 11000 },
    { name: "Ada Play 5G", screen: "6.7", base: 16000 },
    { name: "Lumio Phone 7", screen: "6.2", base: 13500 },
    { name: "Lumio Phone 8", screen: "6.4", base: 17500 },
    { name: "Lumio Phone 8 Mini", screen: "5.9", base: 14000 },
    { name: "Lumio Phone 9", screen: "6.5", base: 22000 },
    { name: "Lumio Phone 9 Pro", screen: "6.7", base: 31000 },
    { name: "Lumio Ultra Max", screen: "6.8", base: 41000 },
    { name: "Kuzey K3", screen: "6.4", base: 6500 },
    { name: "Kuzey K5", screen: "6.6", base: 8200 },
    { name: "Kuzey K7", screen: "6.67", base: 14500 },
    { name: "Kuzey K9", screen: "6.8", base: 27500 },
    { name: "Kuzey K9 Pro", screen: "6.8", base: 35000 },
    { name: "Kuzey Apex 5G", screen: "6.7", base: 29000 },
    { name: "Kuzey Note 10", screen: "6.9", base: 23000 },
    { name: "Vira One", screen: "6.3", base: 24500 },
    { name: "Vira One Pro", screen: "6.7", base: 34000 },
    { name: "Vira Ultra", screen: "6.8", base: 43000 },
    { name: "Vira Spark", screen: "6.5", base: 11500 },
    { name: "Vira Max 5G", screen: "6.7", base: 18500 },
    { name: "Vira Prime", screen: "6.6", base: 26000 },
    { name: "Vira Core", screen: "6.4", base: 9200 },
    { name: "Novabyte Pulse", screen: "6.5", base: 19900 },
    { name: "Novabyte Pulse Pro", screen: "6.7", base: 28500 },
    { name: "Novabyte Core 5G", screen: "6.6", base: 15500 },
    { name: "Novabyte Titan", screen: "6.8", base: 38000 },
    { name: "Pera Mobil S", screen: "6.2", base: 6900 },
    { name: "Pera Mobil Pro", screen: "6.6", base: 12500 },
    { name: "Pera Mobil Lite", screen: "6.1", base: 5900 },
    { name: "Pera Mobil Max 5G", screen: "6.7", base: 17000 },
  ];

  return models.map((m, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${m.name}-telefon`);
    return {
      slug,
      name: productName(brand, m.name),
      category: "akilli-telefon",
      brand,
      warrantyMonths: 24,
      description: `${m.name}, ${m.screen} inç ekran ve 120Hz yenileme hızlı akıllı telefon.`,
      variants: [
        {
          suffix: "128gb",
          name: "128 GB Depolama",
          basePrice: m.base,
          values: {
            ram: 8,
            storage_capacity: 128,
            screen_size: Number(m.screen),
            has_5g: true,
            color: COLORS[i % 5]!,
          },
        },
        {
          suffix: "256gb",
          name: "256 GB Depolama",
          basePrice: m.base + 3500,
          values: {
            ram: 8,
            storage_capacity: 256,
            screen_size: Number(m.screen),
            has_5g: true,
            color: COLORS[(i + 1) % 5]!,
          },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 3. Tablet (25 Ürün)
// ---------------------------------------------------------------------------
function tablets(): ProductSeed[] {
  const brandList = ["lumio", "kuzey-teknoloji", "ada-mobil", "novabyte", "pera-elektronik"] as const;
  const models = [
    { name: "Tab 10", screen: "10.1", base: 6500 },
    { name: "Tab 11", screen: "11.0", base: 8900 },
    { name: "Tab 12 Pro", screen: "12.4", base: 14500 },
    { name: "Tab Pro 11", screen: "11.2", base: 16000 },
    { name: "Tab Studio 13", screen: "13.0", base: 21500 },
    { name: "Kuzey Tab 8", screen: "8.7", base: 4500 },
    { name: "Kuzey Tab 10", screen: "10.4", base: 7200 },
    { name: "Kuzey Tab 10 Pro", screen: "10.9", base: 11000 },
    { name: "Kuzey Tab 12", screen: "12.0", base: 15500 },
    { name: "Kuzey Tab Air", screen: "10.5", base: 9800 },
    { name: "Ada Tab 8", screen: "8.4", base: 5100 },
    { name: "Ada Tab 10", screen: "10.1", base: 6900 },
    { name: "Ada Tab 10 Lite", screen: "10.1", base: 5500 },
    { name: "Ada Tab Pro 11", screen: "11.0", base: 13500 },
    { name: "Ada Tab Ultra", screen: "12.6", base: 18900 },
    { name: "Pad 10", screen: "10.2", base: 7800 },
    { name: "Pad 11 Pro", screen: "11.0", base: 12500 },
    { name: "Pad 12 Max", screen: "12.4", base: 17500 },
    { name: "Canvas 13", screen: "13.3", base: 22000 },
    { name: "Slate 10", screen: "10.5", base: 8500 },
    { name: "Pera Tab 10", screen: "10.1", base: 5900 },
    { name: "Pera Tab 11 Pro", screen: "11.0", base: 9900 },
    { name: "Pera Tab Lite", screen: "8.7", base: 4200 },
    { name: "Vira Pad 10", screen: "10.4", base: 8200 },
    { name: "Vira Pad Pro 12", screen: "12.0", base: 16500 },
  ];

  return models.map((m, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${m.name}-tablet`);
    return {
      slug,
      name: productName(brand, m.name, "Tablet"),
      category: "tablet",
      brand,
      warrantyMonths: 24,
      description: `${m.name}, ${m.screen} inç IPS ekranlı hafif ve güçlü tablet.`,
      variants: [
        {
          suffix: "std",
          name: "64 GB Standart",
          basePrice: m.base,
          values: { ram: 4, storage_capacity: 64, screen_size: Number(m.screen), color: COLORS[i % 3]! },
        },
        {
          suffix: "pro",
          name: "128 GB Genişletilmiş",
          basePrice: m.base + 2200,
          values: {
            ram: 6,
            storage_capacity: 128,
            screen_size: Number(m.screen),
            color: COLORS[(i + 1) % 3]!,
          },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 4. Monitör (25 Ürün)
// ---------------------------------------------------------------------------
function monitors(): ProductSeed[] {
  const brandList = ["pera-elektronik", "kuzey-teknoloji", "vira", "novabyte", "lumio"] as const;
  const models = [
    { name: "Vision 24", screen: "23.8", hz: "100", panel: "IPS", base: 3600 },
    { name: "Vision 27", screen: "27.0", hz: "144", panel: "IPS", base: 5800 },
    { name: "Vision 32 4K", screen: "31.5", hz: "60", panel: "VA", base: 8900 },
    { name: "Studio 27 Pro", screen: "27.0", hz: "75", panel: "IPS", base: 7400 },
    { name: "Studio 34 Ultra", screen: "34.0", hz: "144", panel: "VA", base: 12500 },
    { name: "Kuzey Ekran 24", screen: "23.8", hz: "75", panel: "IPS", base: 3100 },
    { name: "Kuzey Ekran 27", screen: "27.0", hz: "100", panel: "IPS", base: 4900 },
    { name: "Kuzey Pro 27 2K", screen: "27.0", hz: "165", panel: "IPS", base: 7900 },
    { name: "Kuzey Curve 32", screen: "31.5", hz: "165", panel: "VA", base: 8500 },
    { name: "Kuzey UltraWide 34", screen: "34.0", hz: "144", panel: "VA", base: 11900 },
    { name: "Vira View 24", screen: "24.0", hz: "144", panel: "IPS", base: 4200 },
    { name: "Vira View 27", screen: "27.0", hz: "180", panel: "IPS", base: 6400 },
    { name: "Vira Gamer 27 2K", screen: "27.0", hz: "240", panel: "IPS", base: 9800 },
    { name: "Vira Gamer 32 Curve", screen: "31.5", hz: "240", panel: "VA", base: 12900 },
    { name: "Vira Ultrawide 49 Dual", screen: "49.0", hz: "144", panel: "VA", base: 28500 },
    { name: "Horizon 24", screen: "23.8", hz: "100", panel: "IPS", base: 3400 },
    { name: "Horizon 27", screen: "27.0", hz: "144", panel: "IPS", base: 5600 },
    { name: "Apex 27 Pro", screen: "27.0", hz: "180", panel: "IPS", base: 8200 },
    { name: "Apex 32 4K", screen: "31.5", hz: "144", panel: "IPS", base: 14500 },
    { name: "OLED 34 Gaming", screen: "34.0", hz: "175", panel: "OLED", base: 26000 },
    { name: "Lumio Display 24", screen: "23.8", hz: "75", panel: "IPS", base: 3200 },
    { name: "Lumio Display 27", screen: "27.0", hz: "100", panel: "IPS", base: 5100 },
    { name: "Lumio Canvas 27 2K", screen: "27.0", hz: "75", panel: "IPS", base: 6900 },
    { name: "Lumio Ultra 32", screen: "31.5", hz: "60", panel: "VA", base: 8100 },
    { name: "Lumio 4K Studio 32", screen: "31.5", hz: "120", panel: "IPS", base: 15900 },
  ];

  return models.map((m, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${m.name}-monitor`);
    return {
      slug,
      name: productName(brand, m.name, "Monitör"),
      category: "monitor",
      brand,
      warrantyMonths: 36,
      description: `${m.name}, ${m.screen} inç ${m.hz}Hz ${m.panel} panelli yüksek çözünürlüklü monitör.`,
      variants: [
        {
          suffix: "std",
          name: "Standart",
          basePrice: m.base,
          values: {
            screen_size: Number(m.screen),
            refresh_rate: Number(m.hz),
            panel_type: m.panel,
            energy_class: "A",
          },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 5. Kişisel Bakım (50 Ürün)
// ---------------------------------------------------------------------------
function personalCare(): ProductSeed[] {
  const brandList = ["silkcare", "dermapure", "barberpro", "botanica"] as const;
  const items = [
    { name: "İyonik Saç Kurutma Makinesi 2200W", base: 1250, power: 2200, rec: false },
    { name: "Titanyum Plaka Saç Düzleştirici", base: 980, power: 55, rec: false },
    { name: "Otomatik Dönen Seramik Saç Maşası", base: 1450, power: 45, rec: false },
    { name: "Lazer Epilasyon Cihazı IPL 500k Atım", base: 4200, power: 36, rec: true },
    { name: "Ultrasonik Yüz Temizleme ve Masaj Fırçası", base: 650, power: 5, rec: true },
    { name: "Şarjlı Profesyonel Tırnak Bakım Seti", base: 490, power: 10, rec: true },
    { name: "Buharlı İyonik Cilt Bakım Cihazı", base: 1100, power: 280, rec: false },
    { name: "Vakumlu Gözenek Temizleme Cihazı", base: 580, power: 5, rec: true },
    { name: "LED Işıklı Dokunmatik Makyaj Aynası", base: 450, power: 8, rec: true },
    { name: "Akıllı Bluetooth Vücut Analiz Tartısı", base: 790, power: 3, rec: false },
    { name: "Sıcak Hava Üflemeli Saç Şekillendirici", base: 1650, power: 1000, rec: false },
    { name: "Yüz Masaj ve Sıkılaştırma Aleti", base: 890, power: 7, rec: true },
    { name: "C Vitamini Aydınlatıcı Canlandırıcı Serum", base: 340, power: 0, rec: false },
    { name: "Hyaluronik Asit %2 Nem Serumu", base: 290, power: 0, rec: false },
    { name: "SPF 50+ Leke Karşıtı Güneş Koruyucu Krem", base: 380, power: 0, rec: false },
    { name: "Retinol %1 Yaşlanma Karşıtı Gece Kremi", base: 460, power: 0, rec: false },
    { name: "Salisilik Asit %2 Gözenek Sıkılaştırıcı Tonik", base: 260, power: 0, rec: false },
    { name: "Kafeinli Aydınlatıcı Göz Çevresi Bakım Kremi", base: 320, power: 0, rec: false },
    { name: "Yoğun Nemlendirici Seramidli Vücut Losyonu", base: 280, power: 0, rec: false },
    { name: "Centella Yatıştırıcı Yüz Yıkama Jeli", base: 220, power: 0, rec: false },
    { name: "Kolajen Peptit Dolgunlaştırıcı Yüz Kremi", base: 520, power: 0, rec: false },
    { name: "Niasinamid %10 Sebum Dengeleyici Serum", base: 310, power: 0, rec: false },
    { name: "Peptit Kompleksli Onarıcı Bariyer Kremi", base: 440, power: 0, rec: false },
    { name: "Yoğun Onarıcı Dudak Bakım Balmı", base: 140, power: 0, rec: false },
    { name: "Glikolik Asit %7 Aydınlatıcı Cilt Toniği", base: 290, power: 0, rec: false },
    { name: "Şarjlı Sakal Kesme ve Şekillendirme Makinesi", base: 890, power: 10, rec: true },
    { name: "Islak ve Kuru Döner Başlıklı Tıraş Makinesi", base: 1750, power: 15, rec: true },
    { name: "14'ü 1 Arada Erkek Kişisel Bakım Kiti", base: 1490, power: 12, rec: true },
    { name: "Hassas Burun ve Kulak Kılı Kesme Cihazı", base: 280, power: 2, rec: false },
    { name: "Kablosuz Berber Tipi Profesyonel Saç Kesme", base: 1950, power: 18, rec: true },
    { name: "Vücut Tüyü Tıraş ve Düzeltme Makinesi", base: 950, power: 8, rec: true },
    { name: "Titanyum Çelik Sakal Çizim Makinesi", base: 790, power: 7, rec: true },
    { name: "Doğal Sedir Ağacı Sakal Bakım Yağı 50 ml", base: 210, power: 0, rec: false },
    { name: "Ferahlatıcı Mentollü Tıraş Sonrası Balsam", base: 190, power: 0, rec: false },
    { name: "Seyahat Tipi Mini Manyetik Tıraş Makinesi", base: 650, power: 5, rec: true },
    { name: "Seramik Bıçaklı Hassas Bölge Tıraş Aleti", base: 890, power: 6, rec: true },
    { name: "Doğal Kıllı Geleneksel Sakal Tıraş Fırçası", base: 170, power: 0, rec: false },
    { name: "Argan Yağlı Yoğun Saç Onarıcı Maske", base: 270, power: 0, rec: false },
    { name: "Biberiye Özlü Saç Dökülmesine Karşı Şampuan", base: 240, power: 0, rec: false },
    { name: "Doğal Keratinli Parlatıcı Saç Bakım Serumu", base: 310, power: 0, rec: false },
    { name: "Saf Lavanta Aromaterapi Masaj Yağı 100 ml", base: 230, power: 0, rec: false },
    { name: "Saf Aloe Vera Yatıştırıcı Cilt Bakım Jeli", base: 180, power: 0, rec: false },
    { name: "Volkanik Mineralli Detoks Yüz Kil Maskesi", base: 210, power: 0, rec: false },
    { name: "Biotin ve Çinko Destekli Güçlendirici Şampuan", base: 260, power: 0, rec: false },
    { name: "Deniz Tuzu ve Hindistancevizi Vücut Peelingi", base: 250, power: 0, rec: false },
    { name: "Shea Yağlı Onarıcı El ve Tırnak Bakım Kremi", base: 130, power: 0, rec: false },
    { name: "Doğal Mineralli Alüminyumsuz Roll-On Deodorant", base: 160, power: 0, rec: false },
    { name: "Okaliptüs ve Çay Ağacı Özlü Ferahlatıcı Duş Jeli", base: 170, power: 0, rec: false },
    { name: "At Kestanesi Özlü Rahatlatıcı Masaj Jeli", base: 220, power: 0, rec: false },
    { name: "Besleyici Badem Yağlı Vücut Bakım Yağı", base: 240, power: 0, rec: false },
  ];

  return items.map((item, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${item.name}`);
    return {
      slug,
      name: productName(brand, item.name),
      category: "kisisel-bakim",
      brand,
      warrantyMonths: item.power > 0 ? 24 : 0,
      description: `${item.name}, yüksek kaliteli kişisel bakım ve güzellik ürünü.`,
      variants: [
        {
          suffix: "std",
          name: "Standart Boy",
          basePrice: item.base,
          // Non-electric items have no power or charging spec (no "0 W", no "Şarjlı: Yok").
          values: { ...electricSpecs(item), skin_type: "Tüm Ciltler" },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 6. Giyim & Moda (50 Ürün)
// ---------------------------------------------------------------------------
function fashion(): ProductSeed[] {
  const brandList = ["urbanwear", "nordic-knit", "denimco", "peramoda"] as const;
  const items = [
    { name: "Oversize Kapüşonlu Sweatshirt", base: 790, fabric: "%100 Pamuk" },
    { name: "Basic Bisiklet Yaka Pamuklu Tişört", base: 290, fabric: "%100 Pamuk" },
    { name: "Kargo Cepli Rahat Jogger Pantolon", base: 850, fabric: "%100 Pamuk" },
    { name: "Fermuarlı İçi Polar Sıcak Tutan Ceket", base: 1250, fabric: "Polyester" },
    { name: "Su İtici Nefes Alabilir Rüzgarlık", base: 1450, fabric: "Polyester" },
    { name: "Vintage Grafik Baskılı Sokak Modası Tişört", base: 340, fabric: "%100 Pamuk" },
    { name: "Regular Fit Beli Lastikli Rahat Şort", base: 450, fabric: "%100 Pamuk" },
    { name: "Kanguru Cepli Kalın Örme Hoodie", base: 890, fabric: "%100 Pamuk" },
    { name: "Düğmeli Çift Cepli Pamuklu Gömlek Ceket", base: 1100, fabric: "%100 Pamuk" },
    { name: "Hafif Şişme Yelek Rüzgar Geçirmez", base: 990, fabric: "Polyester" },
    { name: "Polo Yaka Klasik Pike Kumaş Tişört", base: 480, fabric: "%100 Pamuk" },
    { name: "Relaxed Fit Fermuarlı Eşofman Üstü", base: 780, fabric: "%100 Pamuk" },
    { name: "Geniş Kalıp Düşük Omuzlu Tişört", base: 320, fabric: "%100 Pamuk" },
    { name: "Selanik Örgü Balıkçı Yaka Sıcak Kazak", base: 950, fabric: "Yün Karışımlı" },
    { name: "V Yaka İnce Triko Günlük Kazak", base: 690, fabric: "Triko" },
    { name: "Düğmeli Salaş Örgü Hırka", base: 890, fabric: "Triko" },
    { name: "Kaşmir Hissiyatlı Yumuşak Dokulu Süveter", base: 590, fabric: "Triko" },
    { name: "Tam Balıkçı Kalın Kışlık Triko Kazak", base: 1050, fabric: "Yün Karışımlı" },
    { name: "Klasik Çizgili Fransız Stil Triko", base: 750, fabric: "Triko" },
    { name: "Salaş Dökümlü Bohem Triko Kazak", base: 820, fabric: "Triko" },
    { name: "Örme Sıcak Kışlık Atkı Bere Seti", base: 420, fabric: "Yün Karışımlı" },
    { name: "Fermuarlı Yarım Boğazlı Triko Kazak", base: 880, fabric: "Triko" },
    { name: "Örgü Detaylı Dökümlü Triko Elbise", base: 1150, fabric: "Triko" },
    { name: "Düz Renk Zarif Mevsimlik Triko", base: 640, fabric: "Triko" },
    { name: "Jakarlı İskandinav Desenli Yün Hırka", base: 1290, fabric: "Yün Karışımlı" },
    { name: "Straight Düz Kesim Klasik Denim Pantolon", base: 950, fabric: "Denim" },
    { name: "Slim Fit Likralı Esnek Kot Pantolon", base: 890, fabric: "Denim" },
    { name: "Vintage Açık Mavi Yıkamalı Kot Ceket", base: 1450, fabric: "Denim" },
    { name: "Yüksek Bel Retro Mom Jean Pantolon", base: 920, fabric: "Denim" },
    { name: "Siyah Esnek Kumaş Skinny Jean", base: 850, fabric: "Denim" },
    { name: "Rahat Kesim Boyfriend Denim Jean", base: 980, fabric: "Denim" },
    { name: "Klasik Çift Cepli Batı Tarzı Denim Gömlek", base: 1100, fabric: "Denim" },
    { name: "Yıpratılmış Taş Yıkama Kot Şort", base: 550, fabric: "Denim" },
    { name: "Wide Leg Geniş Paça Trend Jean Pantolon", base: 1050, fabric: "Denim" },
    { name: "Koyu İndigo Düz Kesim Selvedge Jean", base: 1350, fabric: "Denim" },
    { name: "Fermuarlı Astarlı Kamyoncu Kot Ceket", base: 1650, fabric: "Denim" },
    { name: "Önü Düğmeli Yırtmaçlı Denim Midi Etek", base: 790, fabric: "Denim" },
    { name: "Keten Karışımlı Nefes Alan Yazlık Gömlek", base: 850, fabric: "Keten" },
    { name: "Slim Fit Kolay Ütülenen İş Gömleği", base: 790, fabric: "%100 Pamuk" },
    { name: "Çift Düğmeli Şık İtalyan Kesim Blazer", base: 2650, fabric: "Polyester" },
    { name: "Kumaş Düz Paça Chino Pantolon", base: 890, fabric: "%100 Pamuk" },
    { name: "Kuşaklı Klasik Astarlı Trençkot", base: 2950, fabric: "Polyester" },
    { name: "Desenli Dökümlü Viskon Yazlık Elbise", base: 1100, fabric: "%100 Pamuk" },
    { name: "Beli Lastikli ve Bağcıklı Rahat Keten Pantolon", base: 950, fabric: "Keten" },
    { name: "Zarif Çizgili Ofis Tarzı Pamuklu Gömlek", base: 740, fabric: "%100 Pamuk" },
    { name: "Parlak Saten Kumaş Dökümlü Şık Bluz", base: 820, fabric: "Polyester" },
    { name: "Kruvaze Kruvaze Kesim Takım Ceket", base: 2450, fabric: "Polyester" },
    { name: "Yüksek Bel Pileli Kumaş Midi Etek", base: 780, fabric: "Polyester" },
    { name: "İpek Karışımlı Şık Polo Tişört", base: 690, fabric: "%100 Pamuk" },
    { name: "Düğmeli İnce Dokuma Mevsimlik Elbise", base: 1250, fabric: "Keten" },
  ];

  return items.map((item, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${item.name}`);
    return {
      slug,
      name: productName(brand, item.name),
      category: "giyim-moda",
      brand,
      warrantyMonths: 0,
      description: `${item.name}, ${item.fabric} kumaşından üretilmiş konforlu ve şık giyim parçası.`,
      variants: [
        {
          suffix: "s",
          name: "S Beden",
          basePrice: item.base,
          values: { size: "S", fabric_type: item.fabric, color: COLORS[i % 5]! },
        },
        {
          suffix: "m",
          name: "M Beden",
          basePrice: item.base,
          values: { size: "M", fabric_type: item.fabric, color: COLORS[(i + 1) % 5]! },
        },
        {
          suffix: "l",
          name: "L Beden",
          basePrice: item.base,
          values: { size: "L", fabric_type: item.fabric, color: COLORS[(i + 2) % 5]! },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 7. Makyaj & Kozmetik (40 Ürün)
// ---------------------------------------------------------------------------
function cosmetics(): ProductSeed[] {
  const brandList = ["glowlab", "velvet-touch", "auracosmetics"] as const;
  const items = [
    { name: "Likit Aydınlatıcı Highlighter Damla 30 ml", base: 280, volume: 30 },
    { name: "Nemlendirici ve Besleyici Dudak Yağı Lip Oil", base: 190, volume: 10 },
    { name: "Cilt Tonu Eşitleyici Işıltılı BB Krem 50 ml", base: 340, volume: 50 },
    { name: "Güneş Işıltısı Sıvı Bronzer 30 ml", base: 290, volume: 30 },
    { name: "Makyaj Sabitleyici Nemli Bitişli Sprey 100 ml", base: 260, volume: 100 },
    { name: "Gözenek Gizleyici Işıltılı Makyaj Bazı 40 ml", base: 320, volume: 40 },
    { name: "Doğal Parıltılı Vücut ve Yüz Yağı 100 ml", base: 380, volume: 100 },
    { name: "Kızarıklık Karşıtı Renk Dengeleyici CC Krem", base: 350, volume: 50 },
    { name: "Işıltılı Krem Göz Farı Bazı", base: 180, volume: 15 },
    { name: "Dudak Dolgunlaştırıcı Parlak Lip Gloss", base: 210, volume: 8 },
    { name: "Gül Suyu Özlü Canlandırıcı Yüz Misti 150 ml", base: 220, volume: 150 },
    { name: "Yanak ve Dudak İçin Renkli Likit Tint", base: 240, volume: 15 },
    { name: "Işıltılı İpeksi Toz Sabitleme Pudrası", base: 290, volume: 20 },
    { name: "24 Saat Kalıcı Mat Likit Ruj Serisi", base: 260, volume: 6 },
    { name: "Hacim ve Uzunluk Veren Suya Dayanıklı Maskara", base: 310, volume: 12 },
    { name: "Yüksek Kapatıcı Aydınlık Bitişli Likit Kapatıcı", base: 270, volume: 10 },
    { name: "Kadife Mat Pürüzsüzleştirici Likit Fondöten 30 ml", base: 420, volume: 30 },
    { name: "12'li Sıcak ve Doğal Tonlar Göz Farı Paleti", base: 490, volume: 18 },
    { name: "Ultra Hassas İnce Uçlu Su Geçirmez Eyeliner", base: 220, volume: 2 },
    { name: "İpeksi Doğal Işıltılı Toz Allık", base: 250, volume: 10 },
    { name: "Yağ Kontrolü Sağlayan Şeffaf Transparan Pudra", base: 310, volume: 15 },
    { name: "İnce Uçlu Otomatik Kaş Belirleme Kalemi", base: 180, volume: 1 },
    { name: "Kremsi Yapıda Kalıcı Dudak Kalemi", base: 140, volume: 2 },
    { name: "Kirpik Besleyici ve Uzatıcı Bakım Serumu", base: 380, volume: 8 },
    { name: "Yoğun Siyah Jel Eyeliner ve Fırçası", base: 230, volume: 5 },
    { name: "Kremsi Stick Allık ve Aydınlatıcı Çift Taraflı", base: 320, volume: 12 },
    { name: "Doğal Mineralli Kompakt Pudra", base: 290, volume: 14 },
    { name: "Oryantal & Vanilya Kadın Parfüm EDP 100 ml", base: 850, volume: 100 },
    { name: "Odunsu & Bergamot Erkek Parfüm EDP 100 ml", base: 890, volume: 100 },
    { name: "Ferahlatıcı Çiçeksi Vücut Spreyi Body Mist 250 ml", base: 240, volume: 250 },
    { name: "Çift Fazlı Göz ve Dudak Makyaj Temizleyici 200 ml", base: 190, volume: 200 },
    { name: "Misel Kusursuz Makyaj Temizleme Suyu 400 ml", base: 210, volume: 400 },
    { name: "Hassas Ciltler İçin Makyaj Temizleme Yağı 150 ml", base: 310, volume: 150 },
    { name: "Profesyonel 12 Parça Makyaj Fırça Seti", base: 590, volume: 0 },
    { name: "Lateks İçermeyen Damla Makyaj Süngeri ve Standı", base: 120, volume: 0 },
    { name: "Kalsiyumlu Tırnak Sertleştirici ve Koruyucu Baz", base: 150, volume: 12 },
    { name: "Jel Parlaklığında Hızlı Kuruyan Oje", base: 95, volume: 11 },
    { name: "Yoğun Nemlendirici Gece Dudak Maskesi", base: 220, volume: 20 },
    { name: "Şeffaf Kaş Sabitleme Waxı ve Fırçası", base: 180, volume: 50 },
    { name: "C Vitamini Canlandırıcı Makyaj Altı Kapsülü", base: 360, volume: 30 },
  ];

  return items.map((item, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${item.name}`);
    return {
      slug,
      name: productName(brand, item.name),
      category: "kozmetik-makyaj",
      brand,
      warrantyMonths: 0,
      description: `${item.name}, dermatolojik olarak test edilmiş profesyonel kozmetik ürünü.`,
      variants: [
        {
          suffix: "std",
          name: "Orijinal Boy",
          basePrice: item.base,
          values: {
            ...(item.volume > 0 ? { volume_ml: item.volume } : {}),
            skin_type: "Tüm Ciltler",
            color: COLORS[i % 5]!,
          },
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------
// 8. Ev Bakım & Temizlik (40 Ürün)
// ---------------------------------------------------------------------------
function homeCare(): ProductSeed[] {
  const brandList = ["cleantech", "biopure", "homecare-pro", "ecofresh"] as const;
  const items = [
    { name: "Akıllı Lazer Haritalamalı Robot Süpürge", base: 14500, power: 50, rec: true, eco: true },
    { name: "Kablosuz Şarjlı Dikey Süpürge 450W", base: 7900, power: 450, rec: true, eco: false },
    { name: "Buharlı Zemin Temizleme ve Silme Robotu", base: 11900, power: 40, rec: true, eco: true },
    { name: "Ultrasonik Soğuk Buharlı Hava Nemlendirici", base: 1250, power: 25, rec: false, eco: true },
    { name: "HEPA Filtreli Akıllı Oda Hava Temizleyici", base: 4600, power: 45, rec: false, eco: true },
    { name: "Otomatik Akıllı Cam Silme Robotu", base: 5800, power: 80, rec: true, eco: false },
    { name: "Yüksek Basınçlı El Tipi Buharlı Temizleyici", base: 1650, power: 1200, rec: false, eco: true },
    { name: "Kompakt Şarjlı Araç ve Koltuk El Süpürgesi", base: 980, power: 120, rec: true, eco: false },
    { name: "Otomatik Boşaltma İstasyonlu Robot Süpürge", base: 21500, power: 65, rec: true, eco: true },
    {
      name: "Taşınabilir Leke Çıkarıcı Halı ve Koltuk Yıkama",
      base: 4900,
      power: 650,
      rec: false,
      eco: false,
    },
    { name: "Bitkisel Konsantre Sıvı Çamaşır Deterjanı 3 L", base: 280, power: 0, rec: false, eco: true },
    { name: "Doğal Ferahlatıcı Çamaşır Yumuşatıcısı 1.5 L", base: 160, power: 0, rec: false, eco: true },
    { name: "Organik Bulaşık Makinesi Tableti 60 Adet", base: 310, power: 0, rec: false, eco: true },
    { name: "Limon Kabuğu Özlü Elde Bulaşık Deterjanı 1 L", base: 120, power: 0, rec: false, eco: true },
    { name: "Çok Amaçlı Doğal Yüzey Temizleme Spreyi 750 ml", base: 140, power: 0, rec: false, eco: true },
    { name: "Bitkisel Banyo Fayans ve Kireç Sökücü 750 ml", base: 150, power: 0, rec: false, eco: true },
    { name: "Doğal Portakal Yağlı Güçlü Mutfak Yağ Çözücü", base: 160, power: 0, rec: false, eco: true },
    {
      name: "Hassas Ciltler İçin Kokusuz Bebek Çamaşır Deterjanı",
      base: 320,
      power: 0,
      rec: false,
      eco: true,
    },
    { name: "Oksijenli Leke Çıkarıcı Toz Formül 1 kg", base: 190, power: 0, rec: false, eco: true },
    { name: "Probiyotik Zemin ve Parke Temizleyici 1 L", base: 170, power: 0, rec: false, eco: true },
    { name: "Mikrofiber Döner Başlıklı Tablet Paspas Mop Seti", base: 590, power: 0, rec: false, eco: false },
    { name: "Çift Bölmeli Temiz Su Ayıran Sıkmalı Mop Seti", base: 790, power: 0, rec: false, eco: false },
    {
      name: "Çizilmez Mikrofiber Temizlik Bezi 8'li Avantaj Paketi",
      base: 190,
      power: 0,
      rec: false,
      eco: false,
    },
    { name: "Teleskopik Uzayan Saplı Statik Toz Alma Püskülü", base: 240, power: 0, rec: false, eco: false },
    {
      name: "Silikon Başlıklı Hijyenik Duvara Monte Tuvalet Fırçası",
      base: 180,
      power: 0,
      rec: false,
      eco: false,
    },
    { name: "Çift Taraflı Güçlü Mıknatıslı Cam Temizleyici", base: 390, power: 0, rec: false, eco: false },
    {
      name: "Kıyafet ve Koltuk İçin Tiftik Tüy Toplayıcı 3'lü Rulo",
      base: 140,
      power: 0,
      rec: false,
      eco: false,
    },
    { name: "Boraks ve Sirkeli Lavabo Gider Açıcı Jel 1 L", base: 150, power: 0, rec: false, eco: true },
    { name: "Fayans ve Derz Arası Temizleme Fırçası", base: 95, power: 0, rec: false, eco: false },
    { name: "Paslanmaz Çelik ve Ankastre Parlatıcı Sprey", base: 170, power: 0, rec: false, eco: false },
    {
      name: "Bambu Çubuklu Lavanta ve Vanilya Oda Kokusu 120 ml",
      base: 210,
      power: 0,
      rec: false,
      eco: true,
    },
    {
      name: "Narenciye Bahçesi Doğal Oda ve Kumaş Spreyi 500 ml",
      base: 180,
      power: 0,
      rec: false,
      eco: true,
    },
    { name: "Dolap İçi Güve Kovucu Doğal Sedir Ağacı Blokları", base: 160, power: 0, rec: false, eco: true },
    { name: "Doğal Soya Mumu Amber ve Sandal Ağacı Kokulu", base: 240, power: 0, rec: false, eco: true },
    { name: "Aktif Karbonlu Buzdolabı Kötü Koku Önleyici Küp", base: 130, power: 0, rec: false, eco: true },
    { name: "Çöp Kovası Koku Emici Doğal Kapsül 4'lü", base: 120, power: 0, rec: false, eco: true },
    { name: "Doğal Esansiyel Okaliptüs ve Nane Yağı 30 ml", base: 170, power: 0, rec: false, eco: true },
    { name: "Askılı Gardırop Rutubet ve Nem Alıcı Torba 3'lü", base: 150, power: 0, rec: false, eco: false },
    { name: "Doğal Çam Kokulu Bulaşık Makinesi Kokusu", base: 90, power: 0, rec: false, eco: true },
    { name: "Hava Temizleyici Aktif Karbonlu Yedek Filtre", base: 580, power: 0, rec: false, eco: false },
  ];

  return items.map((item, i) => {
    const brand = brandList[i % brandList.length]!;
    const slug = slugify(`${brand}-${item.name}`);
    return {
      slug,
      name: productName(brand, item.name),
      category: "ev-bakim-temizlik",
      brand,
      warrantyMonths: item.power > 0 ? 24 : 0,
      description: `${item.name}, pratik ve etkili ev temizliği sağlayan ürün.`,
      variants: [
        {
          suffix: "std",
          name: "Standart",
          basePrice: item.base,
          values: { ...electricSpecs(item), eco_friendly: item.eco },
        },
      ],
    };
  });
}

function shelfPrice(value: number, rnd: () => number): string {
  const whole = Math.max(1, Math.round(value / 10) * 10 - 1);
  return `${whole}.${rnd() < 0.5 ? "90" : "99"}`;
}

export function demoPriceHistory(
  currentPrice: string,
  rnd: () => number,
  now: Date = new Date(),
): { price: string; previousPrice: string | null; changedAt: Date }[] {
  const changes = Math.floor(rnd() * 6);
  const current = Number(currentPrice);
  const prices: string[] = [currentPrice];
  for (let i = 0; i < changes; i++) {
    const prev = Number(prices[0]);
    const step = 1 + (rnd() * 0.16 - 0.08);
    prices.unshift(shelfPrice(Math.max(current * 0.6, prev / step), rnd));
  }
  const spanDays = 180;
  const offsets = prices
    .map(() => Math.floor(rnd() * spanDays))
    .sort((a, b) => b - a)
    .map((d, i, arr) => (i > 0 && d >= arr[i - 1]! ? arr[i - 1]! - 1 : d));
  return prices.map((price, i) => ({
    price,
    previousPrice: i === 0 ? null : prices[i - 1]!,
    changedAt: new Date(now.getTime() - Math.max(1, offsets[i]!) * 86_400_000 + i * 60_000),
  }));
}

export async function seedCatalog(prisma: PrismaClient, opts: { actorId: string | null }) {
  const rnd = prng(20261024);

  // 1. Categories
  const categoryIds = new Map<string, string>();
  for (const c of categories) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, sortOrder: c.sortOrder },
      create: { slug: c.slug, name: c.name, sortOrder: c.sortOrder },
      select: { id: true },
    });
    categoryIds.set(c.slug, row.id);
  }

  // 2. Brands
  const brandIds = new Map<string, string>();
  for (const b of brands) {
    const row = await prisma.brand.upsert({
      where: { slug: b.slug },
      update: { name: b.name },
      create: b,
      select: { id: true },
    });
    brandIds.set(b.slug, row.id);
  }

  // 3. Attributes
  const attributeIds = new Map<string, string>();
  const attributeDefs = new Map<string, AttrSeed>();
  for (const a of attributes) {
    const data = {
      label: a.label,
      dataType: a.dataType,
      unitFamily: a.unitFamily ?? "NONE",
      canonicalUnit: a.canonicalUnit ?? null,
      allowedValues: a.allowedValues ?? undefined,
    };
    const row = await prisma.attribute.upsert({
      where: { key: a.key },
      update: data,
      create: { key: a.key, ...data },
      select: { id: true },
    });
    attributeIds.set(a.key, row.id);
    attributeDefs.set(a.key, a);
  }

  // 4. Category-Attribute bindings
  for (const [slug, defs] of Object.entries(categoryAttributes)) {
    const categoryId = categoryIds.get(slug);
    if (!categoryId) continue;
    for (const [index, [key, isFilterable, isRequired]] of defs.entries()) {
      const attributeId = attributeIds.get(key);
      if (!attributeId) continue;
      await prisma.categoryAttribute.upsert({
        where: { categoryId_attributeId: { categoryId, attributeId } },
        update: { isFilterable, isRequired, sortOrder: index },
        create: { categoryId, attributeId, isFilterable, isRequired, sortOrder: index },
      });
    }
  }

  // 5. Sellers
  const sellerIds: string[] = [];
  for (const s of sellers) {
    const row = await prisma.seller.upsert({
      where: { slug: s.slug },
      update: { name: s.name, contactEmail: s.contactEmail },
      create: { ...s, createdById: opts.actorId },
      select: { id: true },
    });
    sellerIds.push(row.id);
  }

  // 6. Products: 35 + 35 + 25 + 25 + 50 + 50 + 40 + 40 = EXACTLY 300 products!
  const products: ProductSeed[] = [
    ...laptops(),
    ...phones(),
    ...tablets(),
    ...monitors(),
    ...personalCare(),
    ...fashion(),
    ...cosmetics(),
    ...homeCare(),
  ];

  const { variantCount, listingsCreated } = await upsertProducts(prisma, products, {
    rnd,
    categoryIds,
    brandIds,
    attributeIds,
    attributeDefs,
    sellerIds,
    actorId: opts.actorId,
    placeholderFor: (slug) => categories.find((c) => c.slug === slug)!.image,
  });

  return {
    categories: categories.length,
    brands: brands.length,
    attributes: attributes.length,
    sellers: sellers.length,
    products: products.length,
    variants: variantCount,
    listingsCreated,
    firstSellerId: sellerIds[0]!,
  };
}

export type ProductUpsertContext = {
  rnd: () => number;
  categoryIds: Map<string, string>;
  brandIds: Map<string, string>;
  attributeIds: Map<string, string>;
  attributeDefs: Map<string, AttrSeed>;
  /** Offers are spread over these sellers (1–3 per variant). */
  sellerIds: string[];
  actorId: string | null;
  /** Placeholder file name under /placeholders for a product's category. */
  placeholderFor: (categorySlug: string) => string;
};

/**
 * Upserts products, variants and attribute values; creates listings (with stock and price history)
 * only when missing. Shared by the base catalog and the technology catalog (tech-catalog.ts).
 */
export async function upsertProducts(
  prisma: PrismaClient,
  products: ProductSeed[],
  ctx: ProductUpsertContext,
): Promise<{ variantCount: number; listingsCreated: number }> {
  const { rnd, categoryIds, brandIds, attributeIds, attributeDefs, sellerIds } = ctx;
  const opts = { actorId: ctx.actorId };
  let variantCount = 0;
  let listingsCreated = 0;

  for (const p of products) {
    const category = { image: ctx.placeholderFor(p.category) };
    const catId = categoryIds.get(p.category)!;
    const brId = brandIds.get(p.brand)!;

    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: { name: p.name, description: p.description, warrantyMonths: p.warrantyMonths },
      create: {
        slug: p.slug,
        name: p.name,
        description: p.description,
        categoryId: catId,
        brandId: brId,
        status: "PUBLISHED",
        warrantyMonths: p.warrantyMonths,
      },
      select: { id: true, _count: { select: { images: true } } },
    });

    if (product._count.images === 0) {
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: `/placeholders/${category.image}.svg`,
          alt: `${p.name} (temsilî görsel)`,
          isPlaceholder: true,
        },
      });
    }

    for (const [vi, v] of p.variants.entries()) {
      variantCount++;
      const sku = `SM-${p.slug}-${v.suffix}`.toUpperCase().slice(0, 64);
      const variant = await prisma.productVariant.upsert({
        where: { sku },
        update: { name: v.name },
        create: { productId: product.id, sku, name: v.name, isDefault: vi === 0 },
        select: { id: true },
      });

      for (const [key, input] of Object.entries(v.values)) {
        const def = attributeDefs.get(key);
        const attributeId = attributeIds.get(key);
        if (!def || !attributeId) continue;

        // { value, display } keeps a readable label for large numbers (2000 GB → "2 TB").
        const display = typeof input === "object" ? input.display : null;
        const raw = typeof input === "object" ? input.value : input;
        const typed =
          def.dataType === "NUMBER"
            ? {
                valueNumber: String(raw),
                valueText: null,
                valueBool: null,
                displayValue:
                  display ??
                  `${String(raw).replace(".", ",")}${def.canonicalUnit ? ` ${def.canonicalUnit}` : ""}`,
              }
            : def.dataType === "BOOLEAN"
              ? {
                  valueNumber: null,
                  valueText: null,
                  valueBool: raw === true,
                  displayValue: raw === true ? "Var" : "Yok",
                }
              : { valueNumber: null, valueText: String(raw), valueBool: null, displayValue: String(raw) };

        await prisma.productAttributeValue.upsert({
          where: { variantId_attributeId: { variantId: variant.id, attributeId } },
          // Seed values replace whatever was there, including values from the normalization queue.
          update: { ...typed, normalizationResultId: null },
          create: { variantId: variant.id, attributeId, ...typed },
        });
      }

      // 1–3 sellers per variant
      const sellerCount = 1 + Math.floor(rnd() * 3);
      const start = Math.floor(rnd() * sellerIds.length);
      for (let k = 0; k < sellerCount; k++) {
        const sellerId = sellerIds[(start + k) % sellerIds.length]!;
        const factor = 0.95 + rnd() * 0.12;
        const price = shelfPrice(v.basePrice * factor, rnd);
        const stock = rnd() < 0.1 ? 0 : 1 + Math.floor(rnd() * 50);
        // Draw the history before the existence check: skipping it would shift the random stream
        // and pick different sellers for later variants on every re-run (non-idempotent seed).
        const history = demoPriceHistory(price, rnd);

        const existing = await prisma.sellerListing.findUnique({
          where: { sellerId_variantId: { sellerId, variantId: variant.id } },
          select: { id: true },
        });
        if (existing) continue;
        await prisma.$transaction(async (tx) => {
          const listing = await tx.sellerListing.create({
            data: {
              sellerId,
              variantId: variant.id,
              price,
              inventory: { create: { quantity: stock } },
              priceHistory: {
                createMany: {
                  data: history.map((h) => ({ ...h, source: "SEED" as const, changedById: opts.actorId })),
                },
              },
            },
            select: { inventory: { select: { id: true } } },
          });
          if (stock > 0 && listing.inventory) {
            await tx.inventoryMovement.create({
              data: {
                inventoryId: listing.inventory.id,
                delta: stock,
                quantityAfter: stock,
                reason: "INITIAL",
                actorId: opts.actorId,
                note: "Başlangıç fiyatı",
              },
            });
          }
        });
        listingsCreated++;
      }
    }
  }

  return { variantCount, listingsCreated };
}
