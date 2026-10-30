// Downloads representative product photos (ADR-033): `npm run images:fetch -- [--source=commons] [type ...]`.
// Sources (no key needed):
//   openverse (default) — api.openverse.org, licenses CC0 / Public Domain Mark only.
//   commons             — Wikimedia Commons; CC0, public domain and CC BY (attribution only) are kept,
//                         share-alike, non-commercial and no-derivatives licenses are skipped.
// Credits (title, author, license, source link) are stored in the manifest and shown on
// /gorsel-kaynaklari, which CC BY requires. Photos whose title/tags/categories name a brand are
// skipped: the catalog brands are our own and real logos must not suggest an endorsement.
// Every downloaded set is reviewed by hand before use (prisma/seed/image-selection.ts).
// Output: public/products/<type>-<n>.webp + prisma/seed/product-images.json.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { IMAGE_TYPES } from "../prisma/seed/image-types";

const OUT_DIR = "public/products";
const MANIFEST = "prisma/seed/product-images.json";
const USER_AGENT = "fiyora-catalog-images/1.0 (catalog placeholder photos)";
// Candidates per type; the set is reviewed by hand afterwards.
const PER_TYPE = 10;
const SIZE = 800;
const BRANDS =
  /\b(apple|mac ?book|imac|iphone|ipad|samsung|galaxy|huawei|xiaomi|pixel|sony|lg|dell|hp|lenovo|asus|acer|msi|microsoft|surface|nokia|motorola|oneplus|nike|adidas|puma|reebok|zara|levi'?s?|gucci|chanel|dior|prada|l'?or[eé]al|nivea|maybelline|dyson|philips|braun|gillette|remington|xbox|playstation|nintendo|steam deck|intel|amd|ryzen|nvidia|geforce|radeon|corsair|logitech|razer|steelseries|hyperx|kingston|crucial|seagate|western digital|wd|toshiba|sandisk|tp-?link|netgear|cisco|ubiquiti|canon|epson|brother|raspberry|arduino|elgato|oculus|meta quest|anker|belkin|gigabyte|asrock|evga|noctua|nzxt|cooler master|thermaltake|bose|sennheiser|jbl|beats|airpods|rode|shure|wacom|ibm|compaq|commodore|atari|sega|logo|brand|trademark)\b/i;

export type ManifestEntry = {
  file: string;
  title: string;
  creator: string | null;
  source: string;
  /** "cc0", "pdm" or "by-<version>" (CC BY). */
  license: string;
  landingUrl: string;
};
type Manifest = Record<string, ManifestEntry[]>;

type Candidate = {
  url: string;
  title: string;
  creator: string | null;
  source: string;
  license: string;
  landingUrl: string;
  width: number;
  height: number;
  /** Title, tags and categories, used by the brand filter. */
  text: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET JSON; gateway errors (5xx, timeouts) are retried twice, then the query is skipped. */
async function getJson<T>(url: URL, label: string): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (res?.ok) return (await res.json()) as T;
    if (res && res.status < 500 && res.status !== 429) throw new Error(`${label} ${res.status}`);
    await sleep(10_000 * (attempt + 1));
  }
  console.warn(`${label} yanıt vermedi, atlandı.`);
  return null;
}

// --- Openverse --------------------------------------------------------------------------------

type OpenverseImage = {
  url: string;
  title: string | null;
  creator: string | null;
  source: string;
  license: string;
  foreign_landing_url: string;
  width: number | null;
  height: number | null;
  tags: { name: string }[] | null;
};

async function searchOpenverse(query: string, page: number): Promise<Candidate[]> {
  const url = new URL("https://api.openverse.org/v1/images/");
  url.search = new URLSearchParams({
    q: query,
    license: "cc0,pdm",
    category: "photograph",
    page_size: "20", // anonymous maximum
    page: String(page),
    mature: "false",
  }).toString();
  const data = await getJson<{ results: OpenverseImage[] }>(url, `Openverse "${query}" s.${page}`);
  await sleep(3500); // anonymous limit: 20/min, 200/day
  return (data?.results ?? []).map((img) => ({
    url: img.url,
    title: img.title ?? query,
    creator: img.creator,
    source: img.source,
    license: img.license,
    landingUrl: img.foreign_landing_url,
    width: img.width ?? 0,
    height: img.height ?? 0,
    text: [img.title ?? "", ...(img.tags ?? []).map((t) => t.name)].join(" "),
  }));
}

// --- Wikimedia Commons ------------------------------------------------------------------------

type CommonsPage = {
  title: string;
  imageinfo?: {
    thumburl?: string;
    url: string;
    width: number;
    height: number;
    mime: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value: string } | undefined>;
  }[];
};

const stripHtml = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** Commons license name → manifest code; null for licenses we do not use. */
function commonsLicense(short: string): string | null {
  const s = short.trim().toLowerCase();
  if (s === "cc0" || s.startsWith("cc0 ")) return "cc0";
  if (s === "public domain" || s === "pdm" || s.startsWith("pd")) return "pdm";
  const by = /^cc by (\d\.\d)$/.exec(s); // plain CC BY only: no -SA, -NC, -ND
  return by ? `by-${by[1]}` : null;
}

async function searchCommons(query: string, page: number): Promise<Candidate[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: "40",
    gsroffset: String((page - 1) * 40),
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: "1200",
    iiextmetadatafilter: "LicenseShortName|Artist|ObjectName|Categories",
  }).toString();
  const data = await getJson<{ query?: { pages: CommonsPage[] } }>(url, `Commons "${query}" s.${page}`);
  await sleep(1500); // be polite to the shared API
  const out: Candidate[] = [];
  for (const p of data?.query?.pages ?? []) {
    const info = p.imageinfo?.[0];
    if (!info || !/^image\/(jpeg|png)$/.test(info.mime)) continue;
    const meta = info.extmetadata ?? {};
    const license = commonsLicense(meta.LicenseShortName?.value ?? "");
    if (!license) continue;
    const title = stripHtml(meta.ObjectName?.value ?? p.title.replace(/^File:/, "").replace(/\.\w+$/, ""));
    out.push({
      url: info.thumburl ?? info.url,
      title,
      creator: meta.Artist?.value ? stripHtml(meta.Artist.value).slice(0, 120) : null,
      source: "wikimedia",
      license,
      landingUrl: info.descriptionurl,
      width: info.width,
      height: info.height,
      text: `${title} ${meta.Categories?.value ?? ""}`,
    });
  }
  return out;
}

// --- Download ---------------------------------------------------------------------------------

function acceptable(img: Candidate): boolean {
  if (BRANDS.test(img.text)) return false;
  return img.width >= SIZE && img.height >= SIZE * 0.6;
}

async function download(img: Candidate, file: string): Promise<boolean> {
  try {
    const res = await fetch(img.url, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return false;
    const input = Buffer.from(await res.arrayBuffer());
    await sharp(input)
      .rotate()
      .resize(SIZE, SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: 74 })
      .toFile(path.join(OUT_DIR, file));
    return true;
  } catch {
    return false;
  }
}

const args = process.argv.slice(2);
const source = args.find((a) => a.startsWith("--source="))?.slice("--source=".length) ?? "openverse";
const only = args.filter((a) => !a.startsWith("--"));
const search = source === "commons" ? searchCommons : searchOpenverse;

await mkdir(OUT_DIR, { recursive: true });
const manifest: Manifest = JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "{}"));

for (const { type, query } of IMAGE_TYPES) {
  if (only.length && !only.includes(type)) continue;
  if (!only.length && manifest[type]?.length) continue; // already fetched
  const candidates: Candidate[] = [];
  for (const q of query.split("|")) {
    for (const page of [1, 2]) {
      if (candidates.length >= PER_TYPE * 2) break;
      const found = (await search(q, page)).filter(acceptable);
      candidates.push(...found.filter((f) => !candidates.some((c) => c.url === f.url)));
      if (found.length < 10) break;
    }
  }
  // Re-fetching a type keeps the reviewed files: new candidates are numbered after the highest
  // existing file and their entries are appended to the manifest.
  const existing = manifest[type] ?? [];
  const pattern = new RegExp(`^${type}-(\\d+)\\.webp$`);
  const taken = (await readdir(OUT_DIR)).map((f) => Number(pattern.exec(f)?.[1] ?? 0));
  let next = Math.max(0, ...taken) + 1;
  const entries: ManifestEntry[] = [];
  for (const img of candidates) {
    if (entries.length >= PER_TYPE) break;
    if (existing.some((e) => e.landingUrl === img.landingUrl)) continue;
    const file = `${type}-${next}.webp`;
    if (!(await download(img, file))) continue;
    entries.push({
      file,
      title: img.title,
      creator: img.creator,
      source: img.source,
      license: img.license,
      landingUrl: img.landingUrl,
    });
    next++;
  }
  manifest[type] = [...existing, ...entries];
  console.log(`${type}: ${entries.length}/${PER_TYPE} (${candidates.length} uygun aday)`);
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}
