// Product type → stock photo search (ADR-033). Rules are tried in order on the lower-cased product
// name; the first match wins, otherwise the category default is used. `query` is the Openverse search; alternatives separated by "|" are tried in order.

export type ImageType = { type: string; query: string };
type Rule = ImageType & { match: RegExp; category?: string };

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

  // Fashion
  { type: "jeans", query: "jeans denim", match: /jean|kot pantolon|denim pantolon/, category: "giyim-moda" },
  { type: "denim-jacket", query: "denim jacket", match: /kot ceket|denim gömlek/, category: "giyim-moda" },
  { type: "shorts", query: "shorts clothing", match: /şort/, category: "giyim-moda" },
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
    query: "cream jar skincare",
    match: /krem|losyon|balsam|jel|maske|peeling|balm/,
    category: "kisisel-bakim",
  },
  { type: "deodorant", query: "deodorant", match: /deodorant/, category: "kisisel-bakim" },
  {
    type: "beauty-device",
    query: "beauty device skincare",
    match: /cihaz|aleti|epilasyon/,
    category: "kisisel-bakim",
  },
  { type: "scale", query: "bathroom scale", match: /tartı/, category: "kisisel-bakim" },
  { type: "mirror", query: "makeup mirror", match: /ayna/, category: "kisisel-bakim" },
  { type: "grooming-kit", query: "grooming kit", match: /kit|set|fırça/, category: "kisisel-bakim" },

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
    query: "foundation makeup bottle",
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
    query: "air purifier humidifier",
    match: /hava temizleyici|nemlendirici|filtre/,
    category: "ev-bakim-temizlik",
  },
  {
    type: "candle",
    query: "scented candle diffuser",
    match: /mum|oda kokusu|esansiyel/,
    category: "ev-bakim-temizlik",
  },
  {
    type: "detergent",
    query: "detergent bottle laundry",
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
  const rule = RULES.find((r) => (!r.category || r.category === categorySlug) && r.match.test(name));
  return rule?.type ?? CATEGORY_DEFAULT[categorySlug] ?? null;
}
