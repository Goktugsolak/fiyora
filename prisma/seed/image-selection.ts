// Hand-reviewed photo pools per image type (ADR-033, ADR-034). Only photos that show the product type clearly,
// carry no visible brand logo and contain nothing suggestive or unrelated were kept; a file may serve
// more than one type. Types without an entry keep the SVG placeholder.

export const IMAGE_SELECTION: Record<string, string[]> = {
  // Electronics
  "gaming-laptop": ["gaming-laptop-8", "gaming-laptop-9"],
  laptop: ["laptop-1", "laptop-5", "laptop-7", "gaming-laptop-9"],
  phone: ["phone-2", "phone-4", "phone-6", "phone-7", "phone-9", "phone-10"],
  monitor: ["monitor-2", "monitor-6", "monitor-9"],

  // Technology catalog (ADR-034); Wikimedia Commons photos, CC0 / public domain / CC BY.
  tablet: ["drawing-tablet-4"],
  keyboard: [
    "keyboard-2",
    "keyboard-3",
    "keyboard-4",
    "keyboard-5",
    "keyboard-6",
    "keyboard-9",
    "keyboard-10",
  ],
  cpu: ["cpu-1", "cpu-2", "cpu-8"],
  gpu: ["gpu-1", "gpu-6"],
  motherboard: ["motherboard-2", "motherboard-4", "motherboard-7"],
  ram: ["cpu-9"],
  hdd: ["hdd-1"],
  "usb-flash": ["usb-flash-1", "usb-flash-2", "usb-flash-4", "usb-flash-5"],
  "memory-card": ["memory-card-2", "memory-card-3"],
  psu: ["psu-1", "psu-3"],
  "pc-case": ["pc-case-2", "desktop-pc-3", "desktop-pc-7"],
  "cpu-cooler": ["cpu-cooler-1", "cpu-cooler-2", "thermal-paste-3"],
  "thermal-paste": ["thermal-paste-7"],
  "expansion-card": ["expansion-card-1", "expansion-card-4", "expansion-card-5", "gpu-6"],
  "desktop-pc": ["desktop-pc-3", "desktop-pc-7", "pc-case-2"],
  server: ["server-3", "server-4", "server-5", "server-6", "server-9"],
  projector: ["projector-2", "projector-6"],
  mouse: ["mouse-1", "mouse-2"],
  earbuds: ["earbuds-7", "earbuds-8", "earbuds-9", "earbuds-10"],
  headphones: ["headphones-1", "headphones-2", "headphones-3", "headphones-4", "headphones-7", "earbuds-2"],
  microphone: ["microphone-7", "microphone-9", "microphone-10"],
  "audio-mixer": ["audio-mixer-2", "audio-mixer-3", "audio-mixer-5", "audio-mixer-7", "audio-mixer-9"],
  webcam: ["webcam-2", "webcam-3", "webcam-4"],
  camera: ["camera-2", "camera-4", "camera-10"],
  "studio-light": ["studio-light-7"],
  gamepad: ["gamepad-4", "gamepad-5", "gamepad-6", "gamepad-7"],
  "racing-wheel": ["racing-wheel-2"],
  "desk-setup": ["desk-setup-1", "desk-setup-5", "desk-setup-6", "desk-setup-7", "desk-setup-9"],
  "vr-headset": ["vr-headset-2"],
  router: ["router-1", "router-3"],
  "network-switch": ["network-switch-1", "network-switch-2", "network-switch-4", "network-switch-9"],
  "ethernet-cable": ["network-switch-2", "cable-9"],
  cable: ["cable-1", "cable-3", "cable-4", "cable-5", "cable-6", "cable-9"],
  "usb-hub": ["usb-hub-1", "usb-hub-4", "usb-hub-7", "usb-hub-9", "usb-hub-10"],
  "power-strip": ["power-strip-1", "power-strip-3", "power-strip-7"],
  charger: ["charger-3"],
  powerbank: ["cable-2"],
  battery: ["battery-4", "battery-8", "battery-9"],
  "laptop-bag": ["laptop-bag-7"],
  "3d-printer": ["3d-printer-2", "3d-printer-6", "printer-1"],
  scanner: ["scanner-4"],
  "drawing-tablet": ["drawing-tablet-1", "drawing-tablet-4"],
  devboard: ["devboard-1", "devboard-8", "devboard-10", "multimeter-1", "multimeter-10"],
  multimeter: ["multimeter-2", "multimeter-3", "multimeter-8"],
  soldering: ["soldering-3", "soldering-6", "soldering-7"],
  "repair-tools": ["repair-tools-8", "cpu-cooler-3", "laptop-stand-1"],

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
