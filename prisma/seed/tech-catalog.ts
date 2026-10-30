import type { AttributeDataType, PrismaClient, UnitFamily } from "../../src/generated/prisma/client";
import { slugify } from "../../src/lib/slug";
import { prng, upsertProducts, type ProductSeed, type VariantSeed } from "./catalog";

// Technology catalog (ADR-034): 18 category groups with subcategories, representative products,
// variants, listings, stock and price history. Same rules as catalog.ts: brands, models and prices
// are fictional (no real trademarks, nothing presented as a verified real product); every
// description says so ("Temsilî ürün") and images are labelled placeholders. Idempotent: categories,
// brands, attributes and products are upserted by slug/key/SKU, listings are only created once.

type AttrSeed = {
  key: string;
  label: string;
  dataType: AttributeDataType;
  unitFamily?: UnitFamily;
  canonicalUnit?: string;
  allowedValues?: string[];
};

const MEMORY_TYPES = ["DDR4", "DDR5", "GDDR6", "GDDR6X", "GDDR7"];
const CONNECTIONS = ["Kablolu", "Kablosuz", "Bluetooth", "Kablosuz + Bluetooth"];

export const techAttributes: AttrSeed[] = [
  { key: "cpu_cores", label: "Çekirdek sayısı", dataType: "NUMBER", canonicalUnit: "çekirdek" },
  { key: "cpu_socket", label: "Soket", dataType: "TEXT" },
  { key: "vram", label: "Grafik belleği", dataType: "NUMBER", unitFamily: "DATA_SIZE", canonicalUnit: "GB" },
  { key: "memory_type", label: "Bellek tipi", dataType: "ENUM", allowedValues: MEMORY_TYPES },
  { key: "memory_speed", label: "Bellek hızı", dataType: "NUMBER", canonicalUnit: "MT/s" },
  { key: "form_factor", label: "Form faktörü", dataType: "TEXT" },
  { key: "interface", label: "Arayüz / bağlantı", dataType: "TEXT" },
  {
    key: "psu_efficiency",
    label: "Verimlilik sertifikası",
    dataType: "ENUM",
    allowedValues: ["80+ Bronze", "80+ Gold", "80+ Platinum", "80+ Titanium"],
  },
  { key: "modular", label: "Modüler kablo", dataType: "BOOLEAN" },
  { key: "fan_size", label: "Fan / radyatör boyutu", dataType: "NUMBER", canonicalUnit: "mm" },
  { key: "rgb", label: "RGB aydınlatma", dataType: "BOOLEAN" },
  { key: "connection_type", label: "Bağlantı tipi", dataType: "ENUM", allowedValues: CONNECTIONS },
  {
    key: "switch_type",
    label: "Switch tipi",
    dataType: "ENUM",
    allowedValues: ["Mekanik", "Membran", "Optik", "Hall Effect", "Makas"],
  },
  {
    key: "keyboard_layout",
    label: "Klavye dili",
    dataType: "ENUM",
    allowedValues: ["Türkçe Q", "Türkçe F", "İngilizce Q"],
  },
  {
    key: "keyboard_size",
    label: "Klavye boyutu",
    dataType: "ENUM",
    allowedValues: ["%60", "%65", "%75", "TKL", "Tam boy"],
  },
  { key: "dpi", label: "Maksimum DPI", dataType: "NUMBER", canonicalUnit: "DPI" },
  {
    key: "resolution",
    label: "Çözünürlük",
    dataType: "ENUM",
    allowedValues: ["720p", "1080p", "1440p", "4K", "5K", "8K"],
  },
  { key: "cable_length", label: "Kablo uzunluğu", dataType: "NUMBER", canonicalUnit: "m" },
  {
    key: "wifi_standard",
    label: "Wi-Fi standardı",
    dataType: "ENUM",
    allowedValues: ["Wi-Fi 5", "Wi-Fi 6", "Wi-Fi 6E", "Wi-Fi 7"],
  },
  { key: "port_count", label: "Port sayısı", dataType: "NUMBER", canonicalUnit: "port" },
  { key: "network_speed", label: "Ağ hızı", dataType: "TEXT" },
  { key: "battery_capacity", label: "Batarya kapasitesi", dataType: "NUMBER", canonicalUnit: "mAh" },
  { key: "capacity_va", label: "Güç kapasitesi", dataType: "NUMBER", canonicalUnit: "VA" },
  { key: "outlet_count", label: "Priz sayısı", dataType: "NUMBER", canonicalUnit: "priz" },
  {
    key: "print_technology",
    label: "Baskı teknolojisi",
    dataType: "ENUM",
    allowedValues: ["Lazer", "Mürekkep püskürtmeli", "Termal", "FDM", "Reçine (SLA)"],
  },
  { key: "color_print", label: "Renkli baskı", dataType: "BOOLEAN" },
  {
    key: "license_type",
    label: "Lisans tipi",
    dataType: "ENUM",
    allowedValues: ["Süresiz", "1 yıllık abonelik", "Aylık abonelik"],
  },
  { key: "device_count", label: "Cihaz sayısı", dataType: "NUMBER", canonicalUnit: "cihaz" },
  { key: "os_platform", label: "Platform", dataType: "TEXT" },
  { key: "compatibility", label: "Uyumluluk", dataType: "TEXT" },
  { key: "material", label: "Malzeme", dataType: "TEXT" },
  { key: "pack_count", label: "Paket içeriği", dataType: "NUMBER", canonicalUnit: "adet" },
];

export const techBrands = [
  { slug: "toros", name: "Toros" },
  { slug: "kartal", name: "Kartal" },
  { slug: "atlasnet", name: "Atlasnet" },
  { slug: "ekin", name: "Ekin" },
  { slug: "tuna-akustik", name: "Tuna Akustik" },
  { slug: "mavi-ofis", name: "Mavi Ofis" },
  { slug: "defne", name: "Defne" },
  { slug: "cinar", name: "Çınar" },
  { slug: "bora", name: "Bora" },
  { slug: "yildiz-studyo", name: "Yıldız Stüdyo" },
] as const;

const BRAND_NAMES: Record<string, string> = {
  novabyte: "Novabyte",
  "kuzey-teknoloji": "Kuzey Teknoloji",
  "pera-elektronik": "Pera Elektronik",
  lumio: "Lumio",
  "ada-mobil": "Ada Mobil",
  vira: "Vira",
  ...Object.fromEntries(techBrands.map((b) => [b.slug, b.name])),
};

// ---------------------------------------------------------------------------
// Compact product notation
// ---------------------------------------------------------------------------

type Values = VariantSeed["values"];
/** [suffix, variant name, price delta, values that override the product's] */
type Var = [string, string, number, Values?];
type Item = { b: string; m: string; p: number; a: Values; v?: Var[]; w?: number | null };
type Leaf = { slug: string; name: string; items: Item[] };
type Node = { slug: string; name: string; children: Leaf[] };
type Group = {
  slug: string;
  name: string;
  sortOrder: number;
  image: string;
  /** Existing category reused as the group root (its products and bindings stay as they are). */
  existing?: boolean;
  /** Filterable attributes for the group and every subcategory. */
  attrs: string[];
  tree: (Leaf | Node)[];
};

const i = (b: string, m: string, p: number, a: Values = {}, v?: Var[], w?: number | null): Item => ({
  b,
  m,
  p,
  a,
  v,
  w,
});
const leaf = (slug: string, name: string, items: Item[]): Leaf => ({ slug, name, items });
const node = (slug: string, name: string, children: Leaf[]): Node => ({ slug, name, children });

/** Storage sizes use decimal steps; 1000 GB and up are shown in TB. */
const gb = (n: number): Values[string] => (n >= 1000 ? { value: n, display: `${n / 1000} TB` } : n);
const colors = (...names: string[]): Var[] => names.map((c) => [slugify(c), c, 0, { color: c }]);
const storage = (...caps: [number, number][]): Var[] =>
  caps.map(([n, delta]) => [
    `${n}gb`,
    n >= 1000 ? `${n / 1000} TB` : `${n} GB`,
    delta,
    { storage_capacity: gb(n) },
  ]);
const ramKits = (...kits: [number, string, number][]): Var[] =>
  kits.map(([n, label, delta]) => [`${n}gb`, label, delta, { ram: n }]);
const pcConfig = (...cfg: [number, number, number][]): Var[] =>
  cfg.map(([ram, disk, delta]) => [
    `${ram}-${disk}`,
    `${ram} GB / ${disk >= 1000 ? `${disk / 1000} TB` : `${disk} GB`}`,
    delta,
    { ram, storage_capacity: gb(disk) },
  ]);
const lengths = (...ls: [number, number][]): Var[] =>
  ls.map(([m, delta]) => [
    `${String(m).replace(".", "-")}m`,
    `${String(m).replace(".", ",")} m`,
    delta,
    { cable_length: m },
  ]);
const layouts = (): Var[] => [
  ["trq", "Türkçe Q", 0, { keyboard_layout: "Türkçe Q" }],
  ["trf", "Türkçe F", 0, { keyboard_layout: "Türkçe F" }],
];

const IGPU = "Tümleşik grafik";

// ---------------------------------------------------------------------------
// Category tree and products
// ---------------------------------------------------------------------------

export const techGroups: Group[] = [
  {
    slug: "bilgisayar-bilesenleri",
    name: "Bilgisayar Bileşenleri",
    sortOrder: 90,
    image: "chip",
    attrs: [
      "cpu_cores",
      "cpu_socket",
      "vram",
      "memory_type",
      "memory_speed",
      "ram",
      "storage_capacity",
      "interface",
      "form_factor",
      "power_watt",
      "psu_efficiency",
      "modular",
      "fan_size",
      "rgb",
      "color",
    ],
    tree: [
      node("islemci", "İşlemci", [
        leaf("masaustu-islemci", "Masaüstü İşlemci", [
          i("novabyte", "Hexa 5 Masaüstü İşlemci", 6900, {
            cpu_model: "Hexa 5",
            cpu_cores: 6,
            cpu_socket: "NB-5",
            memory_type: "DDR5",
          }),
          i("novabyte", "Octa 7 Masaüstü İşlemci", 11900, {
            cpu_model: "Octa 7",
            cpu_cores: 8,
            cpu_socket: "NB-5",
            memory_type: "DDR5",
          }),
          i("novabyte", "Octa 9 Masaüstü İşlemci", 17900, {
            cpu_model: "Octa 9",
            cpu_cores: 12,
            cpu_socket: "NB-5",
            memory_type: "DDR5",
          }),
          i("kuzey-teknoloji", "Kutup K5 İşlemci", 6400, {
            cpu_model: "Kutup K5",
            cpu_cores: 6,
            cpu_socket: "KT-4",
            memory_type: "DDR5",
          }),
          i("kuzey-teknoloji", "Kutup K7 İşlemci", 10800, {
            cpu_model: "Kutup K7",
            cpu_cores: 8,
            cpu_socket: "KT-4",
            memory_type: "DDR5",
          }),
          i("kuzey-teknoloji", "Kutup K9 İşlemci", 18500, {
            cpu_model: "Kutup K9",
            cpu_cores: 16,
            cpu_socket: "KT-4",
            memory_type: "DDR5",
          }),
        ]),
        leaf("is-istasyonu-islemci", "İş İstasyonu İşlemcisi", [
          i("novabyte", "Titan 32 İş İstasyonu İşlemcisi", 92000, {
            cpu_model: "Titan 32",
            cpu_cores: 32,
            cpu_socket: "NB-W1",
            memory_type: "DDR5",
          }),
          i("kuzey-teknoloji", "Kutup W48 İş İstasyonu İşlemcisi", 148000, {
            cpu_model: "Kutup W48",
            cpu_cores: 48,
            cpu_socket: "KT-W2",
            memory_type: "DDR5",
          }),
        ]),
      ]),
      node("ekran-karti", "Ekran Kartı", [
        leaf("oyun-ekran-karti", "Oyun Ekran Kartı", [
          i(
            "lumio",
            "Prism P5 Ekran Kartı",
            14500,
            { gpu_model: "Prism P5", memory_type: "GDDR6", interface: "PCIe x16", power_watt: 150 },
            [
              ["8gb", "8 GB", 0, { vram: 8 }],
              ["16gb", "16 GB", 2900, { vram: 16 }],
            ],
          ),
          i("lumio", "Prism P7 Ekran Kartı", 29500, {
            gpu_model: "Prism P7",
            vram: 12,
            memory_type: "GDDR7",
            interface: "PCIe x16",
            power_watt: 250,
          }),
          i("lumio", "Prism P9 Ekran Kartı", 74000, {
            gpu_model: "Prism P9",
            vram: 24,
            memory_type: "GDDR7",
            interface: "PCIe x16",
            power_watt: 450,
          }),
          i("vira", "Volkan V6 Ekran Kartı", 12900, {
            gpu_model: "Volkan V6",
            vram: 8,
            memory_type: "GDDR6",
            interface: "PCIe x16",
            power_watt: 165,
          }),
          i("vira", "Volkan V8 Ekran Kartı", 24900, {
            gpu_model: "Volkan V8",
            vram: 16,
            memory_type: "GDDR6",
            interface: "PCIe x16",
            power_watt: 260,
          }),
        ]),
        leaf("giris-seviyesi-ekran-karti", "Giriş Seviyesi Ekran Kartı", [
          i("lumio", "Prism P3 Ekran Kartı", 7400, {
            gpu_model: "Prism P3",
            vram: 8,
            memory_type: "GDDR6",
            interface: "PCIe x8",
            power_watt: 115,
          }),
          i("pera-elektronik", "Grafik G4 Ekran Kartı", 6900, {
            gpu_model: "Pera G4",
            vram: 6,
            memory_type: "GDDR6",
            interface: "PCIe x8",
            power_watt: 75,
          }),
        ]),
        leaf("profesyonel-ekran-karti", "Profesyonel Ekran Kartı", [
          i("lumio", "Prism Pro 20 Ekran Kartı", 68000, {
            gpu_model: "Prism Pro 20",
            vram: 20,
            memory_type: "GDDR6",
            interface: "PCIe x16",
            power_watt: 140,
          }),
          i("vira", "Volkan Studio 32 Ekran Kartı", 129000, {
            gpu_model: "Volkan Studio 32",
            vram: 32,
            memory_type: "GDDR6",
            interface: "PCIe x16",
            power_watt: 300,
          }),
        ]),
      ]),
      node("anakart", "Anakart", [
        leaf("atx-anakart", "ATX Anakart", [
          i("toros", "Z8 ATX Anakart", 8900, {
            cpu_socket: "NB-5",
            memory_type: "DDR5",
            form_factor: "ATX",
            rgb: true,
          }),
          i("kuzey-teknoloji", "K-Pro ATX Anakart", 9400, {
            cpu_socket: "KT-4",
            memory_type: "DDR5",
            form_factor: "ATX",
            rgb: false,
          }),
          i("novabyte", "Forge X ATX Anakart", 14900, {
            cpu_socket: "NB-5",
            memory_type: "DDR5",
            form_factor: "ATX",
            rgb: true,
          }),
        ]),
        leaf("micro-atx-anakart", "Micro-ATX Anakart", [
          i("toros", "B6M Micro-ATX Anakart", 4600, {
            cpu_socket: "NB-5",
            memory_type: "DDR4",
            form_factor: "Micro-ATX",
            rgb: false,
          }),
          i("pera-elektronik", "K4M Micro-ATX Anakart", 4900, {
            cpu_socket: "KT-4",
            memory_type: "DDR5",
            form_factor: "Micro-ATX",
            rgb: false,
          }),
        ]),
        leaf("mini-itx-anakart", "Mini-ITX Anakart", [
          i("toros", "Z8i Mini-ITX Anakart", 9900, {
            cpu_socket: "NB-5",
            memory_type: "DDR5",
            form_factor: "Mini-ITX",
            rgb: false,
          }),
          i("kuzey-teknoloji", "K-ITX Mini-ITX Anakart", 9500, {
            cpu_socket: "KT-4",
            memory_type: "DDR5",
            form_factor: "Mini-ITX",
            rgb: false,
          }),
        ]),
        leaf("is-istasyonu-anakart", "İş İstasyonu Anakartı", [
          i("novabyte", "Titan W E-ATX Anakart", 32000, {
            cpu_socket: "NB-W1",
            memory_type: "DDR5",
            form_factor: "E-ATX",
            rgb: false,
          }),
          i("kuzey-teknoloji", "Kutup W E-ATX Anakart", 36500, {
            cpu_socket: "KT-W2",
            memory_type: "DDR5",
            form_factor: "E-ATX",
            rgb: false,
          }),
        ]),
      ]),
      node("ram-bellek", "RAM Bellek", [
        leaf("ddr5-ram", "DDR5 Masaüstü RAM", [
          i(
            "toros",
            "Hız DDR5 RAM Kit",
            2900,
            { memory_type: "DDR5", memory_speed: 6000, form_factor: "DIMM", rgb: false },
            ramKits([16, "16 GB (2×8 GB)", 0], [32, "32 GB (2×16 GB)", 2300], [64, "64 GB (2×32 GB)", 6400]),
          ),
          i("novabyte", "Pro DDR5 RAM Kit", 3900, {
            memory_type: "DDR5",
            memory_speed: 6800,
            form_factor: "DIMM",
            rgb: false,
            ram: 32,
          }),
        ]),
        leaf("ddr4-ram", "DDR4 Masaüstü RAM", [
          i(
            "toros",
            "Hız DDR4 RAM Kit",
            1700,
            { memory_type: "DDR4", memory_speed: 3200, form_factor: "DIMM", rgb: false },
            ramKits([16, "16 GB (2×8 GB)", 0], [32, "32 GB (2×16 GB)", 1500]),
          ),
          i("pera-elektronik", "Value DDR4 RAM", 850, {
            memory_type: "DDR4",
            memory_speed: 3200,
            form_factor: "DIMM",
            rgb: false,
            ram: 8,
          }),
        ]),
        leaf("rgb-ram", "RGB RAM", [
          i(
            "kartal",
            "Aura DDR5 RGB RAM Kit",
            3600,
            { memory_type: "DDR5", memory_speed: 6400, form_factor: "DIMM", rgb: true, ram: 32 },
            colors("Siyah", "Beyaz"),
          ),
          i("kartal", "Aura DDR4 RGB RAM Kit", 2400, {
            memory_type: "DDR4",
            memory_speed: 3600,
            form_factor: "DIMM",
            rgb: true,
            ram: 16,
          }),
        ]),
        leaf("so-dimm-ram", "SO-DIMM Dizüstü RAM", [
          i(
            "toros",
            "SO-DIMM DDR5 RAM",
            1600,
            { memory_type: "DDR5", memory_speed: 5600, form_factor: "SO-DIMM" },
            ramKits([16, "16 GB", 0], [32, "32 GB", 1500]),
          ),
          i("pera-elektronik", "SO-DIMM DDR4 RAM", 900, {
            memory_type: "DDR4",
            memory_speed: 3200,
            form_factor: "SO-DIMM",
            ram: 8,
          }),
        ]),
        leaf("ecc-ram", "ECC Sunucu RAM", [
          i(
            "toros",
            "ECC DDR5 RDIMM",
            5900,
            { memory_type: "DDR5", memory_speed: 4800, form_factor: "RDIMM (ECC)" },
            ramKits([32, "32 GB", 0], [64, "64 GB", 5400]),
          ),
          i("kuzey-teknoloji", "ECC DDR4 UDIMM", 2900, {
            memory_type: "DDR4",
            memory_speed: 3200,
            form_factor: "UDIMM (ECC)",
            ram: 16,
          }),
        ]),
      ]),
      node("depolama", "Depolama", [
        leaf("sata-ssd", "SATA SSD", [
          i(
            "toros",
            "S500 SATA SSD",
            1300,
            { interface: "SATA III", form_factor: "2,5 inç" },
            storage([500, 0], [1000, 900], [2000, 2600]),
          ),
          i(
            "pera-elektronik",
            "Value SATA SSD",
            1100,
            { interface: "SATA III", form_factor: "2,5 inç" },
            storage([500, 0], [1000, 800]),
          ),
        ]),
        leaf("nvme-ssd", "NVMe SSD", [
          i(
            "toros",
            "N7 NVMe SSD",
            2100,
            { interface: "NVMe PCIe 4.0", form_factor: "M.2 2280" },
            storage([1000, 0], [2000, 1900], [4000, 5600]),
          ),
          i(
            "novabyte",
            "Hyper N9 NVMe SSD",
            3900,
            { interface: "NVMe PCIe 5.0", form_factor: "M.2 2280" },
            storage([1000, 0], [2000, 3100]),
          ),
          i(
            "kuzey-teknoloji",
            "Gen4 NVMe SSD",
            1500,
            { interface: "NVMe PCIe 4.0", form_factor: "M.2 2280" },
            storage([500, 0], [1000, 700]),
          ),
        ]),
        leaf("dahili-hdd", "Dahili HDD", [
          i(
            "toros",
            "D7200 Dahili HDD",
            2200,
            { interface: "SATA III", form_factor: "3,5 inç" },
            storage([2000, 0], [4000, 1500], [8000, 4800]),
          ),
          i(
            "pera-elektronik",
            "2,5 inç Dizüstü HDD",
            1400,
            { interface: "SATA III", form_factor: "2,5 inç" },
            storage([1000, 0], [2000, 700]),
          ),
        ]),
        leaf("harici-depolama", "Harici SSD ve HDD", [
          i(
            "toros",
            "Cep Harici SSD",
            2900,
            { interface: "USB-C 3.2", form_factor: "Harici" },
            storage([1000, 0], [2000, 2100]),
          ),
          i(
            "pera-elektronik",
            "Arşiv Harici HDD",
            2400,
            { interface: "USB 3.2", form_factor: "Harici" },
            storage([2000, 0], [4000, 1300]),
          ),
        ]),
        leaf("nas-diski", "NAS Diski", [
          i(
            "toros",
            "NAS Pro HDD",
            3900,
            { interface: "SATA III", form_factor: "3,5 inç" },
            storage([4000, 0], [8000, 3200], [12000, 7400]),
          ),
          i(
            "kuzey-teknoloji",
            "7/24 NAS HDD",
            3600,
            { interface: "SATA III", form_factor: "3,5 inç" },
            storage([4000, 0], [6000, 1600]),
          ),
        ]),
        leaf("usb-bellek", "USB Bellek", [
          i(
            "bora",
            "Mini USB Bellek",
            190,
            { interface: "USB 3.2", form_factor: "USB bellek" },
            storage([64, 0], [128, 120], [256, 330]),
          ),
          i(
            "pera-elektronik",
            "Çift Uçlu USB-C Bellek",
            320,
            { interface: "USB-C + USB-A", form_factor: "USB bellek" },
            storage([128, 0], [256, 260]),
          ),
        ]),
        leaf("hafiza-karti", "Hafıza Kartı", [
          i(
            "bora",
            "microSD Hafıza Kartı",
            260,
            { interface: "microSD (UHS-I)", form_factor: "microSD" },
            storage([64, 0], [128, 170], [256, 430]),
          ),
          i(
            "yildiz-studyo",
            "Pro SD Kart",
            680,
            { interface: "SD (UHS-II)", form_factor: "SD" },
            storage([128, 0], [256, 620]),
          ),
        ]),
      ]),
      node("guc-kaynagi", "Güç Kaynağı", [
        leaf("atx-guc-kaynagi", "ATX Güç Kaynağı", [
          i("ekin", "Güç 650 W ATX PSU", 2600, {
            power_watt: 650,
            psu_efficiency: "80+ Bronze",
            modular: false,
            form_factor: "ATX",
          }),
          i("ekin", "Güç 850 W ATX PSU", 4200, {
            power_watt: 850,
            psu_efficiency: "80+ Gold",
            modular: true,
            form_factor: "ATX",
          }),
        ]),
        leaf("sfx-guc-kaynagi", "SFX Güç Kaynağı", [
          i("ekin", "Mini 750 W SFX PSU", 4900, {
            power_watt: 750,
            psu_efficiency: "80+ Gold",
            modular: true,
            form_factor: "SFX",
          }),
          i("toros", "SFX 600 W PSU", 3700, {
            power_watt: 600,
            psu_efficiency: "80+ Gold",
            modular: true,
            form_factor: "SFX",
          }),
        ]),
        leaf("moduler-guc-kaynagi", "Modüler Güç Kaynağı", [
          i("ekin", "Titan 1200 W Modüler PSU", 8900, {
            power_watt: 1200,
            psu_efficiency: "80+ Platinum",
            modular: true,
            form_factor: "ATX",
          }),
          i(
            "kartal",
            "1000 W Modüler PSU",
            6900,
            { power_watt: 1000, psu_efficiency: "80+ Gold", modular: true, form_factor: "ATX" },
            colors("Siyah", "Beyaz"),
          ),
        ]),
      ]),
      node("bilgisayar-kasasi", "Bilgisayar Kasası", [
        leaf("mini-itx-kasa", "Mini-ITX Kasa", [
          i(
            "kartal",
            "Cep Mini-ITX Kasa",
            2900,
            { form_factor: "Mini-ITX", rgb: false },
            colors("Siyah", "Beyaz"),
          ),
          i("toros", "Kompakt Mini-ITX Kasa", 3400, { form_factor: "Mini-ITX", rgb: false }),
        ]),
        leaf("micro-atx-kasa", "Micro-ATX Kasa", [
          i(
            "kartal",
            "M3 Micro-ATX Kasa",
            1900,
            { form_factor: "Micro-ATX", rgb: true },
            colors("Siyah", "Beyaz"),
          ),
          i("pera-elektronik", "Ofis Micro-ATX Kasa", 1200, { form_factor: "Micro-ATX", rgb: false }),
        ]),
        leaf("atx-kasa", "ATX Kasa", [
          i("kartal", "Airflow ATX Kasa", 2800, { form_factor: "ATX", rgb: true }, colors("Siyah", "Beyaz")),
          i("toros", "Panorama ATX Kasa", 3900, { form_factor: "ATX", rgb: true }),
        ]),
        leaf("e-atx-kasa", "E-ATX Kasa", [
          i("kartal", "Titan E-ATX Kasa", 6400, { form_factor: "E-ATX", rgb: true }),
          i("toros", "Atölye E-ATX Kasa", 5900, { form_factor: "E-ATX", rgb: false }),
        ]),
      ]),
      node("sogutma", "Soğutma", [
        leaf("hava-sogutucu", "İşlemci Hava Soğutucu", [
          i("toros", "Rüzgar 120 Hava Soğutucu", 900, { fan_size: 120, rgb: false }),
          i("kartal", "Çift Kule Hava Soğutucu", 1900, { fan_size: 140, rgb: true }),
        ]),
        leaf("sivi-sogutma", "Sıvı Soğutma (AIO)", [
          i("kartal", "Buz 240 Sıvı Soğutma", 3200, { fan_size: 240, rgb: true }, colors("Siyah", "Beyaz")),
          i("toros", "Akarsu 360 Sıvı Soğutma", 4600, { fan_size: 360, rgb: true }),
        ]),
        leaf("kasa-fani", "Kasa Fanı", [
          i("kartal", "RGB 120 mm Fan Üçlü Set", 1100, { fan_size: 120, rgb: true, pack_count: 3 }),
          i("toros", "Sessiz 140 mm Kasa Fanı", 420, { fan_size: 140, rgb: false }),
        ]),
        leaf("radyator", "Radyatör", [
          i("toros", "Bakır 360 Radyatör", 2900, { fan_size: 360, material: "Bakır" }),
          i("toros", "Bakır 240 Radyatör", 1900, { fan_size: 240, material: "Bakır" }),
        ]),
        leaf("termal-macun", "Termal Macun", [
          i("toros", "Isı Transfer Termal Macun 4 g", 220, {}),
          i("kartal", "Yüksek Performans Termal Macun 2 g", 290, {}),
        ]),
      ]),
      node("genisleme-karti", "Genişleme Kartları", [
        leaf("ses-karti", "Dahili Ses Kartı", [
          i("tuna-akustik", "PCIe 7.1 Ses Kartı", 1900, { interface: "PCIe x1" }),
          i("tuna-akustik", "Studio PCIe Ses Kartı", 4200, { interface: "PCIe x1" }),
        ]),
        leaf("ag-karti", "Ağ Kartı", [
          i("atlasnet", "2,5 Gbps PCIe Ethernet Kartı", 850, {
            interface: "PCIe x1",
            network_speed: "2,5 Gbps",
          }),
          i("atlasnet", "Wi-Fi 7 PCIe Kartı", 1600, { interface: "PCIe x1", wifi_standard: "Wi-Fi 7" }),
        ]),
        leaf("pcie-genisleme-karti", "PCIe Genişleme Kartı", [
          i("bora", "4 Port USB 3.2 PCIe Kartı", 650, { interface: "PCIe x1", port_count: 4 }),
          i("bora", "Çift M.2 NVMe PCIe Adaptörü", 900, { interface: "PCIe x8" }),
        ]),
        leaf("raid-kontrolcu", "RAID Kontrolcüsü", [
          i("toros", "8 Port SATA RAID Kartı", 4900, { interface: "PCIe x8", port_count: 8 }),
          i("toros", "NVMe RAID Kontrolcüsü", 9800, { interface: "PCIe x16", port_count: 4 }),
        ]),
      ]),
    ],
  },
  {
    slug: "hazir-bilgisayar",
    name: "Hazır Bilgisayar",
    sortOrder: 95,
    image: "desktop",
    attrs: ["cpu_model", "gpu_model", "ram", "storage_capacity", "form_factor", "os_platform", "color"],
    tree: [
      leaf("gaming-pc", "Gaming PC", [
        i(
          "kartal",
          "Arena G7 Gaming PC",
          52000,
          { cpu_model: "Octa 7", gpu_model: "Prism P7", form_factor: "Tower", os_platform: "Windows" },
          pcConfig([16, 1000, 0], [32, 2000, 6900]),
        ),
        i("novabyte", "Forge Desktop Gaming PC", 68000, {
          cpu_model: "Octa 9",
          gpu_model: "Volkan V8",
          form_factor: "Tower",
          os_platform: "Windows",
          ram: 32,
          storage_capacity: gb(2000),
        }),
      ]),
      leaf("ofis-bilgisayari", "Ofis Bilgisayarı", [
        i(
          "mavi-ofis",
          "Pro Masaüstü",
          17500,
          { cpu_model: "Hexa 5", gpu_model: IGPU, form_factor: "Tower", os_platform: "Windows" },
          pcConfig([8, 512, 0], [16, 1000, 3400]),
        ),
        i("pera-elektronik", "İş Masaüstü", 14900, {
          cpu_model: "Quad 3",
          gpu_model: IGPU,
          form_factor: "Mini Tower",
          os_platform: "Windows",
          ram: 8,
          storage_capacity: 512,
        }),
      ]),
      leaf("is-istasyonu-pc", "İş İstasyonu", [
        i("novabyte", "Titan Workstation", 189000, {
          cpu_model: "Titan 32",
          gpu_model: "Prism Pro 20",
          form_factor: "Tower",
          os_platform: "Windows",
          ram: 128,
          storage_capacity: gb(4000),
        }),
        i("kuzey-teknoloji", "Kutup W Workstation", 245000, {
          cpu_model: "Kutup W48",
          gpu_model: "Volkan Studio 32",
          form_factor: "Tower",
          os_platform: "Linux",
          ram: 256,
          storage_capacity: gb(8000),
        }),
      ]),
      leaf("mini-pc", "Mini PC", [
        i(
          "ada-mobil",
          "Cep Mini PC",
          12900,
          { cpu_model: "Hexa 5 U", gpu_model: IGPU, form_factor: "Mini PC", os_platform: "Windows" },
          pcConfig([16, 512, 0], [32, 1000, 3200]),
        ),
        i("lumio", "Kutu Mini PC", 18900, {
          cpu_model: "Octa 7 H",
          gpu_model: IGPU,
          form_factor: "Mini PC",
          os_platform: "Windows",
          ram: 32,
          storage_capacity: gb(1000),
        }),
      ]),
      leaf("all-in-one-pc", "All-in-One PC", [
        i(
          "lumio",
          "Vista 24 All-in-One PC",
          27900,
          {
            cpu_model: "Hexa 5",
            gpu_model: IGPU,
            form_factor: "All-in-One",
            os_platform: "Windows",
            ram: 16,
            storage_capacity: 512,
            screen_size: 23.8,
          },
          colors("Beyaz", "Gümüş"),
        ),
        i("pera-elektronik", "Panorama 27 All-in-One PC", 34900, {
          cpu_model: "Octa 7",
          gpu_model: IGPU,
          form_factor: "All-in-One",
          os_platform: "Windows",
          ram: 16,
          storage_capacity: gb(1000),
          screen_size: 27,
        }),
      ]),
      leaf("toplama-bilgisayar", "Hazır Toplama Bilgisayar", [
        i("toros", "Hazır Toplama Oyun Sistemi", 38900, {
          cpu_model: "Kutup K7",
          gpu_model: "Volkan V6",
          form_factor: "Tower",
          os_platform: "İşletim sistemi yok",
          ram: 16,
          storage_capacity: gb(1000),
        }),
        i("toros", "Hazır Toplama Tasarım Sistemi", 61900, {
          cpu_model: "Kutup K9",
          gpu_model: "Prism P7",
          form_factor: "Tower",
          os_platform: "İşletim sistemi yok",
          ram: 64,
          storage_capacity: gb(2000),
        }),
      ]),
      leaf("sunucu", "Sunucu ve Rack Sunucu", [
        i("novabyte", "Rack R1 Sunucu", 98000, {
          cpu_model: "Titan 32",
          gpu_model: IGPU,
          form_factor: "Rack 1U",
          os_platform: "Linux",
          ram: 64,
          storage_capacity: gb(4000),
        }),
        i("kuzey-teknoloji", "Kule T2 Sunucu", 72000, {
          cpu_model: "Kutup K9",
          gpu_model: IGPU,
          form_factor: "Tower",
          os_platform: "Linux",
          ram: 64,
          storage_capacity: gb(8000),
        }),
      ]),
      leaf("barebone", "Barebone Bilgisayar", [
        i("ada-mobil", "Barebone Mini Kit", 7900, {
          cpu_model: "Hexa 5 U",
          gpu_model: IGPU,
          form_factor: "Mini PC",
          os_platform: "İşletim sistemi yok",
        }),
        i("toros", "Barebone ITX Sistem Kiti", 9900, {
          form_factor: "Mini-ITX",
          os_platform: "İşletim sistemi yok",
        }),
      ]),
    ],
  },
  {
    slug: "dizustu-bilgisayar",
    name: "Dizüstü Bilgisayar",
    sortOrder: 10,
    image: "laptop",
    existing: true,
    attrs: [],
    tree: [
      leaf("gaming-laptop", "Gaming Laptop", [
        i(
          "kartal",
          "Raptor 16 Gaming Laptop",
          62000,
          { cpu_model: "Octa 9 HX", gpu_model: "Prism P7", screen_size: 16, weight: 2.5, color: "Siyah" },
          pcConfig([16, 1000, 0], [32, 1000, 5200]),
        ),
        i(
          "novabyte",
          "Forge 15 Lite Gaming Laptop",
          41000,
          { cpu_model: "Hexa 5 H", gpu_model: "Prism P5", screen_size: 15.6, weight: 2.2, color: "Gri" },
          pcConfig([16, 512, 0], [16, 1000, 1900]),
        ),
      ]),
      leaf("ofis-laptop", "Ofis Laptop", [
        i(
          "mavi-ofis",
          "Book 15 Ofis Laptop",
          21900,
          { cpu_model: "Hexa 5 U", gpu_model: IGPU, screen_size: 15.6, weight: 1.7, color: "Gri" },
          pcConfig([8, 512, 0], [16, 512, 2200]),
        ),
        i("pera-elektronik", "İş Book 14", 24900, {
          cpu_model: "Octa 7 U",
          gpu_model: IGPU,
          screen_size: 14,
          weight: 1.4,
          color: "Gümüş",
          ram: 16,
          storage_capacity: 512,
        }),
      ]),
      leaf("ogrenci-laptop", "Öğrenci Laptop", [
        i("ada-mobil", "Okul 14 Laptop", 13900, {
          cpu_model: "Quad 3 U",
          gpu_model: IGPU,
          screen_size: 14,
          weight: 1.5,
          color: "Mavi",
          ram: 8,
          storage_capacity: 256,
        }),
        i("lumio", "Kampüs 15 Laptop", 16900, {
          cpu_model: "Hexa 5 U",
          gpu_model: IGPU,
          screen_size: 15.6,
          weight: 1.65,
          color: "Gri",
          ram: 8,
          storage_capacity: 512,
        }),
      ]),
      leaf("is-istasyonu-laptop", "İş İstasyonu Laptop", [
        i("novabyte", "Titan Mobile 16", 119000, {
          cpu_model: "Octa 9 HX",
          gpu_model: "Prism Pro 12 Mobil",
          screen_size: 16,
          weight: 2.4,
          color: "Siyah",
          ram: 64,
          storage_capacity: gb(2000),
        }),
        i("kuzey-teknoloji", "Kutup Pro W17", 98000, {
          cpu_model: "Octa 9 HX",
          gpu_model: "Prism Pro 12 Mobil",
          screen_size: 17.3,
          weight: 2.9,
          color: "Gri",
          ram: 32,
          storage_capacity: gb(1000),
        }),
      ]),
      leaf("ultrabook", "Ultrabook", [
        i(
          "lumio",
          "Air 14 Ultra",
          46000,
          {
            cpu_model: "Octa 7 U",
            gpu_model: IGPU,
            screen_size: 14,
            weight: 1.1,
            ram: 16,
            storage_capacity: gb(1000),
          },
          colors("Gümüş", "Gri"),
        ),
        i("vira", "Slim 13 Carbon", 52000, {
          cpu_model: "Octa 7 U",
          gpu_model: IGPU,
          screen_size: 13.3,
          weight: 0.98,
          color: "Siyah",
          ram: 32,
          storage_capacity: gb(1000),
        }),
      ]),
      leaf("2si-1-arada-laptop", "2'si 1 Arada Laptop", [
        i("lumio", "Flex 13 Dönüşebilir Laptop", 28900, {
          cpu_model: "Hexa 5 U",
          gpu_model: IGPU,
          screen_size: 13.3,
          weight: 1.3,
          color: "Gümüş",
          ram: 16,
          storage_capacity: 512,
        }),
        i("ada-mobil", "Twist 14 2'si 1 Arada Laptop", 25900, {
          cpu_model: "Hexa 5 U",
          gpu_model: IGPU,
          screen_size: 14,
          weight: 1.45,
          color: "Gri",
          ram: 8,
          storage_capacity: 512,
        }),
      ]),
      leaf("bulut-laptop", "Bulut Tabanlı Hafif Laptop", [
        i("ada-mobil", "Bulut 11 Laptop", 8900, {
          cpu_model: "Quad 3 U",
          gpu_model: IGPU,
          screen_size: 11.6,
          weight: 1.1,
          color: "Beyaz",
          ram: 4,
          storage_capacity: 64,
        }),
        i("pera-elektronik", "Bulut 14 Laptop", 10900, {
          cpu_model: "Quad 3 U",
          gpu_model: IGPU,
          screen_size: 14,
          weight: 1.35,
          color: "Gri",
          ram: 8,
          storage_capacity: 128,
        }),
      ]),
      leaf("mini-laptop", "Mini ve Taşınabilir Bilgisayar", [
        i("ada-mobil", "Cep 8 Mini Laptop", 15900, {
          cpu_model: "Quad 3 U",
          gpu_model: IGPU,
          screen_size: 8,
          weight: 0.65,
          color: "Siyah",
          ram: 8,
          storage_capacity: 256,
        }),
        i("vira", "Mini 10 Laptop", 18900, {
          cpu_model: "Hexa 5 U",
          gpu_model: IGPU,
          screen_size: 10.1,
          weight: 0.8,
          color: "Gümüş",
          ram: 16,
          storage_capacity: 512,
        }),
      ]),
    ],
  },
  {
    slug: "monitor",
    name: "Monitör & Görüntü",
    sortOrder: 40,
    image: "monitor",
    existing: true,
    attrs: ["resolution"],
    tree: [
      leaf("ofis-monitoru", "Ofis Monitörü", [
        i("mavi-ofis", "24 IPS Ofis Monitörü", 3900, {
          screen_size: 24,
          refresh_rate: 75,
          panel_type: "IPS",
          resolution: "1080p",
          energy_class: "C",
        }),
        i("pera-elektronik", "Göz Dostu 27 Monitör", 5900, {
          screen_size: 27,
          refresh_rate: 100,
          panel_type: "IPS",
          resolution: "1440p",
          energy_class: "D",
        }),
      ]),
      leaf("gaming-monitor", "Gaming Monitör", [
        i("kartal", "Hız 27 Gaming Monitör", 9900, {
          screen_size: 27,
          refresh_rate: 180,
          panel_type: "IPS",
          resolution: "1440p",
          energy_class: "E",
        }),
        i("kartal", "Hız 24 Gaming Monitör", 5900, {
          screen_size: 24,
          refresh_rate: 240,
          panel_type: "TN",
          resolution: "1080p",
          energy_class: "E",
        }),
      ]),
      leaf("oled-monitor", "OLED ve QD-OLED Monitör", [
        i("lumio", "Derin 27 OLED Monitör", 24900, {
          screen_size: 27,
          refresh_rate: 240,
          panel_type: "OLED",
          resolution: "1440p",
          energy_class: "F",
        }),
        i("novabyte", "Kuantum 34 QD-OLED Monitör", 36900, {
          screen_size: 34,
          refresh_rate: 175,
          panel_type: "QD-OLED",
          resolution: "1440p",
          energy_class: "F",
        }),
      ]),
      leaf("ips-va-monitor", "IPS ve VA Monitör", [
        i("pera-elektronik", "Kavisli 32 VA Monitör", 7900, {
          screen_size: 32,
          refresh_rate: 165,
          panel_type: "VA",
          resolution: "1440p",
          energy_class: "E",
        }),
        i("lumio", "Renk 27 IPS Monitör", 8900, {
          screen_size: 27,
          refresh_rate: 144,
          panel_type: "IPS",
          resolution: "1440p",
          energy_class: "E",
        }),
      ]),
      leaf("4k-8k-monitor", "4K ve 8K Monitör", [
        i("lumio", "Net 32 4K Monitör", 15900, {
          screen_size: 32,
          refresh_rate: 144,
          panel_type: "IPS",
          resolution: "4K",
          energy_class: "F",
        }),
        i("novabyte", "Studio 32 8K Monitör", 129000, {
          screen_size: 32,
          refresh_rate: 60,
          panel_type: "IPS",
          resolution: "8K",
          energy_class: "G",
        }),
      ]),
      leaf("ultrawide-monitor", "Ultrawide Monitör", [
        i("kartal", "Geniş 34 Ultrawide Monitör", 13900, {
          screen_size: 34,
          refresh_rate: 165,
          panel_type: "VA",
          resolution: "1440p",
          energy_class: "F",
        }),
        i("pera-elektronik", "Panorama 40 Ultrawide Monitör", 21900, {
          screen_size: 40,
          refresh_rate: 120,
          panel_type: "IPS",
          resolution: "5K",
          energy_class: "F",
        }),
      ]),
      leaf("tasinabilir-monitor", "Taşınabilir Monitör", [
        i("ada-mobil", "Yanımda 15,6 Taşınabilir Monitör", 3900, {
          screen_size: 15.6,
          refresh_rate: 60,
          panel_type: "IPS",
          resolution: "1080p",
        }),
        i("lumio", "Seyyah 16 Taşınabilir Monitör", 6400, {
          screen_size: 16,
          refresh_rate: 144,
          panel_type: "IPS",
          resolution: "1440p",
        }),
      ]),
      leaf("monitor-aksesuar", "Monitör Kolu, Standı ve Işığı", [
        i("bora", "Tekli Gazlı Monitör Kolu", 1400, { compatibility: "17–32 inç, VESA 75/100" }),
        i("bora", "Çiftli Monitör Kolu", 2300, { compatibility: "17–32 inç, VESA 75/100" }),
        i("mavi-ofis", "Monitör Üstü Işık Çubuğu", 1100, {
          compatibility: "Tüm monitörler (USB-C beslemeli)",
        }),
      ]),
      leaf("projektor", "Projektör ve Aksesuarları", [
        i("pera-elektronik", "Sinema 4K Projektör", 32900, { resolution: "4K" }),
        i("ada-mobil", "Cep Projektör", 5900, { resolution: "1080p" }),
        i("bora", "100 inç Projeksiyon Perdesi", 1900, { screen_size: 100 }),
      ]),
    ],
  },
  {
    slug: "klavye",
    name: "Klavye",
    sortOrder: 100,
    image: "keyboard",
    attrs: ["switch_type", "connection_type", "keyboard_layout", "keyboard_size", "rgb", "color"],
    tree: [
      leaf("mekanik-klavye", "Mekanik Klavye", [
        i(
          "kartal",
          "K75 Mekanik Klavye",
          2900,
          { switch_type: "Mekanik", connection_type: "Kablolu", keyboard_size: "%75", rgb: true },
          layouts(),
        ),
        i(
          "bora",
          "Klasik Mekanik Klavye",
          1900,
          {
            switch_type: "Mekanik",
            connection_type: "Kablolu",
            keyboard_size: "Tam boy",
            keyboard_layout: "Türkçe Q",
            rgb: false,
          },
          colors("Siyah", "Beyaz"),
        ),
      ]),
      leaf("membran-klavye", "Membran Klavye", [
        i(
          "mavi-ofis",
          "Sessiz Membran Klavye",
          450,
          { switch_type: "Membran", connection_type: "Kablolu", keyboard_size: "Tam boy", rgb: false },
          layouts(),
        ),
        i("bora", "Işıklı Membran Klavye", 750, {
          switch_type: "Membran",
          connection_type: "Kablolu",
          keyboard_size: "Tam boy",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
      ]),
      leaf("optik-klavye", "Optik Klavye", [
        i("kartal", "Işık Hızı Optik TKL Klavye", 3400, {
          switch_type: "Optik",
          connection_type: "Kablolu",
          keyboard_size: "TKL",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
        i("kartal", "Optik Pro Tam Boy Klavye", 3900, {
          switch_type: "Optik",
          connection_type: "Kablolu",
          keyboard_size: "Tam boy",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
      ]),
      leaf("hall-effect-klavye", "Hall Effect Klavye", [
        i("kartal", "Manyetik 65 Hall Effect Klavye", 4600, {
          switch_type: "Hall Effect",
          connection_type: "Kablolu",
          keyboard_size: "%65",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
        i("kartal", "Manyetik TKL Hall Effect Klavye", 5400, {
          switch_type: "Hall Effect",
          connection_type: "Kablolu",
          keyboard_size: "TKL",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
      ]),
      leaf("kablosuz-klavye", "Kablosuz ve Bluetooth Klavye", [
        i(
          "mavi-ofis",
          "Çoklu Cihaz Bluetooth Klavye",
          1100,
          {
            switch_type: "Makas",
            connection_type: "Bluetooth",
            keyboard_size: "Tam boy",
            keyboard_layout: "Türkçe Q",
            rgb: false,
          },
          colors("Gri", "Beyaz"),
        ),
        i("bora", "75 Kablosuz Mekanik Klavye", 2700, {
          switch_type: "Mekanik",
          connection_type: "Kablosuz + Bluetooth",
          keyboard_size: "%75",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
      ]),
      leaf("gaming-klavye", "Gaming Klavye", [
        i("kartal", "Savaşçı Gaming Klavye", 2400, {
          switch_type: "Mekanik",
          connection_type: "Kablolu",
          keyboard_size: "Tam boy",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
        i("kartal", "60 Turnuva Klavyesi", 2100, {
          switch_type: "Mekanik",
          connection_type: "Kablolu",
          keyboard_size: "%60",
          keyboard_layout: "İngilizce Q",
          rgb: true,
        }),
      ]),
      leaf("ergonomik-klavye", "Ergonomik Klavye", [
        i("mavi-ofis", "Bölünmüş Ergonomik Klavye", 1900, {
          switch_type: "Membran",
          connection_type: "Kablosuz",
          keyboard_size: "Tam boy",
          keyboard_layout: "Türkçe Q",
          rgb: false,
        }),
        i("bora", "Split Mekanik Klavye", 4400, {
          switch_type: "Mekanik",
          connection_type: "Kablolu",
          keyboard_size: "%65",
          keyboard_layout: "İngilizce Q",
          rgb: true,
        }),
      ]),
      leaf("kompakt-klavye", "%60, %65, %75 ve TKL Klavye", [
        i("bora", "65 Kompakt Mekanik Klavye", 1700, {
          switch_type: "Mekanik",
          connection_type: "Kablolu",
          keyboard_size: "%65",
          keyboard_layout: "Türkçe Q",
          rgb: true,
        }),
        i("bora", "TKL Mekanik Klavye", 1800, {
          switch_type: "Mekanik",
          connection_type: "Kablolu",
          keyboard_size: "TKL",
          keyboard_layout: "Türkçe Q",
          rgb: false,
        }),
      ]),
      leaf("turkce-qf-klavye", "Türkçe Q/F Klavye", [
        i("mavi-ofis", "F Klavye", 520, {
          switch_type: "Membran",
          connection_type: "Kablolu",
          keyboard_size: "Tam boy",
          keyboard_layout: "Türkçe F",
          rgb: false,
        }),
        i("bora", "Mekanik F Klavye", 2100, {
          switch_type: "Mekanik",
          connection_type: "Kablolu",
          keyboard_size: "Tam boy",
          keyboard_layout: "Türkçe F",
          rgb: false,
        }),
      ]),
      leaf("klavye-aksesuar", "Switch, Keycap ve Klavye Aksesuarları", [
        i("kartal", "Lineer Switch Seti (70 Adet)", 950, { switch_type: "Mekanik", pack_count: 70 }),
        i(
          "kartal",
          "PBT Keycap Seti Türkçe Q",
          1200,
          { keyboard_layout: "Türkçe Q" },
          colors("Siyah", "Beyaz"),
        ),
        i("bora", "Tam Boy Bilek Desteği", 450, {}),
        i("bora", "Kablosuz Numpad", 690, { connection_type: "Kablosuz" }),
        i("kartal", "Spiral USB-C Klavye Kablosu", 650, { cable_length: 1.5 }),
      ]),
    ],
  },
  {
    slug: "mouse-aksesuar",
    name: "Mouse ve Masaüstü Aksesuarları",
    sortOrder: 105,
    image: "mouse",
    attrs: ["dpi", "connection_type", "rgb", "material", "color"],
    tree: [
      leaf("gaming-mouse", "Gaming Mouse", [
        i(
          "kartal",
          "Hafif 55 Gaming Mouse",
          1900,
          { dpi: 26000, connection_type: "Kablolu", rgb: true },
          colors("Siyah", "Beyaz"),
        ),
        i("kartal", "Pro Kablosuz Gaming Mouse", 3400, {
          dpi: 30000,
          connection_type: "Kablosuz",
          rgb: true,
          color: "Siyah",
        }),
      ]),
      leaf("kablosuz-mouse", "Kablosuz Mouse", [
        i(
          "mavi-ofis",
          "Sessiz Kablosuz Mouse",
          390,
          { dpi: 1600, connection_type: "Kablosuz", rgb: false },
          colors("Siyah", "Gri", "Mavi"),
        ),
        i("bora", "Bluetooth Çift Mod Mouse", 650, {
          dpi: 4000,
          connection_type: "Kablosuz + Bluetooth",
          rgb: false,
          color: "Gri",
        }),
      ]),
      leaf("ofis-mouse", "Ofis Mouse", [
        i("mavi-ofis", "Kablolu Ofis Mouse", 190, {
          dpi: 1200,
          connection_type: "Kablolu",
          rgb: false,
          color: "Siyah",
        }),
        i("pera-elektronik", "Şarjlı Ofis Mouse", 520, {
          dpi: 2400,
          connection_type: "Kablosuz",
          rgb: false,
          color: "Gümüş",
        }),
      ]),
      leaf("ergonomik-mouse", "Ergonomik ve Dikey Mouse", [
        i("mavi-ofis", "Dikey Ergonomik Mouse", 890, {
          dpi: 2400,
          connection_type: "Kablosuz",
          rgb: false,
          color: "Siyah",
        }),
        i("bora", "Ergonomik Bluetooth Mouse", 1300, {
          dpi: 4000,
          connection_type: "Kablosuz + Bluetooth",
          rgb: false,
          color: "Gri",
        }),
      ]),
      leaf("trackball-mouse", "Trackball Mouse", [
        i("mavi-ofis", "Başparmak Trackball", 1700, {
          dpi: 2000,
          connection_type: "Kablosuz + Bluetooth",
          rgb: false,
          color: "Gri",
        }),
        i("bora", "Büyük Toplu Trackball", 2100, {
          dpi: 1600,
          connection_type: "Kablolu",
          rgb: false,
          color: "Siyah",
        }),
      ]),
      leaf("fps-mmo-mouse", "FPS ve MMO Mouse", [
        i("kartal", "FPS Ultra Hafif Mouse", 2600, {
          dpi: 32000,
          connection_type: "Kablosuz",
          rgb: false,
          color: "Beyaz",
        }),
        i("kartal", "MMO 12 Tuşlu Mouse", 1800, {
          dpi: 20000,
          connection_type: "Kablolu",
          rgb: true,
          color: "Siyah",
        }),
      ]),
      leaf("mouse-pad", "Mouse Pad ve Desk Mat", [
        i("kartal", "Kontrol Mouse Pad XL", 450, { material: "Kumaş", rgb: false, color: "Siyah" }),
        i("kartal", "RGB Desk Mat", 990, { material: "Kumaş", rgb: true, color: "Siyah" }),
        i("bora", "Keçe Desk Mat", 520, { material: "Keçe", rgb: false }, colors("Gri", "Lacivert")),
      ]),
      leaf("mouse-aksesuar-seti", "Mouse Bungee, Grip ve Skate", [
        i("kartal", "Mouse Bungee", 390, { rgb: false }),
        i("kartal", "Mouse Grip Bant Seti", 190, { material: "Kauçuk" }),
        i("kartal", "PTFE Mouse Skate Seti", 240, { material: "PTFE" }),
      ]),
      leaf("masaustu-duzen", "Kablo Düzenleyici ve Masaüstü Standları", [
        i("bora", "Masa Altı Kablo Kanalı", 350, { material: "Metal" }),
        i("bora", "Kulaklık Askısı", 290, { material: "Alüminyum" }),
        i("mavi-ofis", "Ahşap Masaüstü Rafı", 890, { material: "Ahşap" }),
      ]),
    ],
  },
  {
    slug: "kulaklik-ses",
    name: "Kulaklık ve Ses",
    sortOrder: 110,
    image: "headphones",
    attrs: ["connection_type", "interface", "power_watt", "rgb", "color"],
    tree: [
      leaf("gaming-kulaklik", "Gaming Kulaklık", [
        i("kartal", "Savaş 7.1 Gaming Kulaklık", 1900, {
          connection_type: "Kablolu",
          interface: "USB-A",
          rgb: true,
          color: "Siyah",
        }),
        i(
          "kartal",
          "Kablosuz Pro Gaming Kulaklık",
          4400,
          { connection_type: "Kablosuz + Bluetooth", interface: "USB-C alıcı", rgb: false },
          colors("Siyah", "Beyaz"),
        ),
      ]),
      leaf("bluetooth-kulaklik", "Kablosuz ve Bluetooth Kulaklık", [
        i(
          "tuna-akustik",
          "Sessiz ANC Kulak Üstü Kulaklık",
          3900,
          { connection_type: "Bluetooth", interface: "USB-C şarj" },
          colors("Siyah", "Bej", "Lacivert"),
        ),
        i("tuna-akustik", "Hafif Bluetooth Kulaklık", 1400, {
          connection_type: "Bluetooth",
          interface: "USB-C şarj",
          color: "Siyah",
        }),
      ]),
      leaf("studyo-kulakligi", "Stüdyo Kulaklığı", [
        i("tuna-akustik", "Stüdyo Referans 80 Kulaklık", 3400, {
          connection_type: "Kablolu",
          interface: "3,5 mm / 6,3 mm",
          color: "Siyah",
        }),
        i("tuna-akustik", "Açık Arka Stüdyo Kulaklığı", 5900, {
          connection_type: "Kablolu",
          interface: "3,5 mm / 6,3 mm",
          color: "Gri",
        }),
      ]),
      leaf("kulak-ici-kulaklik", "Kulak İçi Kulaklık", [
        i(
          "tuna-akustik",
          "Cep TWS Kulak İçi Kulaklık",
          1600,
          { connection_type: "Bluetooth", interface: "USB-C şarj" },
          colors("Siyah", "Beyaz"),
        ),
        i("tuna-akustik", "Kablolu Kulak İçi Monitör", 1100, {
          connection_type: "Kablolu",
          interface: "3,5 mm",
          color: "Siyah",
        }),
      ]),
      leaf("mikrofon", "USB ve XLR Mikrofon", [
        i("yildiz-studyo", "USB Kondenser Mikrofon", 1900, {
          connection_type: "Kablolu",
          interface: "USB-C",
        }),
        i("yildiz-studyo", "XLR Dinamik Mikrofon", 3400, { connection_type: "Kablolu", interface: "XLR" }),
      ]),
      leaf("podcast-mikrofonu", "Podcast Mikrofonu", [
        i("yildiz-studyo", "Podcast USB/XLR Mikrofon", 4200, {
          connection_type: "Kablolu",
          interface: "USB-C + XLR",
        }),
        i("tuna-akustik", "Yayın Dinamik Mikrofon", 2900, { connection_type: "Kablolu", interface: "XLR" }),
      ]),
      leaf("mikrofon-aksesuar", "Mikrofon Kolu, Standı ve Pop Filtresi", [
        i("yildiz-studyo", "Masaüstü Mikrofon Kolu", 890, {}),
        i("yildiz-studyo", "Çift Katmanlı Pop Filtresi", 220, {}),
        i("yildiz-studyo", "Masa Tipi Mikrofon Standı", 390, {}),
      ]),
      leaf("dac-amfi", "DAC, Ses Kartı ve Kulaklık Amfisi", [
        i("tuna-akustik", "Cep USB-C DAC", 1300, { interface: "USB-C" }),
        i("tuna-akustik", "Masaüstü DAC ve Kulaklık Amfisi", 5400, { interface: "USB-B / Optik" }),
        i("tuna-akustik", "Harici USB Ses Kartı", 2400, { interface: "USB-C" }),
      ]),
      leaf("hoparlor-soundbar", "Hoparlör, Soundbar ve Stüdyo Monitörü", [
        i("tuna-akustik", "Masaüstü 2.0 Hoparlör", 1600, {
          power_watt: 20,
          connection_type: "Kablosuz + Bluetooth",
          color: "Siyah",
        }),
        i("tuna-akustik", "Sinema Soundbar 3.1", 7900, {
          power_watt: 240,
          connection_type: "Bluetooth",
          color: "Siyah",
        }),
        i("tuna-akustik", "Stüdyo Monitör 5 inç (Çift)", 8400, {
          power_watt: 70,
          connection_type: "Kablolu",
          interface: "XLR / TRS",
        }),
      ]),
      leaf("ses-mikseri", "Ses Mikseri ve Ses Aksesuarları", [
        i("yildiz-studyo", "4 Kanallı USB Mikser", 3900, { interface: "USB-B" }),
        i("yildiz-studyo", "Yayın Ses Mikseri", 6900, { interface: "USB-C" }),
        i("tuna-akustik", "XLR Mikrofon Kablosu", 290, { interface: "XLR" }, lengths([3, 0], [6, 90])),
      ]),
    ],
  },
  {
    slug: "yayinci-ekipmanlari",
    name: "Yayıncı ve İçerik Üretici",
    sortOrder: 115,
    image: "camera",
    attrs: ["resolution", "interface", "connection_type", "power_watt"],
    tree: [
      leaf("web-kamerasi", "Web Kamerası", [
        i("yildiz-studyo", "1080p Web Kamerası", 1100, { resolution: "1080p", interface: "USB-A" }),
        i("yildiz-studyo", "4K Yayın Web Kamerası", 3900, { resolution: "4K", interface: "USB-C" }),
      ]),
      leaf("icerik-kamerasi", "1080p ve 4K Kamera", [
        i("yildiz-studyo", "Vlog 4K Kamera", 15900, { resolution: "4K", interface: "USB-C / micro HDMI" }),
        i("lumio", "Aksiyon 4K Kamera", 8900, { resolution: "4K", interface: "USB-C" }),
      ]),
      leaf("capture-card", "Capture Card", [
        i("yildiz-studyo", "4K60 Harici Capture Card", 4900, { resolution: "4K", interface: "USB-C" }),
        i("yildiz-studyo", "1080p USB Capture Card", 1500, { resolution: "1080p", interface: "USB-A" }),
      ]),
      leaf("makro-panel", "Yayın Kontrol ve Makro Paneli", [
        i("yildiz-studyo", "15 Tuşlu Yayın Kontrol Paneli", 3900, { interface: "USB-C" }),
        i("kartal", "6 Tuşlu Makro Paneli", 1300, { interface: "USB-C" }),
      ]),
      leaf("yayin-isigi", "Ring Light, Key Light ve Softbox", [
        i("yildiz-studyo", "18 inç Ring Light", 1400, { power_watt: 45 }),
        i("yildiz-studyo", "Masaüstü Key Light", 3400, { power_watt: 60 }),
        i("yildiz-studyo", "Softbox Işık Seti (2'li)", 2600, { power_watt: 170 }),
      ]),
      leaf("green-screen", "Green Screen", [
        i("yildiz-studyo", "Katlanır Green Screen", 2400, {}),
        i("yildiz-studyo", "Sandalye Arkası Green Screen", 1300, {}),
      ]),
      leaf("tripod-teleprompter", "Tripod, Kamera Kolu ve Teleprompter", [
        i("yildiz-studyo", "Alüminyum Tripod 170 cm", 1200, {}),
        i("yildiz-studyo", "Masa Tipi Kamera Kolu", 990, {}),
        i("yildiz-studyo", "Tablet Teleprompter", 3900, {}),
      ]),
      leaf("yayinci-mikrofon-seti", "Yayıncı Mikrofon Seti", [
        i("yildiz-studyo", "Yayıncı Başlangıç Seti (Mikrofon + Kol + Filtre)", 2900, {
          interface: "USB-C",
          connection_type: "Kablolu",
        }),
        i("tuna-akustik", "Podcast İkili Mikrofon Seti", 6400, {
          interface: "XLR",
          connection_type: "Kablolu",
        }),
      ]),
    ],
  },
  {
    slug: "gaming-ekipmanlari",
    name: "Gaming Ekipmanları",
    sortOrder: 120,
    image: "gamepad",
    attrs: ["connection_type", "compatibility", "material", "rgb", "color"],
    tree: [
      leaf("oyuncu-koltugu", "Oyuncu Koltuğu", [
        i("kartal", "Pro Oyuncu Koltuğu", 6900, { material: "Suni deri" }, colors("Siyah", "Mavi", "Beyaz")),
        i("kartal", "Kumaş Ergonomik Oyuncu Koltuğu", 8900, { material: "Kumaş" }, colors("Gri", "Siyah")),
      ]),
      leaf("gaming-masasi", "Gaming Masası", [
        i("kartal", "140 cm RGB Oyun Masası", 4900, {
          material: "Karbon desen MDF",
          rgb: true,
          color: "Siyah",
        }),
        i("kartal", "Elektrikli Yükseklik Ayarlı Masa", 11900, {
          material: "Çelik + MDF",
          rgb: false,
          color: "Siyah",
        }),
      ]),
      leaf("gamepad", "Gamepad ve Kontrolcü", [
        i(
          "kartal",
          "Kablosuz Gamepad",
          1400,
          { connection_type: "Kablosuz + Bluetooth", compatibility: "PC / Android" },
          colors("Siyah", "Beyaz"),
        ),
        i("kartal", "Pro Hall Effect Gamepad", 2600, {
          connection_type: "Kablosuz",
          compatibility: "PC / Android / iOS",
          color: "Siyah",
        }),
      ]),
      leaf("yaris-direksiyonu", "Yarış Direksiyonu, Pedal ve Vites", [
        i("kartal", "Force Feedback Direksiyon Seti", 11900, {
          connection_type: "Kablolu",
          compatibility: "PC",
        }),
        i("kartal", "Yük Hücreli Pedal Seti", 6900, { connection_type: "Kablolu", compatibility: "PC" }),
        i("kartal", "H Vites Seti", 3400, { connection_type: "Kablolu", compatibility: "PC" }),
      ]),
      leaf("joystick", "Joystick ve Flight Stick", [
        i("kartal", "Uçuş Joystick", 2900, { connection_type: "Kablolu", compatibility: "PC" }),
        i("kartal", "HOTAS Gaz Kolu Seti", 6900, { connection_type: "Kablolu", compatibility: "PC" }),
      ]),
      leaf("arcade-stick", "Arcade Stick", [
        i("kartal", "Dövüş Arcade Stick", 4900, { connection_type: "Kablolu", compatibility: "PC" }),
        i("kartal", "Tuşlu Dövüş Kontrolcüsü", 5900, { connection_type: "Kablolu", compatibility: "PC" }),
      ]),
      leaf("sim-racing-kokpit", "Sim Racing Kokpiti", [
        i("kartal", "Alüminyum Profil Sim Kokpit", 18900, { material: "Alüminyum" }),
        i("kartal", "Katlanır Direksiyon Standı", 3900, { material: "Çelik" }),
      ]),
      leaf("vr-basligi", "VR Başlığı ve Aksesuarları", [
        i(
          "novabyte",
          "Vizyon VR Başlığı",
          19900,
          { connection_type: "Kablosuz", compatibility: "Bağımsız / PC" },
          storage([128, 0], [256, 2400]),
        ),
        i("kartal", "VR Yüz Yastığı ve Kayış Seti", 1200, { compatibility: "Novabyte Vizyon" }),
      ]),
      leaf("tasinabilir-oyun-pc", "Taşınabilir Oyun Bilgisayarı", [
        i(
          "novabyte",
          "Cep Oyun 7",
          24900,
          { compatibility: "PC oyun kütüphaneleri", screen_size: 7 },
          storage([512, 0], [1000, 3500]),
        ),
        i("kartal", "El Oyun Bilgisayarı 8", 27900, {
          compatibility: "PC oyun kütüphaneleri",
          screen_size: 8,
          storage_capacity: gb(1000),
        }),
      ]),
      leaf("oyun-konsolu", "Oyun Konsolu ve Konsol Aksesuarları", [
        i("novabyte", "Salon Oyun Konsolu", 21900, {
          compatibility: "Novabyte oyun mağazası",
          storage_capacity: gb(1000),
        }),
        i("kartal", "Konsol Kontrolcü Şarj İstasyonu", 790, { compatibility: "Novabyte Salon" }),
        i("kartal", "Konsol Taşıma Çantası", 990, {
          compatibility: "Novabyte Salon",
          material: "Su itici kumaş",
        }),
      ]),
    ],
  },
  {
    slug: "ag-ekipmanlari",
    name: "Ağ ve İnternet",
    sortOrder: 125,
    image: "router",
    attrs: ["wifi_standard", "port_count", "network_speed", "interface", "cable_length"],
    tree: [
      leaf("modem", "Modem", [
        i("atlasnet", "VDSL2 Fiber Uyumlu Modem", 2400, {
          wifi_standard: "Wi-Fi 6",
          port_count: 4,
          network_speed: "1 Gbps",
        }),
        i("atlasnet", "4.5G Mobil Modem", 3400, {
          wifi_standard: "Wi-Fi 6",
          port_count: 2,
          network_speed: "1 Gbps",
        }),
      ]),
      leaf("router", "Router", [
        i("atlasnet", "AX3000 Router", 2900, {
          wifi_standard: "Wi-Fi 6",
          port_count: 4,
          network_speed: "1 Gbps",
        }),
        i("atlasnet", "BE9300 Oyun Router", 8900, {
          wifi_standard: "Wi-Fi 7",
          port_count: 4,
          network_speed: "2,5 Gbps",
        }),
      ]),
      leaf("mesh-wifi", "Mesh Wi-Fi", [
        i("atlasnet", "Mesh 6 (3'lü Paket)", 6900, {
          wifi_standard: "Wi-Fi 6",
          port_count: 2,
          network_speed: "1 Gbps",
        }),
        i("atlasnet", "Mesh 7 (2'li Paket)", 12900, {
          wifi_standard: "Wi-Fi 7",
          port_count: 3,
          network_speed: "2,5 Gbps",
        }),
      ]),
      leaf("wifi-adaptoru", "Wi-Fi Adaptörü", [
        i("atlasnet", "USB Wi-Fi 6 Adaptörü", 590, { wifi_standard: "Wi-Fi 6", interface: "USB 3.2" }),
        i("atlasnet", "Wi-Fi 6E PCIe Adaptörü", 1300, { wifi_standard: "Wi-Fi 6E", interface: "PCIe x1" }),
      ]),
      leaf("pcie-ethernet-karti", "PCIe Ethernet Kartı", [
        i("atlasnet", "10 Gbps PCIe Ethernet Kartı", 3900, {
          network_speed: "10 Gbps",
          interface: "PCIe x4",
          port_count: 1,
        }),
        i("atlasnet", "Çift Port 2,5 Gbps Ethernet Kartı", 1900, {
          network_speed: "2,5 Gbps",
          interface: "PCIe x1",
          port_count: 2,
        }),
      ]),
      leaf("access-point", "Access Point", [
        i("atlasnet", "Tavan Tipi Wi-Fi 6 Access Point", 3900, {
          wifi_standard: "Wi-Fi 6",
          port_count: 1,
          network_speed: "1 Gbps",
        }),
        i("atlasnet", "Dış Mekân Access Point", 5900, {
          wifi_standard: "Wi-Fi 6",
          port_count: 1,
          network_speed: "1 Gbps",
        }),
      ]),
      leaf("ag-switch", "Switch ve PoE Switch", [
        i("atlasnet", "8 Port Gigabit Switch", 690, { port_count: 8, network_speed: "1 Gbps" }),
        i("atlasnet", "16 Port PoE+ Switch", 5900, { port_count: 16, network_speed: "1 Gbps" }),
        i("atlasnet", "8 Port 2,5 Gbps Switch", 2900, { port_count: 8, network_speed: "2,5 Gbps" }),
      ]),
      leaf("ag-kablosu", "Ağ Kablosu", [
        i(
          "bora",
          "Cat6 Ethernet Kablosu",
          120,
          { interface: "RJ45 Cat6", network_speed: "1 Gbps" },
          lengths([2, 0], [5, 60], [10, 150]),
        ),
        i(
          "bora",
          "Cat8 Ethernet Kablosu",
          290,
          { interface: "RJ45 Cat8", network_speed: "25 Gbps" },
          lengths([1, 0], [3, 110]),
        ),
      ]),
      leaf("fiber-optik", "Fiber Optik Ekipman", [
        i("atlasnet", "LC-LC Fiber Patch Kablo", 260, { interface: "LC-LC OM3", cable_length: 3 }),
        i("atlasnet", "Fiber Medya Dönüştürücü", 1300, { interface: "SFP / RJ45", network_speed: "1 Gbps" }),
      ]),
      leaf("sfp-modulu", "SFP Modülü", [
        i("atlasnet", "10G SFP+ Modül", 1100, { interface: "SFP+", network_speed: "10 Gbps" }),
        i("atlasnet", "1G SFP Modül", 450, { interface: "SFP", network_speed: "1 Gbps" }),
      ]),
      leaf("nas-cihazi", "NAS Cihazı", [
        i("atlasnet", "2 Yuvalı NAS", 9900, { port_count: 1, network_speed: "2,5 Gbps" }),
        i("novabyte", "4 Yuvalı NAS", 18900, { port_count: 2, network_speed: "2,5 Gbps" }),
      ]),
      leaf("kvm-rack", "KVM Switch ve Rack Aksesuarları", [
        i("atlasnet", "2 Port HDMI KVM Switch", 1300, { port_count: 2, interface: "HDMI + USB" }),
        i("atlasnet", "9U Duvar Tipi Rack Kabin", 4900, {}),
        i("bora", "24 Port Patch Panel", 1400, { port_count: 24, interface: "RJ45 Cat6" }),
      ]),
    ],
  },
  {
    slug: "kablo-baglanti",
    name: "Kablo ve Bağlantı",
    sortOrder: 130,
    image: "cable",
    attrs: ["interface", "cable_length", "port_count", "power_watt", "color"],
    tree: [
      leaf("hdmi-kablosu", "HDMI Kablosu", [
        i("bora", "HDMI 2.1 8K Kablo", 260, { interface: "HDMI 2.1" }, lengths([1, 0], [2, 60], [3, 110])),
        i("bora", "Örgülü HDMI 2.0 Kablo", 160, { interface: "HDMI 2.0" }, lengths([1.5, 0], [5, 120])),
      ]),
      leaf("displayport-kablosu", "DisplayPort Kablosu", [
        i("bora", "DisplayPort 2.1 Kablo", 390, { interface: "DisplayPort 2.1" }, lengths([1, 0], [2, 80])),
        i("bora", "DisplayPort 1.4 Kablo", 220, { interface: "DisplayPort 1.4", cable_length: 1.8 }),
      ]),
      leaf("usb-kablosu", "USB-A ve USB-C Kablosu", [
        i(
          "bora",
          "USB-C - USB-C 100 W Kablo",
          220,
          { interface: "USB-C", power_watt: 100 },
          lengths([1, 0], [2, 40]),
        ),
        i(
          "bora",
          "USB-A - USB-C Hızlı Şarj Kablosu",
          120,
          { interface: "USB-A / USB-C", power_watt: 60 },
          lengths([1, 0], [2, 30]),
        ),
      ]),
      leaf("usb4-kablosu", "Thunderbolt ve USB4 Kablosu", [
        i("bora", "USB4 40 Gbps Kablo", 690, {
          interface: "USB4 (40 Gbps)",
          cable_length: 0.8,
          power_watt: 100,
        }),
        i("bora", "Aktif USB4 Kablo", 1400, {
          interface: "USB4 (40 Gbps)",
          cable_length: 2,
          power_watt: 240,
        }),
      ]),
      leaf("ethernet-kablosu", "Ethernet Kablosu", [
        i(
          "bora",
          "Cat6A Yassı Ethernet Kablosu",
          180,
          { interface: "RJ45 Cat6A" },
          lengths([3, 0], [10, 140]),
        ),
        i("bora", "Cat5e Ethernet Kablosu", 70, { interface: "RJ45 Cat5e" }, lengths([1, 0], [3, 30])),
      ]),
      leaf("sata-kablosu", "SATA Kablosu", [
        i("bora", "SATA III Veri Kablosu (2'li)", 90, { interface: "SATA III", cable_length: 0.5 }),
        i("bora", "SATA Güç Çoklayıcı Kablo", 110, { interface: "SATA güç", port_count: 4 }),
      ]),
      leaf("guc-kablosu", "Güç Kablosu", [
        i("bora", "C13 Güç Kablosu", 110, { interface: "IEC C13", cable_length: 1.5 }),
        i("bora", "C5 Yonca Güç Kablosu", 95, { interface: "IEC C5", cable_length: 1.5 }),
      ]),
      leaf("ses-kablosu", "Ses Kablosu", [
        i("bora", "3,5 mm AUX Kablo", 80, { interface: "3,5 mm" }, lengths([1, 0], [3, 40])),
        i("bora", "Optik Ses Kablosu", 160, { interface: "Toslink", cable_length: 2 }),
      ]),
      leaf("usb-hub", "USB Hub", [
        i("bora", "4 Port USB 3.2 Hub", 390, { interface: "USB-A 3.2", port_count: 4 }),
        i("bora", "7 Port Adaptörlü USB Hub", 990, { interface: "USB 3.2", port_count: 7 }),
      ]),
      leaf("type-c-dock", "Type-C Dock", [
        i(
          "bora",
          "8'i 1 Arada USB-C Dock",
          1500,
          { interface: "USB-C", port_count: 8, power_watt: 100 },
          colors("Gri", "Gümüş"),
        ),
        i("bora", "Çift Monitör USB-C Dock", 3900, { interface: "USB-C", port_count: 12, power_watt: 100 }),
      ]),
      leaf("hdmi-splitter-switch", "HDMI Splitter ve Switch", [
        i("bora", "1x2 HDMI Splitter 4K", 490, { interface: "HDMI 2.0", port_count: 2 }),
        i("bora", "3 Giriş HDMI Switch", 420, { interface: "HDMI 2.0", port_count: 3 }),
      ]),
      leaf("goruntu-donusturucu", "Görüntü Dönüştürücü", [
        i("bora", "USB-C - HDMI Dönüştürücü", 320, { interface: "USB-C / HDMI 2.0" }),
        i("bora", "DisplayPort - HDMI Dönüştürücü", 260, { interface: "DisplayPort / HDMI" }),
        i("bora", "HDMI - VGA Dönüştürücü", 190, { interface: "HDMI / VGA" }),
      ]),
      leaf("kart-okuyucu", "Kart Okuyucu ve Adaptör", [
        i("bora", "USB-C SD ve microSD Kart Okuyucu", 290, { interface: "USB-C" }),
        i("bora", "USB-C - USB-A Adaptör (2'li)", 120, { interface: "USB-C / USB-A" }),
      ]),
    ],
  },
  {
    slug: "guc-sarj",
    name: "Güç ve Şarj",
    sortOrder: 135,
    image: "power",
    attrs: ["capacity_va", "outlet_count", "power_watt", "battery_capacity", "port_count", "color"],
    tree: [
      leaf("ups", "UPS (Kesintisiz Güç Kaynağı)", [
        i("ekin", "Line-Interactive 1000 VA UPS", 3900, {
          capacity_va: 1000,
          power_watt: 600,
          outlet_count: 4,
        }),
        i("ekin", "Online 3000 VA UPS", 21900, { capacity_va: 3000, power_watt: 2700, outlet_count: 8 }),
      ]),
      leaf("akim-korumali-priz", "Akım Korumalı Priz", [
        i("ekin", "6'lı Akım Korumalı Priz", 590, { outlet_count: 6 }),
        i("ekin", "8'li USB'li Akım Korumalı Priz", 990, { outlet_count: 8, port_count: 3 }),
      ]),
      leaf("coklu-priz", "Çoklu Priz", [
        i("bora", "4'lü Çoklu Priz 3 m", 290, { outlet_count: 4 }),
        i("bora", "Masaüstü Priz Kulesi", 790, { outlet_count: 6, port_count: 4 }),
      ]),
      leaf("voltaj-regulatoru", "Voltaj Regülatörü", [
        i("ekin", "1000 VA Voltaj Regülatörü", 2900, { capacity_va: 1000 }),
        i("ekin", "3000 VA Servo Regülatör", 7900, { capacity_va: 3000 }),
      ]),
      leaf("usb-sarj-cihazi", "USB Şarj Cihazı", [
        i("bora", "20 W USB-C Şarj Adaptörü", 250, { power_watt: 20, port_count: 1 }),
        i("bora", "4 Portlu Masaüstü Şarj İstasyonu", 890, { power_watt: 65, port_count: 4 }),
      ]),
      leaf("gan-sarj-cihazi", "GaN Şarj Cihazı", [
        i("ekin", "GaN 65 W Şarj Cihazı", 890, { power_watt: 65, port_count: 3 }, colors("Siyah", "Beyaz")),
        i("ekin", "GaN 140 W Şarj Cihazı", 1900, { power_watt: 140, port_count: 4, color: "Siyah" }),
      ]),
      leaf("powerbank", "Powerbank", [
        i(
          "ekin",
          "10000 mAh İnce Powerbank",
          590,
          { battery_capacity: 10000, power_watt: 22.5, port_count: 2 },
          colors("Siyah", "Beyaz", "Mavi"),
        ),
        i("ekin", "25000 mAh Laptop Powerbank", 2400, {
          battery_capacity: 25000,
          power_watt: 100,
          port_count: 3,
          color: "Gri",
        }),
      ]),
      leaf("laptop-adaptoru", "Laptop Adaptörü", [
        i("ekin", "65 W Evrensel Laptop Adaptörü", 690, { power_watt: 65 }),
        i("ekin", "100 W USB-C Laptop Adaptörü", 1100, { power_watt: 100 }),
      ]),
      leaf("pil-batarya", "Pil ve Batarya", [
        i("ekin", "Şarjlı AA Pil (4'lü)", 290, { battery_capacity: 2500, pack_count: 4 }),
        i("ekin", "Alkalin AAA Pil (8'li)", 150, { pack_count: 8 }),
        i("ekin", "UPS Yedek Aküsü 12 V 9 Ah", 690, { compatibility: "Ekin UPS serisi" }),
      ]),
      leaf("guc-yonetimi", "Güç Yönetimi Aksesuarları", [
        i("ekin", "Enerji Ölçümlü Akıllı Priz", 490, { outlet_count: 1 }),
        i("ekin", "USB Güç Ölçer", 290, {}),
        i("bora", "Dijital Priz Zamanlayıcı", 190, { outlet_count: 1 }),
      ]),
    ],
  },
  {
    slug: "laptop-aksesuar",
    name: "Laptop Aksesuarları ve Yedek Parça",
    sortOrder: 140,
    image: "laptop-bag",
    attrs: ["compatibility", "screen_size", "interface", "power_watt", "battery_capacity", "color"],
    tree: [
      leaf("laptop-cantasi", "Laptop Çantası ve Kılıfı", [
        i(
          "bora",
          "Su Geçirmez Laptop Sırt Çantası",
          1300,
          { screen_size: 15.6 },
          colors("Siyah", "Gri", "Lacivert"),
        ),
        i("bora", "Keçe Laptop Kılıfı", 450, { color: "Gri" }, [
          ["13-3", "13,3 inç", 0, { screen_size: 13.3 }],
          ["14", "14 inç", 0, { screen_size: 14 }],
          ["15-6", "15,6 inç", 50, { screen_size: 15.6 }],
        ]),
      ]),
      leaf("laptop-standi", "Laptop Standı", [
        i("bora", "Alüminyum Katlanır Laptop Standı", 590, {}, colors("Gümüş", "Gri")),
        i("mavi-ofis", "Ayarlanabilir Laptop Standı", 890, { color: "Siyah" }),
      ]),
      leaf("sogutucu-stand", "Soğutucu Stand", [
        i("kartal", "6 Fanlı Laptop Soğutucu", 990, { screen_size: 17.3, rgb: true }),
        i("bora", "İnce Laptop Soğutucu", 490, { screen_size: 15.6 }),
      ]),
      leaf("docking-station", "Docking Station", [
        i("bora", "USB4 Docking Station", 6900, { interface: "USB4", power_watt: 96 }),
        i("novabyte", "Pro Dock 12", 7400, { interface: "USB-C", power_watt: 100 }),
      ]),
      leaf("laptop-yukseltme", "Laptop RAM ve SSD Yükseltme", [
        i("toros", "Laptop Yükseltme Kiti 16 GB + 1 TB", 3600, {
          interface: "SO-DIMM DDR5 + M.2 NVMe",
          ram: 16,
          storage_capacity: gb(1000),
        }),
        i("toros", "2,5 inç Laptop SSD Kiti", 1500, { interface: "SATA III", storage_capacity: gb(1000) }),
      ]),
      leaf("yedek-batarya", "Uyumlu Yedek Batarya", [
        i("ekin", "Novabyte Aero Uyumlu Batarya", 1900, {
          compatibility: "Novabyte Aero 14/15",
          battery_capacity: 5000,
        }),
        i("ekin", "Lumio Book Uyumlu Batarya", 1700, {
          compatibility: "Lumio Book 13/14",
          battery_capacity: 4500,
        }),
      ]),
      leaf("ekran-paneli", "Ekran Paneli", [
        i("pera-elektronik", "15,6 inç FHD IPS Yedek Panel", 2900, {
          screen_size: 15.6,
          compatibility: "30 pin eDP",
        }),
        i("pera-elektronik", "14 inç FHD IPS Yedek Panel", 2700, {
          screen_size: 14,
          compatibility: "30 pin eDP",
        }),
      ]),
      leaf("laptop-fani", "Laptop Fanı", [
        i("toros", "Novabyte Forge Uyumlu Fan", 690, { compatibility: "Novabyte Forge 15/16" }),
        i("toros", "Vira Gamer Uyumlu Fan Çifti", 990, { compatibility: "Vira Gamer 15/16" }),
      ]),
      leaf("klavye-touchpad-yedek", "Klavye ve Touchpad Yedeği", [
        i("bora", "Lumio Book Uyumlu Türkçe Q Klavye", 1100, { compatibility: "Lumio Book 14" }),
        i("bora", "Kutup 15 Uyumlu Touchpad", 900, { compatibility: "Kuzey Teknoloji Kutup 15" }),
      ]),
      leaf("laptop-sarj", "Adaptör ve Şarj Cihazı", [
        i("ekin", "Novabyte Uyumlu 180 W Adaptör", 1300, {
          power_watt: 180,
          compatibility: "Novabyte Forge serisi",
        }),
        i("ekin", "Araç İçi USB-C Laptop Şarjı", 690, {
          power_watt: 100,
          compatibility: "USB-C ile şarj olan laptoplar",
        }),
      ]),
    ],
  },
  {
    slug: "yazici-ofis",
    name: "Yazıcı ve Ofis Teknolojileri",
    sortOrder: 145,
    image: "printer",
    attrs: ["print_technology", "color_print", "connection_type", "compatibility"],
    tree: [
      leaf("lazer-yazici", "Lazer Yazıcı", [
        i("mavi-ofis", "Mono Lazer Yazıcı", 4900, {
          print_technology: "Lazer",
          color_print: false,
          connection_type: "Kablosuz",
        }),
        i("mavi-ofis", "Renkli Lazer Yazıcı", 11900, {
          print_technology: "Lazer",
          color_print: true,
          connection_type: "Kablosuz",
        }),
      ]),
      leaf("murekkep-yazici", "Mürekkep Püskürtmeli Yazıcı", [
        i("pera-elektronik", "Tanklı Mürekkep Yazıcı", 6900, {
          print_technology: "Mürekkep püskürtmeli",
          color_print: true,
          connection_type: "Kablosuz",
        }),
        i("pera-elektronik", "Ev Tipi Mürekkep Yazıcı", 2900, {
          print_technology: "Mürekkep püskürtmeli",
          color_print: true,
          connection_type: "Kablosuz",
        }),
      ]),
      leaf("cok-fonksiyonlu-yazici", "Çok Fonksiyonlu Yazıcı", [
        i("mavi-ofis", "4'ü 1 Arada Lazer Yazıcı", 9900, {
          print_technology: "Lazer",
          color_print: false,
          connection_type: "Kablosuz",
        }),
        i("pera-elektronik", "Tanklı Çok Fonksiyonlu Yazıcı", 8900, {
          print_technology: "Mürekkep püskürtmeli",
          color_print: true,
          connection_type: "Kablosuz",
        }),
      ]),
      leaf("fotograf-yazicisi", "Fotoğraf Yazıcısı", [
        i("pera-elektronik", "Cep Fotoğraf Yazıcısı", 3400, {
          print_technology: "Termal",
          color_print: true,
          connection_type: "Bluetooth",
        }),
        i("pera-elektronik", "A3 Fotoğraf Yazıcısı", 16900, {
          print_technology: "Mürekkep püskürtmeli",
          color_print: true,
          connection_type: "Kablosuz",
        }),
      ]),
      leaf("3d-yazici", "3D Yazıcı", [
        i("cinar", "FDM 3D Yazıcı 25 cm", 14900, { print_technology: "FDM", connection_type: "Kablosuz" }),
        i("cinar", "Reçine 3D Yazıcı", 12900, {
          print_technology: "Reçine (SLA)",
          connection_type: "Kablolu",
        }),
      ]),
      leaf("tarayici", "Tarayıcı", [
        i("mavi-ofis", "Doküman Tarayıcı", 7900, { connection_type: "Kablolu" }),
        i("mavi-ofis", "Taşınabilir Tarayıcı", 2900, { connection_type: "Kablosuz" }),
      ]),
      leaf("barkod-okuyucu", "Barkod Okuyucu", [
        i("mavi-ofis", "Kablosuz Barkod Okuyucu", 1300, { connection_type: "Kablosuz" }),
        i("mavi-ofis", "Masaüstü 2D Barkod Okuyucu", 1900, { connection_type: "Kablolu" }),
      ]),
      leaf("toner-kartus", "Toner ve Kartuş", [
        i("mavi-ofis", "Mono Lazer Uyumlu Toner", 890, { compatibility: "Mavi Ofis Mono Lazer Yazıcı" }),
        i("pera-elektronik", "Ev Tipi Yazıcı Kartuş Seti", 690, {
          compatibility: "Pera Elektronik Ev Tipi Mürekkep Yazıcı",
        }),
      ]),
      leaf("baski-sarf", "Mürekkep ve Baskı Sarf Malzemeleri", [
        i("pera-elektronik", "Tank Mürekkep Seti (4 Renk)", 590, {
          compatibility: "Pera Elektronik tanklı yazıcılar",
        }),
        i("mavi-ofis", "A4 Fotokopi Kâğıdı (5 Paket)", 790, { pack_count: 5 }),
        i("pera-elektronik", "Parlak Fotoğraf Kâğıdı 10x15 (100 Yaprak)", 290, { pack_count: 100 }),
      ]),
    ],
  },
  {
    slug: "tablet-mobil-aksesuar",
    name: "Tablet, Mobil Cihaz ve Aksesuar",
    sortOrder: 30,
    image: "tablet",
    attrs: ["compatibility", "connection_type", "interface", "storage_capacity", "color"],
    tree: [
      leaf("grafik-tablet", "Grafik Tablet", [
        i("lumio", "Çizim Tableti Orta Boy", 2900, {
          connection_type: "Kablolu",
          compatibility: "Windows / macOS / Linux",
        }),
        i("lumio", "Ekranlı Çizim Tableti 16", 14900, {
          connection_type: "Kablolu",
          compatibility: "Windows / macOS",
          screen_size: 15.6,
        }),
      ]),
      leaf("dijital-kalem", "Dijital Kalem", [
        i("lumio", "Aktif Dijital Kalem", 1400, {
          compatibility: "Lumio Tab serisi",
          connection_type: "Bluetooth",
        }),
        i("ada-mobil", "Evrensel Stylus Kalem", 490, { compatibility: "Dokunmatik ekranlar" }),
      ]),
      leaf("telefon-tablet-standi", "Telefon ve Tablet Standı", [
        i(
          "bora",
          "Alüminyum Tablet Standı",
          450,
          { compatibility: "4–13 inç cihazlar" },
          colors("Gümüş", "Gri"),
        ),
        i("bora", "Esnek Kollu Telefon Tutucu", 390, { compatibility: "4–7 inç telefonlar" }),
      ]),
      leaf("tablet-klavyesi", "Tablet Klavyesi", [
        i("ada-mobil", "Bluetooth Tablet Klavyesi Türkçe Q", 1300, {
          connection_type: "Bluetooth",
          compatibility: "Tablet ve telefonlar",
        }),
        i("lumio", "Tab 12 Pro Kılıflı Klavye", 3900, {
          connection_type: "Bluetooth",
          compatibility: "Lumio Tab 12 Pro",
        }),
      ]),
      leaf("tablet-kilifi", "Tablet Kılıfı", [
        i(
          "bora",
          "Kuzey Tab 10 Uyumlu Akıllı Kılıf",
          390,
          { compatibility: "Kuzey Teknoloji Kuzey Tab 10" },
          colors("Siyah", "Mavi", "Gri"),
        ),
        i("bora", "Darbe Emici 11 inç Tablet Kılıfı", 490, {
          compatibility: "11 inç tabletler",
          color: "Siyah",
        }),
      ]),
      leaf("ekran-koruyucu", "Ekran Koruyucu", [
        i("bora", "Temperli Cam Tablet Ekran Koruyucu 11 inç", 250, { compatibility: "11 inç tabletler" }),
        i("bora", "Kâğıt Hissi Ekran Koruyucu 12,4 inç", 390, { compatibility: "12,4 inç tabletler" }),
      ]),
      leaf("mobil-hub-adaptor", "Mobil Hub ve Adaptör", [
        i("bora", "USB-C Mobil Hub 5'i 1 Arada", 690, { interface: "USB-C" }),
        i("bora", "USB-C - 3,5 mm Kulaklık Adaptörü", 120, { interface: "USB-C / 3,5 mm" }),
      ]),
      leaf("tasinabilir-depolama", "Taşınabilir Depolama Cihazı", [
        i("toros", "Telefon İçin USB-C Bellek", 450, { interface: "USB-C" }, storage([128, 0], [256, 240])),
        i(
          "toros",
          "Kablosuz Taşınabilir SSD",
          3900,
          { interface: "Wi-Fi + USB-C" },
          storage([1000, 0], [2000, 1900]),
        ),
      ]),
    ],
  },
  {
    slug: "yazilim-dijital",
    name: "Yazılım ve Dijital Ürünler",
    sortOrder: 150,
    image: "software",
    attrs: ["license_type", "device_count", "os_platform"],
    tree: [
      leaf("isletim-sistemi", "İşletim Sistemi Lisansı", [
        i(
          "defne",
          "OS Ev Sürümü Lisansı",
          2900,
          { license_type: "Süresiz", device_count: 1, os_platform: "PC (x86-64)" },
          undefined,
          null,
        ),
        i(
          "defne",
          "OS Pro Sürümü Lisansı",
          4900,
          { license_type: "Süresiz", device_count: 1, os_platform: "PC (x86-64)" },
          undefined,
          null,
        ),
      ]),
      leaf("ofis-yazilimi", "Ofis Yazılımı", [
        i(
          "defne",
          "Ofis Ev ve Öğrenci",
          1900,
          { license_type: "Süresiz", device_count: 1, os_platform: "Windows / macOS" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Ofis Kurumsal (1 Yıl)",
          1400,
          { license_type: "1 yıllık abonelik", device_count: 5, os_platform: "Çoklu platform" },
          undefined,
          null,
        ),
      ]),
      leaf("antivirus", "Antivirüs", [
        i(
          "defne",
          "Kalkan Antivirüs",
          490,
          { license_type: "1 yıllık abonelik", os_platform: "Çoklu platform" },
          [
            ["1-cihaz", "1 cihaz", 0, { device_count: 1 }],
            ["3-cihaz", "3 cihaz", 300, { device_count: 3 }],
            ["10-cihaz", "10 cihaz", 900, { device_count: 10 }],
          ],
          null,
        ),
      ]),
      leaf("vpn-yazilimi", "VPN Yazılımı", [
        i(
          "defne",
          "Tünel VPN",
          890,
          { license_type: "1 yıllık abonelik", device_count: 5, os_platform: "Çoklu platform" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Tünel VPN Aile",
          1490,
          { license_type: "1 yıllık abonelik", device_count: 10, os_platform: "Çoklu platform" },
          undefined,
          null,
        ),
      ]),
      leaf("grafik-tasarim-yazilimi", "Grafik Tasarım Yazılımı", [
        i(
          "defne",
          "Piksel Grafik Tasarım",
          3900,
          { license_type: "Süresiz", device_count: 2, os_platform: "Windows / macOS" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Vektör Çizim",
          2900,
          { license_type: "Süresiz", device_count: 2, os_platform: "Windows / macOS" },
          undefined,
          null,
        ),
      ]),
      leaf("video-duzenleme", "Video Düzenleme Yazılımı", [
        i(
          "defne",
          "Kurgu Video Düzenleme",
          4900,
          { license_type: "Süresiz", device_count: 2, os_platform: "Windows / macOS" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Kurgu Pro (1 Yıl)",
          2400,
          { license_type: "1 yıllık abonelik", device_count: 2, os_platform: "Windows / macOS" },
          undefined,
          null,
        ),
      ]),
      leaf("cad-3d-yazilimi", "3D Modelleme ve CAD Yazılımı", [
        i(
          "defne",
          "Model 3D Modelleme (1 Yıl)",
          7900,
          { license_type: "1 yıllık abonelik", device_count: 1, os_platform: "Windows / macOS / Linux" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Çizim CAD",
          12900,
          { license_type: "Süresiz", device_count: 1, os_platform: "Windows" },
          undefined,
          null,
        ),
      ]),
      leaf("gelistirici-araclari", "Geliştirici Araçları", [
        i(
          "defne",
          "Kod IDE Pro (1 Yıl)",
          2900,
          { license_type: "1 yıllık abonelik", device_count: 1, os_platform: "Çoklu platform" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Veritabanı Yönetim Aracı",
          1900,
          { license_type: "Süresiz", device_count: 1, os_platform: "Çoklu platform" },
          undefined,
          null,
        ),
      ]),
      leaf("yedekleme-yazilimi", "Yedekleme Yazılımı", [
        i(
          "defne",
          "Yedek Kişisel (1 Yıl)",
          790,
          { license_type: "1 yıllık abonelik", device_count: 3, os_platform: "Windows / macOS" },
          undefined,
          null,
        ),
        i(
          "defne",
          "Yedek Sunucu (1 Yıl)",
          4900,
          { license_type: "1 yıllık abonelik", device_count: 1, os_platform: "Windows / Linux" },
          undefined,
          null,
        ),
      ]),
      leaf("oyun-dijital-lisans", "Oyunlar ve Dijital Lisanslar", [
        i(
          "kartal",
          "Galata Kuşatması Dijital Oyun",
          690,
          { license_type: "Süresiz", device_count: 1, os_platform: "PC" },
          undefined,
          null,
        ),
        i(
          "kartal",
          "Yarış Ligi Dijital Oyun",
          890,
          { license_type: "Süresiz", device_count: 1, os_platform: "PC" },
          undefined,
          null,
        ),
        i(
          "novabyte",
          "Oyun Mağazası 500 TL Bakiye Kodu",
          500,
          { license_type: "Süresiz", os_platform: "Novabyte oyun mağazası" },
          undefined,
          null,
        ),
      ]),
    ],
  },
  {
    slug: "elektronik-gelistirme",
    name: "Elektronik ve Geliştirme",
    sortOrder: 155,
    image: "devboard",
    attrs: ["interface", "compatibility", "pack_count", "power_watt", "color"],
    tree: [
      leaf("tek-kartli-bilgisayar", "Tek Kartlı Bilgisayar", [
        i(
          "cinar",
          "Kart 5 Tek Kartlı Bilgisayar",
          3400,
          { interface: "USB 3.0, micro HDMI, 40 pin GPIO" },
          ramKits([4, "4 GB RAM", 0], [8, "8 GB RAM", 900]),
        ),
        i("cinar", "Kart Zero Tek Kartlı Bilgisayar", 990, {
          interface: "micro USB, mini HDMI, 40 pin GPIO",
          ram: 0.5,
        }),
      ]),
      leaf("arduino-uyumlu-kart", "Arduino Uyumlu Kart", [
        i("cinar", "Temel 328 Geliştirme Kartı", 390, { interface: "USB-B", compatibility: "Arduino IDE" }),
        i("cinar", "Geniş 2560 Geliştirme Kartı", 690, { interface: "USB-B", compatibility: "Arduino IDE" }),
      ]),
      leaf("gelistirme-karti", "Geliştirme Kartı", [
        i("cinar", "Wi-Fi + Bluetooth Geliştirme Kartı", 290, {
          interface: "USB-C",
          compatibility: "Arduino IDE / MicroPython",
        }),
        i("cinar", "FPGA Başlangıç Kartı", 4900, {
          interface: "USB-C",
          compatibility: "Açık kaynak FPGA araçları",
        }),
      ]),
      leaf("mikrodenetleyici", "Mikrodenetleyici", [
        i("cinar", "32 Bit Mikrodenetleyici (10'lu)", 450, { pack_count: 10 }),
        i("cinar", "8 Bit DIP Mikrodenetleyici (5'li)", 190, { pack_count: 5 }),
      ]),
      leaf("sensor", "Sensör", [
        i("cinar", "37'li Sensör Seti", 690, { pack_count: 37 }),
        i("cinar", "Sıcaklık ve Nem Sensörü Modülü", 70, { pack_count: 1 }),
        i("cinar", "Ultrasonik Mesafe Sensörü (3'lü)", 110, { pack_count: 3 }),
      ]),
      leaf("breadboard-jumper", "Breadboard ve Jumper Kablo", [
        i("cinar", "830 Delikli Breadboard", 75, { pack_count: 1 }),
        i("cinar", "120'li Jumper Kablo Seti", 95, { pack_count: 120 }),
      ]),
      leaf("elektronik-komponent", "Elektronik Komponent", [
        i("cinar", "600'lü Direnç Seti", 120, { pack_count: 600 }),
        i("cinar", "300'lü LED Seti", 110, { pack_count: 300 }),
        i("cinar", "500'lü Kondansatör Seti", 160, { pack_count: 500 }),
      ]),
      leaf("multimetre-osiloskop", "Multimetre ve Osiloskop", [
        i("cinar", "Dijital Multimetre", 590, {}),
        i("cinar", "2 Kanallı Dijital Osiloskop 100 MHz", 12900, {}),
      ]),
      leaf("lehimleme", "Lehimleme Ekipmanı", [
        i("cinar", "60 W Isı Ayarlı Havya", 690, { power_watt: 60 }),
        i("cinar", "2'si 1 Arada Lehim İstasyonu", 2900, { power_watt: 750 }),
        i("cinar", "Lehim Teli 100 g", 190, {}),
      ]),
      leaf("robotik", "Robotik Parçalar", [
        i("cinar", "4WD Robot Araba Kiti", 1400, {}),
        i("cinar", "Servo Motor (4'lü)", 290, { pack_count: 4 }),
        i("cinar", "Step Motor ve Sürücü Seti", 390, {}),
      ]),
      leaf("filament-yedek-parca", "3D Yazıcı Filamenti ve Yedek Parçası", [
        i("cinar", "PLA Filament 1,75 mm 1 kg", 590, {}, colors("Siyah", "Beyaz", "Gri", "Mavi")),
        i("cinar", "PETG Filament 1,75 mm 1 kg", 690, {}, colors("Siyah", "Beyaz")),
        i("cinar", "3D Yazıcı Nozul Seti (10'lu)", 190, { pack_count: 10 }),
      ]),
    ],
  },
  {
    slug: "tamir-bakim",
    name: "Temizlik, Montaj ve Tamir",
    sortOrder: 160,
    image: "tools",
    attrs: ["pack_count", "material", "volume_ml", "compatibility"],
    tree: [
      leaf("termal-macun-servis", "Termal Macun (Servis)", [
        i("toros", "Sıvı Metal Termal Bileşik", 590, { compatibility: "Bakır / nikel kaplı yüzeyler" }),
        i("cinar", "Termal Macun Şırınga 30 g", 390, { pack_count: 1 }),
      ]),
      leaf("termal-ped", "Termal Ped", [
        i("toros", "Termal Ped", 290, {}, [
          ["0-5mm", "0,5 mm", 0],
          ["1mm", "1 mm", 20],
          ["1-5mm", "1,5 mm", 40],
        ]),
        i("toros", "Ekran Kartı Termal Ped Seti", 490, { pack_count: 6 }),
      ]),
      leaf("antistatik", "Antistatik Bileklik ve Mat", [
        i("bora", "Antistatik Bileklik", 120, {}),
        i("bora", "Antistatik Servis Matı", 690, { material: "Silikon" }),
      ]),
      leaf("elektronik-temizlik", "Elektronik Temizlik Kiti", [
        i("bora", "Ekran ve Klavye Temizlik Seti", 190, { volume_ml: 200 }),
        i("bora", "Kontak Temizleyici Sprey", 160, { volume_ml: 400 }),
      ]),
      leaf("basincli-hava", "Basınçlı Hava Ürünleri", [
        i("bora", "Basınçlı Hava Spreyi", 170, { volume_ml: 400 }, [
          ["tekli", "1 adet", 0, { pack_count: 1 }],
          ["3lu", "3'lü paket", 250, { pack_count: 3 }],
        ]),
        i("ekin", "Şarjlı Elektrikli Hava Üfleyici", 1900, { is_rechargeable: true }),
      ]),
      leaf("hassas-tornavida", "Hassas Tornavida Seti", [
        i("cinar", "64 Parça Hassas Tornavida Seti", 590, { pack_count: 64 }),
        i("cinar", "Elektrikli Hassas Tornavida", 1300, { is_rechargeable: true }),
      ]),
      leaf("montaj-vidasi", "Montaj Vidası ve Standoff Seti", [
        i("toros", "PC Montaj Vida Seti (300 Parça)", 190, { pack_count: 300 }),
        i("toros", "Pirinç Standoff Seti", 150, { pack_count: 120, material: "Pirinç" }),
        i("toros", "M.2 SSD Vida Seti", 90, { pack_count: 20 }),
      ]),
      leaf("kablo-bagi", "Kablo Bağı", [
        i("bora", "Cırtlı Kablo Bağı (50'li)", 120, { pack_count: 50, material: "Cırt bant" }),
        i("bora", "Plastik Kablo Bağı (200'lü)", 75, { pack_count: 200, material: "Naylon" }),
      ]),
      leaf("tamir-araclari", "Bilgisayar Tamir ve Bakım Araçları", [
        i("cinar", "Telefon ve Laptop Açma Seti", 290, { pack_count: 22 }),
        i("cinar", "Manyetik Vida Yerleştirme Matı", 240, { material: "Silikon" }),
        i("cinar", "USB Güç Test Cihazı", 290, {}),
      ]),
    ],
  },
];

const DISCLAIMER = "Temsilî ürün: marka, model, fiyat ve teknik bilgiler gerçek bir ürüne ait değildir.";

function brandName(slug: string): string {
  const name = BRAND_NAMES[slug];
  if (!name) throw new Error(`Bilinmeyen marka: ${slug}`);
  return name;
}

function toProductSeed(item: Item, leafSlug: string, leafName: string): ProductSeed {
  const brand = brandName(item.b);
  const name = item.m.startsWith(brand) ? item.m : `${brand} ${item.m}`;
  const slug = slugify(name);
  const variants: VariantSeed[] = (item.v ?? [["std", "Standart", 0]]).map(
    ([suffix, vname, delta, values]) => ({
      suffix,
      name: vname,
      basePrice: item.p + delta,
      values: { ...item.a, ...values },
    }),
  );
  return {
    slug,
    name,
    category: leafSlug,
    brand: item.b,
    warrantyMonths: item.w === undefined ? 24 : item.w,
    description: `${name}, ${leafName.toLocaleLowerCase("tr")} kategorisinde ${brand} ürünü. ${DISCLAIMER}`,
    variants,
  };
}

type FlatCategory = { slug: string; name: string; parent: string; sortOrder: number };

/** Categories (parent first) and products of the technology catalog. */
export function techCatalog(): {
  categories: FlatCategory[];
  products: ProductSeed[];
  imageFor: Map<string, string>;
} {
  const categories: FlatCategory[] = [];
  const products: ProductSeed[] = [];
  const imageFor = new Map<string, string>();
  for (const g of techGroups) {
    for (const [k, entry] of g.tree.entries()) {
      categories.push({ slug: entry.slug, name: entry.name, parent: g.slug, sortOrder: (k + 1) * 10 });
      imageFor.set(entry.slug, g.image);
      const leaves = "children" in entry ? entry.children : [entry];
      if ("children" in entry) {
        for (const [j, child] of entry.children.entries()) {
          categories.push({
            slug: child.slug,
            name: child.name,
            parent: entry.slug,
            sortOrder: (j + 1) * 10,
          });
          imageFor.set(child.slug, g.image);
        }
      }
      for (const l of leaves) for (const it of l.items) products.push(toProductSeed(it, l.slug, l.name));
    }
  }
  return { categories, products, imageFor };
}

/** Subcategory slugs below a group root (all levels). */
function descendantsOf(g: Group): string[] {
  return g.tree.flatMap((e) => ("children" in e ? [e.slug, ...e.children.map((c) => c.slug)] : [e.slug]));
}

// Technology sellers of the base catalog; offers for tech products are spread over these.
const TECH_SELLERS = [
  "anadolu-teknoloji",
  "bogazici-elektronik",
  "kapadokya-dijital",
  "ege-bilisim",
  "marmara-market",
];

/** Laptop subcategory from the product name (base catalog naming). */
export function laptopSubcategory(name: string): string {
  const n = name.toLocaleLowerCase("tr");
  if (/gamer|gaming|forge/.test(n)) return "gaming-laptop";
  if (/flex|2in1/.test(n)) return "2si-1-arada-laptop";
  if (/studio/.test(n)) return "is-istasyonu-laptop";
  if (/\bair\b|slim/.test(n)) return "ultrabook";
  if (/galata 13|neo 14|zirve 14|book 13/.test(n)) return "ogrenci-laptop";
  return "ofis-laptop";
}

/** Monitor subcategory from panel, size and refresh rate (name hints for 4K / ultrawide). */
export function monitorSubcategory(
  name: string,
  specs: { panel?: string; size?: number; hz?: number },
): string {
  const n = name.toLocaleLowerCase("tr");
  if (specs.panel === "OLED" || specs.panel === "QD-OLED") return "oled-monitor";
  if ((specs.size ?? 0) >= 34 || /ultrawide/.test(n)) return "ultrawide-monitor";
  if (/\b[48]k\b/.test(n)) return "4k-8k-monitor";
  if ((specs.hz ?? 0) >= 144) return "gaming-monitor";
  if ((specs.hz ?? 0) <= 75) return "ofis-monitoru";
  return "ips-va-monitor";
}

async function placeRootProducts(prisma: PrismaClient, categoryIds: Map<string, string>): Promise<number> {
  const roots = ["dizustu-bilgisayar", "monitor"];
  const products = await prisma.product.findMany({
    where: { categoryId: { in: roots.map((r) => categoryIds.get(r)!) } },
    select: {
      id: true,
      name: true,
      categoryId: true,
      variants: {
        where: { isDefault: true },
        select: {
          attributeValues: {
            where: { attribute: { key: { in: ["panel_type", "screen_size", "refresh_rate"] } } },
            select: { valueText: true, valueNumber: true, attribute: { select: { key: true } } },
          },
        },
      },
    },
  });
  let moved = 0;
  for (const p of products) {
    const values = p.variants[0]?.attributeValues ?? [];
    const get = (key: string) => values.find((v) => v.attribute.key === key);
    const target =
      p.categoryId === categoryIds.get("dizustu-bilgisayar")
        ? laptopSubcategory(p.name)
        : monitorSubcategory(p.name, {
            panel: get("panel_type")?.valueText ?? undefined,
            size: get("screen_size")?.valueNumber?.toNumber(),
            hz: get("refresh_rate")?.valueNumber?.toNumber(),
          });
    await prisma.product.update({ where: { id: p.id }, data: { categoryId: categoryIds.get(target)! } });
    moved++;
  }
  return moved;
}

export async function seedTechCatalog(prisma: PrismaClient, opts: { actorId: string | null }) {
  const { categories, products, imageFor } = techCatalog();

  // Duplicate guards: a slug or SKU collision would silently merge two products.
  const slugs = new Set<string>();
  for (const p of products) {
    if (slugs.has(p.slug)) throw new Error(`Yinelenen ürün slug'ı: ${p.slug}`);
    slugs.add(p.slug);
    for (const v of p.variants) {
      if (`SM-${p.slug}-${v.suffix}`.length > 64)
        throw new Error(`SKU 64 karakteri aşıyor: ${p.slug}-${v.suffix}`);
    }
  }
  const existingNames = await prisma.product.findMany({
    where: { name: { in: products.map((p) => p.name) }, slug: { notIn: [...slugs] } },
    select: { name: true },
  });
  if (existingNames.length) {
    throw new Error(`Bu adlarla başka ürünler zaten var: ${existingNames.map((p) => p.name).join(", ")}`);
  }

  // 1. Brands and attributes
  const brandIds = new Map<string, string>();
  for (const b of techBrands) {
    await prisma.brand.upsert({ where: { slug: b.slug }, update: { name: b.name }, create: b });
  }
  for (const b of await prisma.brand.findMany({ select: { id: true, slug: true } }))
    brandIds.set(b.slug, b.id);

  for (const a of techAttributes) {
    const data = {
      label: a.label,
      dataType: a.dataType,
      unitFamily: a.unitFamily ?? "NONE",
      canonicalUnit: a.canonicalUnit ?? null,
      allowedValues: a.allowedValues ?? undefined,
    };
    await prisma.attribute.upsert({ where: { key: a.key }, update: data, create: { key: a.key, ...data } });
  }
  const attributeIds = new Map<string, string>();
  const attributeDefs = new Map<string, AttrSeed>();
  for (const a of await prisma.attribute.findMany()) {
    attributeIds.set(a.key, a.id);
    attributeDefs.set(a.key, {
      key: a.key,
      label: a.label,
      dataType: a.dataType,
      unitFamily: a.unitFamily,
      canonicalUnit: a.canonicalUnit ?? undefined,
    });
  }

  // 2. Category tree. Existing roots keep their name/order (catalog.ts owns them).
  const categoryIds = new Map<string, string>();
  for (const g of techGroups) {
    const row = g.existing
      ? await prisma.category.findUniqueOrThrow({ where: { slug: g.slug }, select: { id: true } })
      : await prisma.category.upsert({
          where: { slug: g.slug },
          update: { name: g.name, sortOrder: g.sortOrder, parentId: null },
          create: { slug: g.slug, name: g.name, sortOrder: g.sortOrder },
          select: { id: true },
        });
    categoryIds.set(g.slug, row.id);
  }
  for (const c of categories) {
    const parentId = categoryIds.get(c.parent)!;
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, parentId, sortOrder: c.sortOrder },
      create: { slug: c.slug, name: c.name, parentId, sortOrder: c.sortOrder },
      select: { id: true },
    });
    categoryIds.set(c.slug, row.id);
  }
  // The existing tablet category moves under the new mobile group (its products stay as they are).
  const tablet = await prisma.category.update({
    where: { slug: "tablet" },
    data: { parentId: categoryIds.get("tablet-mobil-aksesuar")!, sortOrder: 0 },
    select: { id: true },
  });
  categoryIds.set("tablet", tablet.id);

  // 3. Filter definitions: subcategories inherit the root's bindings plus the group's attributes.
  // Existing bindings are never changed (update: {}), so admin edits survive a re-run.
  for (const g of techGroups) {
    const rootId = categoryIds.get(g.slug)!;
    const rootBindings = await prisma.categoryAttribute.findMany({
      where: { categoryId: rootId },
      orderBy: { sortOrder: "asc" },
      select: { attributeId: true, isFilterable: true },
    });
    const bindings = [
      ...rootBindings,
      ...g.attrs
        .map((key) => ({ attributeId: attributeIds.get(key)!, isFilterable: true }))
        .filter((b) => !rootBindings.some((r) => r.attributeId === b.attributeId)),
    ];
    for (const categoryId of [rootId, ...descendantsOf(g).map((s) => categoryIds.get(s)!)]) {
      for (const [index, b] of bindings.entries()) {
        await prisma.categoryAttribute.upsert({
          where: { categoryId_attributeId: { categoryId, attributeId: b.attributeId } },
          update: {},
          create: { categoryId, attributeId: b.attributeId, isFilterable: b.isFilterable, sortOrder: index },
        });
      }
    }
  }

  // 3b. Base-catalog laptops and monitors still sitting in the root move to a subcategory, so the
  // subcategory pages list them too. Products moved by an admin are no longer in the root: untouched.
  const moved = await placeRootProducts(prisma, categoryIds);

  // 4. Products, variants, listings
  const sellerRows = await prisma.seller.findMany({
    where: { slug: { in: TECH_SELLERS } },
    select: { id: true, slug: true },
  });
  const sellerIds = TECH_SELLERS.flatMap((s) => sellerRows.find((r) => r.slug === s)?.id ?? []);
  if (sellerIds.length === 0)
    throw new Error("Teknoloji satıcıları bulunamadı; önce temel katalog seed'i çalışmalı.");

  const { variantCount, listingsCreated } = await upsertProducts(prisma, products, {
    rnd: prng(20261027),
    categoryIds,
    brandIds,
    attributeIds,
    attributeDefs,
    sellerIds,
    actorId: opts.actorId,
    placeholderFor: (slug) => imageFor.get(slug) ?? "product",
  });

  return {
    groups: techGroups.length,
    categories: techGroups.filter((g) => !g.existing).length + categories.length,
    products: products.length,
    variants: variantCount,
    listingsCreated,
    moved,
  };
}
