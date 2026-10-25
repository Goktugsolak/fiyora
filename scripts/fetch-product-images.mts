// Downloads representative product photos (ADR-033): `npm run images:fetch [-- type1 type2 ...]`.
// Source: Openverse (api.openverse.org, no key), licenses CC0 / Public Domain Mark only, so the files
// may be used commercially without attribution (credits are still kept and shown on /gorsel-kaynaklari).
// Photos showing brand names in their title/tags are skipped: the catalog brands are our own and real
// logos must not suggest an endorsement. Output: public/products/<type>-<n>.webp + manifest JSON.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { IMAGE_TYPES } from "../prisma/seed/image-types.ts";

const OUT_DIR = "public/products";
const MANIFEST = "prisma/seed/product-images.json";
// Candidates per type; the set is reviewed by hand afterwards (`npm run images:prune`).
const PER_TYPE = 10;
const SIZE = 800;
const BRANDS =
  /\b(apple|mac ?book|imac|iphone|ipad|samsung|galaxy|huawei|xiaomi|pixel|sony|lg|dell|hp|lenovo|asus|acer|msi|microsoft|surface|nokia|motorola|oneplus|nike|adidas|puma|reebok|zara|levi'?s?|gucci|chanel|dior|prada|l'?or[eé]al|nivea|maybelline|dyson|philips|braun|gillette|remington|xbox|playstation|logo|brand|trademark)\b/i;

export type ManifestEntry = {
  file: string;
  title: string;
  creator: string | null;
  source: string;
  license: string;
  landingUrl: string;
};
type Manifest = Record<string, ManifestEntry[]>;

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

// Anonymous clients may request at most 20 results per page.
async function search(query: string, page = 1): Promise<OpenverseImage[]> {
  const url = new URL("https://api.openverse.org/v1/images/");
  url.search = new URLSearchParams({
    q: query,
    license: "cc0,pdm",
    category: "photograph",
    page_size: "20",
    page: String(page),
    mature: "false",
  }).toString();
  const res = await fetch(url, { headers: { "user-agent": "fiyora-catalog-images/1.0" } });
  if (!res.ok) throw new Error(`Openverse ${res.status} for "${query}"`);
  return ((await res.json()) as { results: OpenverseImage[] }).results;
}

function acceptable(img: OpenverseImage): boolean {
  const text = [img.title ?? "", ...(img.tags ?? []).map((t) => t.name)].join(" ");
  if (BRANDS.test(text)) return false;
  return (img.width ?? 0) >= SIZE && (img.height ?? 0) >= SIZE * 0.6;
}

async function download(img: OpenverseImage, file: string): Promise<boolean> {
  try {
    const res = await fetch(img.url, { headers: { "user-agent": "fiyora-catalog-images/1.0" } });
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

const only = process.argv.slice(2);
await mkdir(OUT_DIR, { recursive: true });
const manifest: Manifest = JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "{}"));

for (const { type, query } of IMAGE_TYPES) {
  if (only.length && !only.includes(type)) continue;
  if (!only.length && manifest[type]?.length) continue; // already fetched
  const candidates: OpenverseImage[] = [];
  for (const q of query.split("|")) {
    for (const page of [1, 2]) {
      if (candidates.length >= PER_TYPE * 2) break;
      const found = (await search(q, page)).filter(acceptable);
      candidates.push(...found.filter((f) => !candidates.some((c) => c.url === f.url)));
      await new Promise((r) => setTimeout(r, 3500)); // anonymous limit: 20/min, 200/day
      if (found.length < 10) break;
    }
  }
  const entries: ManifestEntry[] = [];
  for (const img of candidates) {
    if (entries.length >= PER_TYPE) break;
    const file = `${type}-${entries.length + 1}.webp`;
    if (!(await download(img, file))) continue;
    entries.push({
      file,
      title: img.title ?? type,
      creator: img.creator,
      source: img.source,
      license: img.license,
      landingUrl: img.foreign_landing_url,
    });
  }
  manifest[type] = entries;
  console.log(`${type}: ${entries.length}/${PER_TYPE} (${candidates.length} uygun aday)`);
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}
