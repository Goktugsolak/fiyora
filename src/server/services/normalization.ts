import "server-only";
import type { NormalizationStatus, Prisma } from "@/generated/prisma/client";
import { toTypedAttributeValue, type TypedAttributeValue } from "@/server/catalog/attribute-value";
import { callAI, getAIProvider } from "@/server/ai";
import { AI_ATTRIBUTE_JSON_SCHEMA, validateAIAttribute } from "@/server/ai/validate";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { AIUnavailableError, ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { buildDictionary } from "@/server/normalization/dictionary";
import { normalizeBatch, parseRawLines } from "@/server/normalization/pipeline";
import type {
  NormalizationContext,
  NormalizationDictionary,
  NormalizationOutcome,
  RawAttribute,
} from "@/server/normalization/types";
import { recordAudit } from "@/server/services/audit";
import { parseInput } from "@/server/validation";
import {
  correctionSchema,
  normalizationQuerySchema,
  rawAttributesSchema,
  rejectSchema,
  reviewNoteSchema,
} from "@/validators/normalization";

// Normalization workflow around the pure engine (ADR-011, ADR-022): raw input is stored as entered,
// every attempt is a NormalizationResult row, only AUTO_ACCEPTED / APPROVED results are written to
// product attributes, everything else waits in the admin review queue.

type Db = Prisma.TransactionClient | ReturnType<typeof getDb>;

/** Dictionary from the database: attributes + attribute_alias rows (keys/labels are added). */
export async function loadDictionary(db: Db = getDb()): Promise<NormalizationDictionary> {
  const [attributes, aliases] = await Promise.all([
    db.attribute.findMany({
      select: { key: true, label: true, dataType: true, canonicalUnit: true, allowedValues: true },
    }),
    db.attributeAlias.findMany({
      select: { alias: true, categoryId: true, attribute: { select: { key: true } } },
    }),
  ]);
  return buildDictionary(
    attributes.map((a) => ({
      ...a,
      allowedValues: Array.isArray(a.allowedValues)
        ? a.allowedValues.filter((v): v is string => typeof v === "string")
        : [],
    })),
    aliases.map((a) => ({ alias: a.alias, key: a.attribute.key, categoryId: a.categoryId })),
  );
}

async function contextFor(db: Db, categoryId: string): Promise<NormalizationContext> {
  const rows = await db.categoryAttribute.findMany({
    where: { categoryId },
    select: { attribute: { select: { key: true } } },
  });
  return { categoryId, categoryKeys: new Set(rows.map((r) => r.attribute.key)) };
}

export type OutcomeView = {
  name: string;
  value: string;
  kind: NormalizationOutcome["kind"];
  attributeKey: string | null;
  attributeLabel: string | null;
  displayValue: string | null;
  ruleId: string;
  confidence: number;
  reason: string | null;
};

function toView(raw: RawAttribute, o: NormalizationOutcome, dict: NormalizationDictionary): OutcomeView {
  return {
    name: raw.name,
    value: raw.value,
    kind: o.kind,
    attributeKey: o.attributeKey,
    attributeLabel: o.attributeKey ? (dict.attributes.get(o.attributeKey)?.label ?? null) : null,
    displayValue: o.kind === "rejected" ? null : o.value.displayValue,
    ruleId: o.ruleId,
    confidence: o.confidence,
    reason: o.reason,
  };
}

async function variantCategory(db: Db, variantId: string): Promise<string> {
  const v = await db.productVariant.findUnique({
    where: { id: variantId },
    select: { product: { select: { categoryId: true } } },
  });
  if (!v) throw new NotFoundError();
  return v.product.categoryId;
}

/** Runs the engine on pasted lines without writing anything (admin product form preview). */
export async function previewRawAttributes(actor: Actor | null, variantId: string, raw: unknown) {
  await requireAdmin(actor, "normalization.preview", { type: "variant", id: variantId });
  const { text } = parseInput(rawAttributesSchema, raw);
  const db = getDb();
  const categoryId = await variantCategory(db, variantId);
  const [dict, ctx] = await Promise.all([loadDictionary(db), contextFor(db, categoryId)]);
  const rows = parseRawLines(text);
  return normalizeBatch(rows, dict, ctx).map((o, i) => toView(rows[i]!, o, dict));
}

/** Writes a product attribute value from a result (upsert per variant + attribute). */
async function applyValue(
  tx: Prisma.TransactionClient,
  variantId: string,
  attributeId: string,
  resultId: string,
  value: TypedAttributeValue,
) {
  const data = { ...value, normalizationResultId: resultId };
  await tx.productAttributeValue.upsert({
    where: { variantId_attributeId: { variantId, attributeId } },
    create: { variantId, attributeId, ...data },
    update: data,
  });
}

const STATUS_BY_KIND = {
  accepted: "AUTO_ACCEPTED",
  review: "NEEDS_REVIEW",
  rejected: "NEEDS_REVIEW",
} as const;

/**
 * Stores pasted raw attributes for a variant: raw rows, one RULE result each, and applies the
 * auto-accepted ones. Everything else goes to the review queue.
 */
export async function submitRawAttributes(actor: Actor | null, variantId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "normalization.submit", { type: "variant", id: variantId });
  const { text } = parseInput(rawAttributesSchema, raw);
  const rows = parseRawLines(text);
  const db = getDb();

  return db.$transaction(async (tx) => {
    const categoryId = await variantCategory(tx, variantId);
    const [dict, ctx] = await Promise.all([loadDictionary(tx), contextFor(tx, categoryId)]);
    const attributeIds = new Map(
      (await tx.attribute.findMany({ select: { id: true, key: true } })).map((a) => [a.key, a.id]),
    );
    const outcomes = normalizeBatch(rows, dict, ctx);
    const counts = { accepted: 0, review: 0, rejected: 0 };

    for (const [i, o] of outcomes.entries()) {
      const row = rows[i]!;
      const input = await tx.rawAttributeInput.create({
        data: {
          variantId,
          categoryId,
          rawName: row.name,
          rawValue: row.value,
          source: "ADMIN_FORM",
          createdById: admin.userId,
        },
        select: { id: true },
      });
      const attributeId = o.attributeKey ? (attributeIds.get(o.attributeKey) ?? null) : null;
      const result = await tx.normalizationResult.create({
        data: {
          rawInputId: input.id,
          attributeId,
          ...(o.kind === "rejected"
            ? {}
            : {
                valueNumber: o.value.valueNumber,
                valueText: o.value.valueText,
                valueBool: o.value.valueBool,
                displayValue: o.value.displayValue,
                unit: o.unit,
              }),
          method: "RULE",
          ruleId: o.ruleId,
          confidence: o.confidence.toFixed(2),
          status: STATUS_BY_KIND[o.kind],
          reasonCode: o.reason,
        },
        select: { id: true },
      });
      if (o.kind === "accepted" && attributeId)
        await applyValue(tx, variantId, attributeId, result.id, o.value);
      counts[o.kind] += 1;
    }

    await recordAudit(
      {
        actorId: admin.userId,
        action: "normalization.submit",
        entityType: "variant",
        entityId: variantId,
        metadata: counts,
      },
      tx,
    );
    return { ...counts, results: outcomes.map((o, i) => toView(rows[i]!, o, dict)) };
  });
}

const PAGE_SIZE = 25;

export async function listNormalizationResults(actor: Actor | null, rawQuery: unknown) {
  await requireAdmin(actor, "normalization.list");
  const query = normalizationQuerySchema.parse(rawQuery ?? {});
  const db = getDb();
  const where = { status: query.status };
  const [total, items, counts] = await Promise.all([
    db.normalizationResult.count({ where }),
    db.normalizationResult.findMany({
      where,
      // Rows of one submit share created_at (transaction time); cuid ids keep their insertion order.
      orderBy:
        query.status === "NEEDS_REVIEW"
          ? [{ createdAt: "asc" }, { id: "asc" }]
          : [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        status: true,
        method: true,
        ruleId: true,
        confidence: true,
        reasonCode: true,
        displayValue: true,
        reviewNote: true,
        reviewedAt: true,
        createdAt: true,
        attribute: { select: { id: true, key: true, label: true } },
        reviewedBy: { select: { name: true } },
        rawInput: {
          select: {
            rawName: true,
            rawValue: true,
            source: true,
            category: { select: { id: true, name: true } },
            variant: {
              select: { id: true, name: true, sku: true, product: { select: { id: true, name: true } } },
            },
          },
        },
      },
    }),
    db.normalizationResult.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<
    Record<NormalizationStatus, number>
  >;
  return {
    items: items.map((r) => ({ ...r, confidence: Number(r.confidence) })),
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    query,
    counts: byStatus,
  };
}

/** Attributes an admin may choose when correcting a result (its category's dictionary, or all). */
export async function listCorrectionAttributes(actor: Actor | null, categoryId: string | null) {
  await requireAdmin(actor, "normalization.list");
  const db = getDb();
  const attrs = categoryId
    ? (
        await db.categoryAttribute.findMany({
          where: { categoryId },
          orderBy: { sortOrder: "asc" },
          select: { attribute: true },
        })
      ).map((c) => c.attribute)
    : await db.attribute.findMany({ orderBy: { label: "asc" } });
  return attrs.map((a) => ({
    id: a.id,
    label: a.label,
    dataType: a.dataType,
    unit: a.canonicalUnit,
    allowedValues: Array.isArray(a.allowedValues)
      ? a.allowedValues.filter((v): v is string => typeof v === "string")
      : [],
  }));
}

/** Locks a result that is still waiting for review; anything else is a conflict. */
async function lockPending(tx: Prisma.TransactionClient, resultId: string) {
  const [row] = await tx.$queryRaw<{ status: NormalizationStatus }[]>`
    SELECT status FROM normalization_result WHERE id = ${resultId} FOR UPDATE`;
  if (!row) throw new NotFoundError();
  if (row.status !== "NEEDS_REVIEW") throw new ConflictError("alreadyReviewed");
  return tx.normalizationResult.findUniqueOrThrow({
    where: { id: resultId },
    select: {
      id: true,
      attributeId: true,
      valueNumber: true,
      valueText: true,
      valueBool: true,
      displayValue: true,
      rawInput: { select: { id: true, variantId: true, categoryId: true } },
    },
  });
}

/** Applies to the variant only if the attribute still belongs to the variant's category. */
async function applyIfValid(
  tx: Prisma.TransactionClient,
  variantId: string | null,
  attributeId: string,
  resultId: string,
  value: TypedAttributeValue,
): Promise<boolean> {
  if (!variantId) return false;
  const categoryId = await variantCategory(tx, variantId);
  const binding = await tx.categoryAttribute.findUnique({
    where: { categoryId_attributeId: { categoryId, attributeId } },
    select: { id: true },
  });
  if (!binding) return false;
  await applyValue(tx, variantId, attributeId, resultId, value);
  return true;
}

/** Approves the suggested value as is. Rejected-kind results have no value and cannot be approved. */
export async function approveResult(actor: Actor | null, resultId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "normalization.approve", {
    type: "normalization_result",
    id: resultId,
  });
  const { note } = parseInput(reviewNoteSchema, raw ?? {});
  return getDb().$transaction(async (tx) => {
    const r = await lockPending(tx, resultId);
    if (!r.attributeId || !r.displayValue) throw new ConflictError("nothingToApprove");
    const value: TypedAttributeValue = {
      valueNumber: r.valueNumber?.toString() ?? null,
      valueText: r.valueText,
      valueBool: r.valueBool,
      displayValue: r.displayValue,
    };
    await tx.normalizationResult.update({
      where: { id: resultId },
      data: {
        status: "APPROVED",
        reviewedById: admin.userId,
        reviewedAt: new Date(),
        reviewNote: note ?? null,
      },
    });
    const applied = await applyIfValid(tx, r.rawInput.variantId, r.attributeId, resultId, value);
    await recordAudit(
      {
        actorId: admin.userId,
        action: "normalization.approve",
        entityType: "normalization_result",
        entityId: resultId,
        metadata: { applied },
      },
      tx,
    );
    return { applied };
  });
}

export async function rejectResult(actor: Actor | null, resultId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "normalization.reject", {
    type: "normalization_result",
    id: resultId,
  });
  const { note } = parseInput(rejectSchema, raw);
  await getDb().$transaction(async (tx) => {
    await lockPending(tx, resultId);
    await tx.normalizationResult.update({
      where: { id: resultId },
      data: { status: "REJECTED", reviewedById: admin.userId, reviewedAt: new Date(), reviewNote: note },
    });
    await recordAudit(
      {
        actorId: admin.userId,
        action: "normalization.reject",
        entityType: "normalization_result",
        entityId: resultId,
      },
      tx,
    );
  });
}

/**
 * Manual correction: the original result is closed as REJECTED and a new MANUAL result (APPROVED)
 * is stored for the same raw input, so the history of attempts stays complete (ADR-011).
 */
export async function correctResult(actor: Actor | null, resultId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "normalization.correct", {
    type: "normalization_result",
    id: resultId,
  });
  const input = parseInput(correctionSchema, raw);
  return getDb().$transaction(async (tx) => {
    const r = await lockPending(tx, resultId);
    const attribute = await tx.attribute.findUnique({
      where: { id: input.attributeId },
      select: { id: true, key: true, dataType: true, canonicalUnit: true, allowedValues: true },
    });
    if (!attribute) throw new ValidationError({ attributeId: ["validation.required"] });
    if (r.rawInput.categoryId) {
      const binding = await tx.categoryAttribute.findUnique({
        where: { categoryId_attributeId: { categoryId: r.rawInput.categoryId, attributeId: attribute.id } },
        select: { id: true },
      });
      if (!binding) throw new ValidationError({ attributeId: ["validation.attributeNotInCategory"] });
    }
    const typed = toTypedAttributeValue(attribute, input.value);
    if (!typed.ok) throw new ValidationError({ value: [typed.error] });

    const now = new Date();
    await tx.normalizationResult.update({
      where: { id: resultId },
      data: {
        status: "REJECTED",
        reviewedById: admin.userId,
        reviewedAt: now,
        reviewNote: input.note ?? "corrected",
      },
    });
    const manual = await tx.normalizationResult.create({
      data: {
        rawInputId: r.rawInput.id,
        attributeId: attribute.id,
        ...typed.value,
        unit: attribute.dataType === "NUMBER" ? attribute.canonicalUnit : null,
        method: "MANUAL",
        ruleId: "manual.correction",
        confidence: "1.00",
        status: "APPROVED",
        reviewedById: admin.userId,
        reviewedAt: now,
        reviewNote: input.note ?? null,
      },
      select: { id: true },
    });
    const applied = await applyIfValid(tx, r.rawInput.variantId, attribute.id, manual.id, typed.value);
    await recordAudit(
      {
        actorId: admin.userId,
        action: "normalization.correct",
        entityType: "normalization_result",
        entityId: resultId,
        metadata: { manualResultId: manual.id, applied },
      },
      tx,
    );
    return { applied, manualResultId: manual.id };
  });
}

/** Counts for the admin overview / sidebar badge. */
export async function countPendingReviews(actor: Actor | null): Promise<number> {
  await requireAdmin(actor, "normalization.list");
  return getDb().normalizationResult.count({ where: { status: "NEEDS_REVIEW" } });
}

export async function getDictionaryStats(actor: Actor | null) {
  await requireAdmin(actor, "normalization.list");
  const db = getDb();
  const [aliases, attributes] = await Promise.all([db.attributeAlias.count(), db.attribute.count()]);
  return { aliases, attributes };
}

export const AI_NORMALIZE_SYSTEM = [
  "You map one raw product attribute (Turkish or English) to a canonical attribute of an e-commerce",
  "catalog. Choose attributeKey ONLY from the allowed list; if none fits or the value is unclear,",
  "return null for attributeKey and value. Copy the value and unit as written — do not convert or",
  "guess. Answer only with the JSON object.",
].join(" ");

/**
 * Asks the AI provider for a suggestion on a pending result (ADR-011, ADR-022). The model may only
 * name keys of the category dictionary; its value must pass the rule engine. A valid suggestion is
 * stored as a new AI result (still NEEDS_REVIEW) and replaces the original in the queue; an invalid
 * one is stored as REJECTED with the raw response for auditing, and the original stays pending.
 */
export async function requestAISuggestion(actor: Actor | null, resultId: string) {
  const admin = await requireAdmin(actor, "normalization.ai", { type: "normalization_result", id: resultId });
  const provider = getAIProvider();
  if (!provider.enabled) throw new AIUnavailableError("aiNotConfigured");
  const db = getDb();

  const pending = await db.normalizationResult.findUnique({
    where: { id: resultId },
    select: {
      status: true,
      rawInput: { select: { id: true, rawName: true, rawValue: true, categoryId: true } },
    },
  });
  if (!pending) throw new NotFoundError();
  if (pending.status !== "NEEDS_REVIEW") throw new ConflictError("alreadyReviewed");
  const { rawInput } = pending;

  const dict = await loadDictionary(db);
  const ctx: NormalizationContext = rawInput.categoryId
    ? await contextFor(db, rawInput.categoryId)
    : { categoryId: null, categoryKeys: null };
  const allowed = [...dict.attributes.values()]
    .filter((a) => !ctx.categoryKeys || ctx.categoryKeys.has(a.key))
    .map((a) => ({
      key: a.key,
      label: a.label,
      type: a.dataType,
      unit: a.canonicalUnit,
      values: a.allowedValues,
    }));

  // The call happens outside the transaction; only the outcome is written transactionally.
  const raw = await callAI("normalize", (signal) =>
    provider.generateStructured({
      system: AI_NORMALIZE_SYSTEM,
      prompt: JSON.stringify({ rawName: rawInput.rawName, rawValue: rawInput.rawValue, allowed }),
      schemaName: "attribute_suggestion",
      jsonSchema: AI_ATTRIBUTE_JSON_SCHEMA,
      signal,
    }),
  );
  const checked = validateAIAttribute(raw, dict, ctx);
  const aiRawResponse = JSON.parse(JSON.stringify(raw ?? null)) as Prisma.InputJsonValue;

  return db.$transaction(async (tx) => {
    await lockPending(tx, resultId);
    const now = new Date();
    if (!checked.ok) {
      await tx.normalizationResult.create({
        data: {
          rawInputId: rawInput.id,
          method: "AI",
          ruleId: "ai.rejected",
          confidence: "0.00",
          status: "REJECTED",
          reasonCode: checked.reason,
          reviewedById: admin.userId,
          reviewedAt: now,
          reviewNote: "invalid_ai_output",
          aiRawResponse,
        },
      });
      await recordAudit(
        {
          actorId: admin.userId,
          action: "normalization.ai",
          entityType: "normalization_result",
          entityId: resultId,
          metadata: { valid: false, reason: checked.reason },
        },
        tx,
      );
      return { ok: false as const, reason: checked.reason };
    }
    const o = checked.outcome;
    const attribute = await tx.attribute.findUniqueOrThrow({
      where: { key: o.attributeKey },
      select: { id: true },
    });
    const ai = await tx.normalizationResult.create({
      data: {
        rawInputId: rawInput.id,
        attributeId: attribute.id,
        ...o.value,
        unit: o.unit,
        method: "AI",
        ruleId: o.ruleId,
        confidence: o.confidence.toFixed(2),
        status: "NEEDS_REVIEW",
        reasonCode: "AI_SUGGESTION",
        aiRawResponse,
      },
      select: { id: true },
    });
    await tx.normalizationResult.update({
      where: { id: resultId },
      data: {
        status: "REJECTED",
        reviewedById: admin.userId,
        reviewedAt: now,
        reviewNote: "superseded_by_ai",
      },
    });
    await recordAudit(
      {
        actorId: admin.userId,
        action: "normalization.ai",
        entityType: "normalization_result",
        entityId: resultId,
        metadata: { valid: true, aiResultId: ai.id },
      },
      tx,
    );
    return { ok: true as const, aiResultId: ai.id };
  });
}
