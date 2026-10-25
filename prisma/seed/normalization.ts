import type { PrismaClient } from "../../src/generated/prisma/client";
import { buildDictionary, defaultAliasRows } from "../../src/server/normalization/dictionary";
import { normalizeBatch } from "../../src/server/normalization/pipeline";
import { attributes, categoryAttributes } from "./catalog";

// Alias dictionary (idempotent) and a few DEMO raw inputs so the review queue is not empty.
// The demo inputs are chosen so that none of them is auto-accepted: the seed never changes product
// attribute values through this path.

const DEMO_INPUTS: { category: keyof typeof categoryAttributes; lines: [string, string][] }[] = [
  {
    category: "dizustu-bilgisayar",
    lines: [
      ["Bellek", "8 GB + 8 GB"],
      ["Depolama", "1"],
      ["", "15,6 inç"],
      ["Garanti", "2 yıl"],
      ["Renk", "Gri / Siyah"],
    ],
  },
  {
    category: "akilli-telefon",
    lines: [
      ["Bellek", "128 GB"],
      ["Yenileme Hızı", "59.94 Hz"],
      ["Ekran", "2400x1080"],
    ],
  },
  {
    category: "monitor",
    lines: [
      ["Enerji Sınıfı", "A+"],
      ["", "165 Hz"],
    ],
  },
];

export async function seedNormalization(prisma: PrismaClient, opts: { actorId: string | null }) {
  const categories = await prisma.category.findMany({ select: { id: true, slug: true } });
  const categoryIdOf = (slug: string) => categories.find((c) => c.slug === slug)?.id;
  const attributeIds = new Map(
    (await prisma.attribute.findMany({ select: { id: true, key: true } })).map((a) => [a.key, a.id]),
  );

  // 1. Aliases (unique per alias + category; NULL category handled by a partial index).
  let aliasesCreated = 0;
  for (const row of defaultAliasRows(categoryIdOf)) {
    const attributeId = attributeIds.get(row.key);
    if (!attributeId) continue;
    const exists = await prisma.attributeAlias.findFirst({
      where: { alias: row.alias, categoryId: row.categoryId },
      select: { id: true },
    });
    if (exists) continue;
    await prisma.attributeAlias.create({
      data: { alias: row.alias, attributeId, categoryId: row.categoryId },
    });
    aliasesCreated += 1;
  }

  // 2. Demo raw inputs, once.
  if ((await prisma.rawAttributeInput.count({ where: { source: "SEED" } })) > 0) {
    return { aliasesCreated, demoInputs: 0 };
  }
  const dict = buildDictionary(
    attributes.map((a) => ({
      key: a.key,
      label: a.label,
      dataType: a.dataType,
      canonicalUnit: a.canonicalUnit ?? null,
      allowedValues: a.allowedValues ?? [],
    })),
    defaultAliasRows(categoryIdOf),
  );

  let demoInputs = 0;
  for (const group of DEMO_INPUTS) {
    const categoryId = categoryIdOf(group.category);
    if (!categoryId) continue;
    const variant = await prisma.productVariant.findFirst({
      where: { product: { categoryId, status: "PUBLISHED" } },
      orderBy: { sku: "asc" },
      select: { id: true },
    });
    if (!variant) continue;
    const ctx = { categoryId, categoryKeys: new Set(categoryAttributes[group.category].map(([key]) => key)) };
    const rows = group.lines.map(([name, value]) => ({ name, value }));
    const outcomes = normalizeBatch(rows, dict, ctx);

    for (const [i, o] of outcomes.entries()) {
      if (o.kind === "accepted") continue;
      const row = rows[i]!;
      await prisma.rawAttributeInput.create({
        data: {
          variantId: variant.id,
          categoryId,
          rawName: row.name,
          rawValue: row.value,
          source: "SEED",
          createdById: opts.actorId,
          results: {
            create: {
              attributeId: o.attributeKey ? (attributeIds.get(o.attributeKey) ?? null) : null,
              ...(o.kind === "review"
                ? {
                    valueNumber: o.value.valueNumber,
                    valueText: o.value.valueText,
                    valueBool: o.value.valueBool,
                    displayValue: o.value.displayValue,
                    unit: o.unit,
                  }
                : {}),
              method: "RULE",
              ruleId: o.ruleId,
              confidence: o.confidence.toFixed(2),
              status: "NEEDS_REVIEW",
              reasonCode: o.reason,
            },
          },
        },
      });
      demoInputs += 1;
    }
  }
  return { aliasesCreated, demoInputs };
}
