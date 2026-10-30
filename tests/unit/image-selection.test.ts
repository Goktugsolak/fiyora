import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SELECTED_FILES } from "../../prisma/seed/image-selection";

const manifest = JSON.parse(readFileSync("prisma/seed/product-images.json", "utf8")) as Record<
  string,
  { file: string; title: string; creator: string | null; license: string; landingUrl: string }[]
>;
const entries = new Map(
  Object.values(manifest)
    .flat()
    .map((e) => [e.file, e]),
);

// Photos are shown with "Temsilî görsel" and credited on /gorsel-kaynaklari (ADR-033). CC BY
// requires attribution, so a selected photo without a credit record must never ship.
describe("representative photo selection", () => {
  it("every selected photo exists and has a credit record with a usable license", () => {
    for (const id of SELECTED_FILES) {
      const file = `${id}.webp`;
      expect(existsSync(`public/products/${file}`), file).toBe(true);
      const credit = entries.get(file);
      expect(credit, `${file} has no credit record`).toBeDefined();
      expect(credit!.license, file).toMatch(/^(cc0|pdm|by-\d\.\d)$/);
      expect(credit!.landingUrl, file).toMatch(/^https:\/\//);
    }
  });

  it("ships no unselected photo files", () => {
    for (const f of readdirSync("public/products"))
      expect(SELECTED_FILES.has(f.replace(/\.webp$/, "")), f).toBe(true);
  });
});
