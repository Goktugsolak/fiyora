// Hand-reviewed photo pools per image type (ADR-033). Only photos that show the product type clearly,
// carry no visible brand logo and contain nothing suggestive or unrelated were kept; a file may serve
// more than one type. Types without an entry keep the SVG placeholder.

export const IMAGE_SELECTION: Record<string, string[]> = {
  // Electronics
  "gaming-laptop": ["gaming-laptop-8", "gaming-laptop-9"],
  laptop: ["laptop-1", "laptop-5", "laptop-7", "gaming-laptop-9"],
  phone: ["phone-2", "phone-4", "phone-6", "phone-7", "phone-9", "phone-10"],
  monitor: ["monitor-2", "monitor-6", "monitor-9"],

  // Fashion
  jeans: ["jeans-1", "jeans-2", "jeans-4", "jeans-6", "trousers-1"],
  "denim-jacket": ["denim-jacket-1", "denim-jacket-4", "denim-jacket-6", "denim-jacket-10"],
  dress: ["dress-8", "dress-9", "dress-10"],
  tshirt: ["tshirt-2"],
  hoodie: ["hoodie-1", "hoodie-2"],
  knitwear: ["knitwear-2", "knitwear-3", "knitwear-4", "knitwear-5", "knitwear-7"],
  coat: ["coat-4", "coat-8"],
  shirt: ["shirt-4", "shirt-6", "shirt-8", "shirt-9"],
  trousers: ["trousers-2", "trousers-3"],
  scarf: ["knitwear-8"],

  // Personal care
  shaver: ["shaver-1"],
  "hair-dryer": ["hair-dryer-2", "hair-dryer-3"],
  serum: ["serum-1", "cosmetic-bottle-9"],
  mirror: ["mirror-8"],

  // Cosmetics
  perfume: ["perfume-1", "perfume-7", "perfume-8"],
  lipstick: ["lipstick-1", "lipstick-8", "lipstick-10"],
  mascara: ["mascara-1"],
  eyeshadow: ["eyeshadow-1", "eyeshadow-2", "eyeshadow-3", "eyeshadow-4", "eyeshadow-5", "mirror-6"],
  "nail-polish": ["nail-polish-7", "nail-polish-9"],
  "makeup-brush": ["makeup-brush-1", "makeup-brush-3", "makeup-brush-4", "makeup-brush-5", "makeup-brush-10"],
  powder: ["powder-1", "makeup-brush-6"],
  "cosmetic-bottle": ["cosmetic-bottle-2", "cosmetic-bottle-5", "cosmetic-bottle-6", "cosmetic-bottle-9"],

  // Home care
  vacuum: ["vacuum-2", "vacuum-3"],
  "cleaning-spray": ["cleaning-spray-1", "cleaning-spray-2"],
};

/** Every file kept by the review (the rest is deleted from public/products and the manifest). */
export const SELECTED_FILES = new Set(Object.values(IMAGE_SELECTION).flat());
