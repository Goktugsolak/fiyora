import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { ConflictError, ForbiddenError, ValidationError } from "@/server/errors";
import {
  approveResult,
  correctResult,
  listNormalizationResults,
  loadDictionary,
  previewRawAttributes,
  rejectResult,
  submitRawAttributes,
} from "@/server/services/normalization";
import { setVariantAttributes } from "@/server/services/product";
import { createCatalogFixture } from "../support/catalog";
import { createTestUser, resetAllTables } from "../support/identity";
import { requireTestDatabaseUrl } from "../support/test-db";

describe("normalization workflow (test DB)", () => {
  const db = getDb();

  beforeAll(() => requireTestDatabaseUrl());
  beforeEach(async () => resetAllTables(db));
  afterAll(async () => {
    await resetAllTables(db);
    await db.$disconnect();
  });

  async function setup() {
    const admin = await createTestUser(db, { role: "ADMIN" });
    const f = await createCatalogFixture(db);
    // An attribute that exists in the dictionary but not in this category.
    const storage = await db.attribute.create({
      data: {
        key: "storage_capacity",
        label: "Depolama",
        dataType: "NUMBER",
        unitFamily: "DATA_SIZE",
        canonicalUnit: "GB",
      },
    });
    await db.attributeAlias.createMany({
      data: [
        { alias: "bellek", attributeId: f.attributes.ram.id, categoryId: f.category.id },
        { alias: "ssd", attributeId: storage.id },
      ],
    });
    return { admin, ...f, storage };
  }

  const valueOf = (variantId: string, attributeId: string) =>
    db.productAttributeValue.findUnique({ where: { variantId_attributeId: { variantId, attributeId } } });

  it("loads the dictionary from the database (aliases, keys and labels)", async () => {
    const s = await setup();
    const dict = await loadDictionary();
    expect(dict.attributes.get("ram")).toMatchObject({ dataType: "NUMBER", canonicalUnit: "GB" });
    const aliases = dict.aliases.map((a) => [a.alias, a.key, a.categoryId]);
    expect(aliases).toEqual(
      expect.arrayContaining([
        ["bellek", "ram", s.category.id],
        ["ssd", "storage_capacity", null],
        ["renk", "color", null],
      ]),
    );
  });

  it("preview writes nothing; submit stores raw input + results and applies only accepted values", async () => {
    const s = await setup();
    const text = "RAM: 16384 MB\nRenk: Uzay Grisi\n512 GB SSD\nGaranti: 2 yıl\nRenk: Mor";

    const preview = await previewRawAttributes(s.admin, s.variant.id, { text });
    expect(preview.map((p) => [p.kind, p.attributeKey, p.displayValue, p.reason])).toEqual([
      ["accepted", "ram", "16 GB", null],
      ["accepted", "color", "Gri", null],
      ["rejected", "storage_capacity", null, "NOT_IN_CATEGORY"],
      ["rejected", null, null, "UNKNOWN_ATTRIBUTE"],
      ["rejected", "color", null, "INVALID_ENUM"],
    ]);
    expect(await db.rawAttributeInput.count()).toBe(0);

    const r = await submitRawAttributes(s.admin, s.variant.id, { text });
    expect(r).toMatchObject({ accepted: 2, review: 0, rejected: 3 });
    expect(await db.rawAttributeInput.count()).toBe(5);
    const results = await db.normalizationResult.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    expect(results.map((x) => x.status)).toEqual([
      "AUTO_ACCEPTED",
      "AUTO_ACCEPTED",
      "NEEDS_REVIEW",
      "NEEDS_REVIEW",
      "NEEDS_REVIEW",
    ]);
    expect(results[0]).toMatchObject({ method: "RULE", ruleId: "ram.unit.mb_to_gb" });

    const ram = await valueOf(s.variant.id, s.attributes.ram.id);
    expect(ram).toMatchObject({ displayValue: "16 GB", normalizationResultId: results[0]!.id });
    expect(ram?.valueNumber?.toString()).toBe("16");
    expect(await valueOf(s.variant.id, s.storage.id)).toBeNull();
    expect(await db.auditLog.count({ where: { action: "normalization.submit" } })).toBe(1);
  });

  it("raw input is append-only in the database", async () => {
    const s = await setup();
    await submitRawAttributes(s.admin, s.variant.id, { text: "RAM: 8 GB" });
    const input = await db.rawAttributeInput.findFirstOrThrow();
    await expect(
      db.rawAttributeInput.update({ where: { id: input.id }, data: { rawValue: "16 GB" } }),
    ).rejects.toThrow(/append-only/);
    await expect(db.rawAttributeInput.delete({ where: { id: input.id } })).rejects.toThrow(/append-only/);
  });

  it("review queue: approve applies the suggestion, reject records the note, both only once", async () => {
    const s = await setup();
    // "RAM: 1 TB" → 1024 GB, out of range → review with a suggestion.
    await submitRawAttributes(s.admin, s.variant.id, { text: "RAM: 1 TB\nRAM kapasitesi: on altı" });
    const queue = await listNormalizationResults(s.admin, {});
    expect(queue.items.map((i) => [i.reasonCode, i.displayValue])).toEqual([
      ["OUT_OF_RANGE", "1024 GB"],
      ["INVALID_NUMBER", null],
    ]);
    expect(queue.counts.NEEDS_REVIEW).toBe(2);
    const [suggested, broken] = queue.items;

    await expect(approveResult(s.admin, broken!.id, {})).rejects.toBeInstanceOf(ConflictError);
    expect(await approveResult(s.admin, suggested!.id, { note: "doğru" })).toEqual({ applied: true });
    expect((await valueOf(s.variant.id, s.attributes.ram.id))?.displayValue).toBe("1024 GB");
    await expect(approveResult(s.admin, suggested!.id, {})).rejects.toBeInstanceOf(ConflictError);

    await expect(rejectResult(s.admin, broken!.id, {})).rejects.toBeInstanceOf(ValidationError);
    await rejectResult(s.admin, broken!.id, { note: "anlamsız girdi" });
    const after = await db.normalizationResult.findUniqueOrThrow({ where: { id: broken!.id } });
    expect(after).toMatchObject({
      status: "REJECTED",
      reviewNote: "anlamsız girdi",
      reviewedById: s.admin.userId,
    });
    expect((await listNormalizationResults(s.admin, {})).total).toBe(0);
  });

  it("correction keeps history: original REJECTED + new MANUAL APPROVED result, value applied", async () => {
    const s = await setup();
    await submitRawAttributes(s.admin, s.variant.id, { text: "Bellek: 8 GB + 8 GB" });
    const [pending] = (await listNormalizationResults(s.admin, {})).items;
    expect(pending?.reasonCode).toBe("MULTIPLE_VALUES");

    await expect(
      correctResult(s.admin, pending!.id, { attributeId: s.storage.id, value: "16" }),
    ).rejects.toBeInstanceOf(ValidationError); // not in the category
    await expect(
      correctResult(s.admin, pending!.id, { attributeId: s.attributes.ram.id, value: "on altı" }),
    ).rejects.toBeInstanceOf(ValidationError);

    const r = await correctResult(s.admin, pending!.id, {
      attributeId: s.attributes.ram.id,
      value: "16",
      note: "2×8",
    });
    expect(r.applied).toBe(true);
    const rows = await db.normalizationResult.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    expect(rows.map((x) => [x.method, x.status])).toEqual([
      ["RULE", "REJECTED"],
      ["MANUAL", "APPROVED"],
    ]);
    expect(rows[0]!.rawInputId).toBe(rows[1]!.rawInputId);
    expect(await valueOf(s.variant.id, s.attributes.ram.id)).toMatchObject({
      displayValue: "16 GB",
      normalizationResultId: rows[1]!.id,
    });

    // A later direct edit with a different value drops the link; an unchanged value keeps it.
    await setVariantAttributes(s.admin, s.variant.id, {
      values: [{ attributeId: s.attributes.ram.id, value: "16" }],
    });
    expect((await valueOf(s.variant.id, s.attributes.ram.id))?.normalizationResultId).toBe(rows[1]!.id);
    await setVariantAttributes(s.admin, s.variant.id, {
      values: [{ attributeId: s.attributes.ram.id, value: "32" }],
    });
    expect((await valueOf(s.variant.id, s.attributes.ram.id))?.normalizationResultId).toBeNull();
  });

  it("non-admins are rejected by every normalization service", async () => {
    const s = await setup();
    const customer = await createTestUser(db);
    await expect(previewRawAttributes(customer, s.variant.id, { text: "RAM: 8 GB" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(submitRawAttributes(customer, s.variant.id, { text: "RAM: 8 GB" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(listNormalizationResults(customer, {})).rejects.toBeInstanceOf(ForbiddenError);
    await expect(approveResult(customer, "x", {})).rejects.toBeInstanceOf(ForbiddenError);
    await expect(rejectResult(customer, "x", { note: "n" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(correctResult(customer, "x", { attributeId: "a", value: "1" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});
