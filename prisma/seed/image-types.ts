// Product type → stock photo search (ADR-033). Rules are tried in order on the lower-cased product
// name; the first match wins, otherwise the category default is used. `query` is the Openverse search; alternatives separated by "|" are tried in order.

export type ImageType = { type: string; query: string };
/** `category` is one category slug or several (technology subcategories, ADR-034). */
type Rule = ImageType & { match: RegExp; category?: string | readonly string[] };

const RULES: Rule[] = [
  // Electronics
  {
    type: "gaming-laptop",
    query: "gaming laptop|laptop keyboard",
    match: /gamer|oyuncu/,
    category: "dizustu-bilgisayar",
  },
  { type: "laptop", query: "laptop|notebook computer", match: /./, category: "dizustu-bilgisayar" },
  { type: "phone", query: "smartphone|mobile phone", match: /./, category: "akilli-telefon" },
  { type: "tablet", query: "tablet computer|tablet device", match: /./, category: "tablet" },
  { type: "monitor", query: "computer monitor|desktop computer", match: /./, category: "monitor" },

  // Technology catalog (ADR-034): rules match the leaf category.
  {
    type: "cpu",
    query: "computer processor chip|cpu processor",
    match: /./,
    category: ["masaustu-islemci", "is-istasyonu-islemci"],
  },
  {
    type: "gpu",
    query: "graphics card|video card computer",
    match: /./,
    category: ["oyun-ekran-karti", "giris-seviyesi-ekran-karti", "profesyonel-ekran-karti"],
  },
  {
    type: "motherboard",
    query: "motherboard",
    match: /./,
    category: ["atx-anakart", "micro-atx-anakart", "mini-itx-anakart", "is-istasyonu-anakart"],
  },
  {
    type: "ram",
    query: "ram memory module|computer memory stick",
    match: /./,
    category: ["ddr5-ram", "ddr4-ram", "rgb-ram", "so-dimm-ram", "ecc-ram", "laptop-yukseltme"],
  },
  {
    type: "hdd",
    query: "hard disk drive|hard drive",
    match: /hdd/,
    category: ["dahili-hdd", "nas-diski", "harici-depolama"],
  },
  {
    type: "usb-flash",
    query: "usb flash drive|usb stick",
    match: /bellek/,
    category: ["usb-bellek", "tasinabilir-depolama"],
  },
  {
    type: "ssd",
    query: "solid state drive|ssd drive|m.2 ssd|ssd|solid-state drive|nvme",
    match: /./,
    category: ["sata-ssd", "nvme-ssd", "harici-depolama", "tasinabilir-depolama"],
  },
  { type: "memory-card", query: "memory card sd card|microsd card", match: /./, category: ["hafiza-karti"] },
  {
    type: "psu",
    query: "computer power supply unit|atx power supply",
    match: /./,
    category: ["atx-guc-kaynagi", "sfx-guc-kaynagi", "moduler-guc-kaynagi"],
  },
  {
    type: "pc-case",
    query: "computer case|pc tower case",
    match: /./,
    category: ["mini-itx-kasa", "micro-atx-kasa", "atx-kasa", "e-atx-kasa"],
  },
  {
    type: "cpu-cooler",
    query: "cpu cooler heatsink|computer fan",
    match: /./,
    category: ["hava-sogutucu", "sivi-sogutma", "kasa-fani", "radyator"],
  },
  {
    type: "thermal-paste",
    query: "thermal paste|thermal compound cpu",
    match: /./,
    category: ["termal-macun", "termal-macun-servis", "termal-ped"],
  },
  {
    type: "expansion-card",
    query: "computer expansion card|pci card",
    match: /./,
    category: [
      "ses-karti",
      "ag-karti",
      "pcie-genisleme-karti",
      "raid-kontrolcu",
      "pcie-ethernet-karti",
      "wifi-adaptoru",
    ],
  },
  {
    type: "desktop-pc",
    query: "desktop computer tower|gaming pc",
    match: /./,
    category: [
      "gaming-pc",
      "ofis-bilgisayari",
      "is-istasyonu-pc",
      "toplama-bilgisayar",
      "barebone",
      "mini-pc",
    ],
  },
  { type: "server", query: "server rack|data center servers", match: /./, category: ["sunucu", "kvm-rack"] },
  { type: "monitor", query: "computer monitor|desktop computer", match: /./, category: ["all-in-one-pc"] },
  { type: "projector", query: "video projector|projector", match: /projekt/, category: ["projektor"] },
  {
    type: "projection-screen",
    query: "projection screen|projector screen",
    match: /perde/,
    category: ["projektor"],
  },
  { type: "monitor-arm", query: "monitor arm|monitor mount", match: /./, category: ["monitor-aksesuar"] },
  {
    type: "software",
    query: "computer screen code|laptop screen software",
    match: /./,
    category: [
      "isletim-sistemi",
      "ofis-yazilimi",
      "antivirus",
      "vpn-yazilimi",
      "grafik-tasarim-yazilimi",
      "video-duzenleme",
      "gelistirici-araclari",
      "cad-3d-yazilimi",
      "yedekleme-yazilimi",
      "oyun-dijital-lisans",
    ],
  },
  {
    type: "keyboard",
    query: "computer keyboard|mechanical keyboard",
    match: /./,
    category: [
      "mekanik-klavye",
      "membran-klavye",
      "optik-klavye",
      "hall-effect-klavye",
      "kablosuz-klavye",
      "gaming-klavye",
      "ergonomik-klavye",
      "kompakt-klavye",
      "turkce-qf-klavye",
      "klavye-aksesuar",
      "tablet-klavyesi",
    ],
  },
  { type: "mousepad", query: "mouse pad|desk mat", match: /./, category: ["mouse-pad"] },
  {
    type: "mouse",
    query: "computer mouse|wireless mouse",
    match: /./,
    category: [
      "gaming-mouse",
      "kablosuz-mouse",
      "ofis-mouse",
      "ergonomik-mouse",
      "trackball-mouse",
      "fps-mmo-mouse",
      "mouse-aksesuar-seti",
    ],
  },
  { type: "earbuds", query: "wireless earbuds|earphones", match: /./, category: ["kulak-ici-kulaklik"] },
  {
    type: "headphones",
    query: "headphones|headset",
    match: /./,
    category: ["gaming-kulaklik", "bluetooth-kulaklik", "studyo-kulakligi"],
  },
  {
    type: "microphone",
    query: "studio microphone|podcast microphone",
    match: /./,
    category: ["mikrofon", "podcast-mikrofonu", "mikrofon-aksesuar", "yayinci-mikrofon-seti"],
  },
  { type: "speaker", query: "computer speakers|loudspeaker", match: /./, category: ["hoparlor-soundbar"] },
  {
    type: "audio-mixer",
    query: "audio mixer|mixing console",
    match: /./,
    category: ["ses-mikseri", "dac-amfi"],
  },
  { type: "webcam", query: "webcam|web camera", match: /./, category: ["web-kamerasi"] },
  {
    type: "camera",
    query: "video camera|camera tripod",
    match: /./,
    category: ["icerik-kamerasi", "tripod-teleprompter", "capture-card"],
  },
  {
    type: "studio-light",
    query: "ring light|studio lighting softbox",
    match: /./,
    category: ["yayin-isigi", "green-screen", "makro-panel"],
  },
  {
    type: "gamepad",
    query: "game controller|gamepad",
    match: /./,
    category: ["gamepad", "joystick", "arcade-stick", "oyun-konsolu", "tasinabilir-oyun-pc"],
  },
  {
    type: "racing-wheel",
    query: "racing simulator wheel|sim racing",
    match: /./,
    category: ["yaris-direksiyonu", "sim-racing-kokpit"],
  },
  { type: "gaming-chair", query: "gaming chair|office chair", match: /./, category: ["oyuncu-koltugu"] },
  {
    type: "desk-setup",
    query: "computer desk setup|desk setup",
    match: /./,
    category: ["gaming-masasi", "masaustu-duzen"],
  },
  { type: "vr-headset", query: "virtual reality headset|vr headset", match: /./, category: ["vr-basligi"] },
  {
    type: "router",
    query: "wifi router|wireless router",
    match: /./,
    category: ["modem", "router", "mesh-wifi", "access-point"],
  },
  {
    type: "network-switch",
    query: "network switch|ethernet switch",
    match: /./,
    category: ["ag-switch", "sfp-modulu", "fiber-optik", "nas-cihazi"],
  },
  {
    type: "ethernet-cable",
    query: "ethernet cable|network cable",
    match: /./,
    category: ["ag-kablosu", "ethernet-kablosu"],
  },
  {
    type: "cable",
    query: "usb cable|computer cables",
    match: /./,
    category: [
      "hdmi-kablosu",
      "displayport-kablosu",
      "usb-kablosu",
      "usb4-kablosu",
      "sata-kablosu",
      "guc-kablosu",
      "ses-kablosu",
      "goruntu-donusturucu",
    ],
  },
  {
    type: "usb-hub",
    query: "usb hub|usb adapter",
    match: /./,
    category: [
      "usb-hub",
      "type-c-dock",
      "docking-station",
      "mobil-hub-adaptor",
      "kart-okuyucu",
      "hdmi-splitter-switch",
    ],
  },
  {
    type: "power-strip",
    query: "power strip|surge protector",
    match: /./,
    category: ["ups", "akim-korumali-priz", "coklu-priz", "voltaj-regulatoru", "guc-yonetimi"],
  },
  {
    type: "charger",
    query: "phone charger|power adapter charger",
    match: /./,
    category: ["usb-sarj-cihazi", "gan-sarj-cihazi", "laptop-adaptoru", "laptop-sarj"],
  },
  { type: "powerbank", query: "power bank|portable charger", match: /./, category: ["powerbank"] },
  {
    type: "battery",
    query: "batteries aa|rechargeable batteries",
    match: /./,
    category: ["pil-batarya", "yedek-batarya"],
  },
  { type: "laptop-bag", query: "laptop bag|laptop backpack", match: /./, category: ["laptop-cantasi"] },
  {
    type: "laptop-stand",
    query: "laptop stand|tablet stand",
    match: /./,
    category: ["laptop-standi", "sogutucu-stand", "telefon-tablet-standi"],
  },
  {
    type: "printer",
    query: "laser printer|inkjet printer|office printer|printer|multifunction printer|photocopier",
    match: /./,
    category: [
      "lazer-yazici",
      "murekkep-yazici",
      "cok-fonksiyonlu-yazici",
      "fotograf-yazicisi",
      "toner-kartus",
      "baski-sarf",
    ],
  },
  {
    type: "3d-printer",
    query: "3d printer|3d printing filament",
    match: /./,
    category: ["3d-yazici", "filament-yedek-parca"],
  },
  {
    type: "scanner",
    query: "document scanner|barcode scanner",
    match: /./,
    category: ["tarayici", "barkod-okuyucu"],
  },
  {
    type: "drawing-tablet",
    query: "drawing tablet stylus|digital pen tablet",
    match: /./,
    category: ["grafik-tablet", "dijital-kalem", "tablet-kilifi", "ekran-koruyucu"],
  },
  {
    type: "devboard",
    query: "circuit board electronics|microcontroller board",
    match: /./,
    category: [
      "tek-kartli-bilgisayar",
      "arduino-uyumlu-kart",
      "gelistirme-karti",
      "mikrodenetleyici",
      "sensor",
      "elektronik-komponent",
      "breadboard-jumper",
      "robotik",
    ],
  },
  { type: "multimeter", query: "multimeter|oscilloscope", match: /./, category: ["multimetre-osiloskop"] },
  { type: "soldering", query: "soldering iron|soldering electronics", match: /./, category: ["lehimleme"] },
  {
    type: "repair-tools",
    query: "precision screwdriver set|electronics repair tools",
    match: /./,
    category: [
      "hassas-tornavida",
      "tamir-araclari",
      "montaj-vidasi",
      "antistatik",
      "kablo-bagi",
      "elektronik-temizlik",
      "basincli-hava",
      "laptop-fani",
      "ekran-paneli",
      "klavye-touchpad-yedek",
    ],
  },

  // Fashion
  { type: "jeans", query: "jeans denim", match: /jean|kot pantolon|denim pantolon/, category: "giyim-moda" },
  { type: "denim-jacket", query: "denim jacket", match: /kot ceket|denim gömlek/, category: "giyim-moda" },
  { type: "shorts", query: "shorts clothing|denim shorts|shorts", match: /şort/, category: "giyim-moda" },
  { type: "skirt", query: "skirt fashion", match: /etek/, category: "giyim-moda" },
  { type: "dress", query: "dress fashion", match: /elbise/, category: "giyim-moda" },
  { type: "tshirt", query: "t-shirt", match: /tişört/, category: "giyim-moda" },
  { type: "hoodie", query: "hoodie sweatshirt", match: /hoodie|sweatshirt|eşofman/, category: "giyim-moda" },
  { type: "knitwear", query: "knit sweater", match: /triko|kazak|hırka|süveter/, category: "giyim-moda" },
  {
    type: "coat",
    query: "coat jacket fashion",
    match: /ceket|blazer|trençkot|rüzgarlık|yelek|mont/,
    category: "giyim-moda",
  },
  { type: "shirt", query: "shirt clothing", match: /gömlek|bluz/, category: "giyim-moda" },
  {
    type: "trousers",
    query: "trousers pants fashion",
    match: /pantolon|chino|jogger/,
    category: "giyim-moda",
  },
  { type: "scarf", query: "scarf beanie winter", match: /atkı|bere/, category: "giyim-moda" },

  // Personal care
  {
    type: "shaver",
    query: "electric shaver",
    match: /tıraş makinesi|tıraş aleti|sakal|saç kesme|düzeltme|kesme cihazı|kılı/,
    category: "kisisel-bakim",
  },
  { type: "hair-dryer", query: "hair dryer", match: /saç kurutma|şekillendirici/, category: "kisisel-bakim" },
  {
    type: "hair-straightener",
    query: "hair straightener",
    match: /düzleştirici|maşa/,
    category: "kisisel-bakim",
  },
  { type: "shampoo", query: "shampoo bottle", match: /şampuan|duş jeli/, category: "kisisel-bakim" },
  {
    type: "serum",
    query: "serum dropper bottle skincare",
    match: /serum|tonik|bakım yağı|masaj yağı|sakal bakım yağı/,
    category: "kisisel-bakim",
  },
  {
    type: "cream",
    query: "cream jar skincare|face cream|moisturizer cream|cosmetic cream",
    match: /krem|losyon|balsam|jel|maske|peeling|balm/,
    category: "kisisel-bakim",
  },
  { type: "deodorant", query: "deodorant|roll-on deodorant|antiperspirant", match: /deodorant/, category: "kisisel-bakim" },
  {
    type: "beauty-device",
    query: "beauty device skincare|epilator|facial cleansing brush",
    match: /cihaz|aleti|epilasyon/,
    category: "kisisel-bakim",
  },
  { type: "scale", query: "bathroom scale|body weight scale|weighing scale digital", match: /tartı/, category: "kisisel-bakim" },
  { type: "mirror", query: "makeup mirror", match: /ayna/, category: "kisisel-bakim" },
  { type: "grooming-kit", query: "grooming kit|manicure set|nail clippers", match: /kit|set|fırça/, category: "kisisel-bakim" },

  // Cosmetics
  {
    type: "perfume",
    query: "perfume bottle",
    match: /parfüm|body mist|vücut spreyi/,
    category: "kozmetik-makyaj",
  },
  { type: "lipstick", query: "lipstick", match: /ruj|dudak|lip|tint/, category: "kozmetik-makyaj" },
  {
    type: "mascara",
    query: "mascara eyeliner",
    match: /maskara|eyeliner|kaş|kirpik/,
    category: "kozmetik-makyaj",
  },
  { type: "eyeshadow", query: "eyeshadow palette", match: /far|palet/, category: "kozmetik-makyaj" },
  { type: "nail-polish", query: "nail polish", match: /oje|tırnak/, category: "kozmetik-makyaj" },
  { type: "makeup-brush", query: "makeup brushes", match: /fırça|sünger/, category: "kozmetik-makyaj" },
  {
    type: "powder",
    query: "makeup powder compact",
    match: /pudra|allık|bronzer|highlighter|aydınlatıcı/,
    category: "kozmetik-makyaj",
  },
  {
    type: "foundation",
    query: "foundation makeup bottle|liquid foundation|concealer makeup",
    match: /fondöten|kapatıcı|bb krem|cc krem|baz/,
    category: "kozmetik-makyaj",
  },
  { type: "cosmetic-bottle", query: "cosmetic bottle", match: /./, category: "kozmetik-makyaj" },

  // Home care
  { type: "robot-vacuum", query: "robot vacuum cleaner", match: /robot/, category: "ev-bakim-temizlik" },
  { type: "vacuum", query: "vacuum cleaner", match: /süpürge/, category: "ev-bakim-temizlik" },
  { type: "mop", query: "mop bucket cleaning", match: /mop|paspas/, category: "ev-bakim-temizlik" },
  {
    type: "air-purifier",
    query: "air purifier humidifier|air purifier|humidifier",
    match: /hava temizleyici|nemlendirici|filtre/,
    category: "ev-bakim-temizlik",
  },
  {
    type: "candle",
    query: "scented candle diffuser|candle|reed diffuser",
    match: /mum|oda kokusu|esansiyel/,
    category: "ev-bakim-temizlik",
  },
  {
    type: "detergent",
    query: "detergent bottle laundry|laundry detergent|washing powder|dish soap",
    match: /deterjan|yumuşatıcı|bulaşık|tablet/,
    category: "ev-bakim-temizlik",
  },
  {
    type: "cleaning-spray",
    query: "cleaning spray bottle",
    match: /sprey|temizleyici|sökücü|açıcı|parlatıcı|çözücü|leke/,
    category: "ev-bakim-temizlik",
  },
  { type: "cleaning-supplies", query: "cleaning supplies", match: /./, category: "ev-bakim-temizlik" },
];

/** Category fallback when no rule matches (categories without a catch-all rule). */
const CATEGORY_DEFAULT: Record<string, string> = {
  "giyim-moda": "tshirt",
  "kisisel-bakim": "cream",
};

export const IMAGE_TYPES: ImageType[] = [
  ...new Map(RULES.map((r) => [r.type, { type: r.type, query: r.query }])).values(),
];

export function imageTypeFor(productName: string, categorySlug: string): string | null {
  const name = productName.toLocaleLowerCase("tr");
  const rule = RULES.find(
    (r) =>
      (!r.category ||
        (typeof r.category === "string" ? r.category === categorySlug : r.category.includes(categorySlug))) &&
      r.match.test(name),
  );
  return rule?.type ?? CATEGORY_DEFAULT[categorySlug] ?? null;
}
