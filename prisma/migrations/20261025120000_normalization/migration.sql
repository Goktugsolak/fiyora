-- Phase 7: normalization engine (ADR-011, ADR-022).
-- Generated with `prisma migrate diff --from-config-datasource`; the diff tried to drop the
-- hand-written search indexes from Phase 5 (Prisma does not know them) — those lines were removed.
-- Constraints and triggers are added by hand at the end.

-- CreateEnum
CREATE TYPE "RawInputSource" AS ENUM ('ADMIN_FORM', 'IMPORT', 'SEED');

-- CreateEnum
CREATE TYPE "NormalizationMethod" AS ENUM ('RULE', 'AI', 'MANUAL');

-- CreateEnum
CREATE TYPE "NormalizationStatus" AS ENUM ('AUTO_ACCEPTED', 'NEEDS_REVIEW', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "product_attribute_value" ADD COLUMN     "normalization_result_id" TEXT;

-- CreateTable
CREATE TABLE "attribute_alias" (
    "id" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "attribute_id" TEXT NOT NULL,
    "category_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attribute_alias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_attribute_input" (
    "id" TEXT NOT NULL,
    "variant_id" TEXT,
    "category_id" TEXT,
    "raw_name" TEXT NOT NULL,
    "raw_value" TEXT NOT NULL,
    "source" "RawInputSource" NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_attribute_input_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "normalization_result" (
    "id" TEXT NOT NULL,
    "raw_input_id" TEXT NOT NULL,
    "attribute_id" TEXT,
    "value_number" DECIMAL(14,4),
    "value_text" TEXT,
    "value_bool" BOOLEAN,
    "unit" TEXT,
    "display_value" TEXT,
    "method" "NormalizationMethod" NOT NULL,
    "rule_id" TEXT,
    "confidence" DECIMAL(3,2) NOT NULL,
    "status" "NormalizationStatus" NOT NULL,
    "reason_code" TEXT,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_note" TEXT,
    "ai_raw_response" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "normalization_result_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attribute_alias_attribute_id_idx" ON "attribute_alias"("attribute_id");

-- CreateIndex
CREATE UNIQUE INDEX "attribute_alias_alias_category_id_key" ON "attribute_alias"("alias", "category_id");

-- CreateIndex
CREATE INDEX "raw_attribute_input_variant_id_idx" ON "raw_attribute_input"("variant_id");

-- CreateIndex
CREATE INDEX "raw_attribute_input_created_at_idx" ON "raw_attribute_input"("created_at");

-- CreateIndex
CREATE INDEX "normalization_result_raw_input_id_idx" ON "normalization_result"("raw_input_id");

-- CreateIndex
CREATE INDEX "normalization_result_status_created_at_idx" ON "normalization_result"("status", "created_at");

-- CreateIndex
CREATE INDEX "normalization_result_attribute_id_idx" ON "normalization_result"("attribute_id");

-- AddForeignKey
ALTER TABLE "product_attribute_value" ADD CONSTRAINT "product_attribute_value_normalization_result_id_fkey" FOREIGN KEY ("normalization_result_id") REFERENCES "normalization_result"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attribute_alias" ADD CONSTRAINT "attribute_alias_attribute_id_fkey" FOREIGN KEY ("attribute_id") REFERENCES "attribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attribute_alias" ADD CONSTRAINT "attribute_alias_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw_attribute_input" ADD CONSTRAINT "raw_attribute_input_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw_attribute_input" ADD CONSTRAINT "raw_attribute_input_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw_attribute_input" ADD CONSTRAINT "raw_attribute_input_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "normalization_result" ADD CONSTRAINT "normalization_result_raw_input_id_fkey" FOREIGN KEY ("raw_input_id") REFERENCES "raw_attribute_input"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "normalization_result" ADD CONSTRAINT "normalization_result_attribute_id_fkey" FOREIGN KEY ("attribute_id") REFERENCES "attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "normalization_result" ADD CONSTRAINT "normalization_result_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------------------------
-- Hand-written constraints
-- ---------------------------------------------------------------------------------------------
-- Global aliases (category_id IS NULL) must be unique too; the composite unique index above
-- treats NULLs as distinct.
CREATE UNIQUE INDEX "attribute_alias_global_key" ON "attribute_alias"("alias") WHERE "category_id" IS NULL;
ALTER TABLE "attribute_alias" ADD CONSTRAINT "attribute_alias_not_blank" CHECK (char_length(btrim("alias")) BETWEEN 1 AND 80);

ALTER TABLE "raw_attribute_input"
  ADD CONSTRAINT "raw_attribute_input_lengths" CHECK (char_length("raw_name") <= 200 AND char_length("raw_value") <= 500);

ALTER TABLE "normalization_result"
  ADD CONSTRAINT "normalization_result_confidence_range" CHECK ("confidence" >= 0 AND "confidence" <= 1),
  ADD CONSTRAINT "normalization_result_one_value" CHECK (
    (("value_number" IS NOT NULL)::int + ("value_text" IS NOT NULL)::int + ("value_bool" IS NOT NULL)::int) <= 1
  ),
  -- A value is only stored together with the attribute it belongs to.
  ADD CONSTRAINT "normalization_result_value_needs_attribute" CHECK (
    "attribute_id" IS NOT NULL OR ("value_number" IS NULL AND "value_text" IS NULL AND "value_bool" IS NULL)
  ),
  -- Accepted/approved results always carry a value; review metadata only after a review.
  ADD CONSTRAINT "normalization_result_accepted_has_value" CHECK (
    "status" NOT IN ('AUTO_ACCEPTED', 'APPROVED')
    OR ("attribute_id" IS NOT NULL AND ("value_number" IS NOT NULL OR "value_text" IS NOT NULL OR "value_bool" IS NOT NULL))
  ),
  ADD CONSTRAINT "normalization_result_reviewed" CHECK (
    ("status" IN ('APPROVED', 'REJECTED')) = ("reviewed_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "normalization_result_ai_response" CHECK ("ai_raw_response" IS NULL OR "method" = 'AI');

-- Raw input is never edited or deleted. Only the variant/category links may be cleared (ON DELETE
-- SET NULL when a draft variant or a category is removed).
CREATE OR REPLACE FUNCTION "forbid_raw_input_edit"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Table % is append-only: % is not allowed', TG_TABLE_NAME, TG_OP;
  END IF;
  IF NEW."raw_name" IS DISTINCT FROM OLD."raw_name"
     OR NEW."raw_value" IS DISTINCT FROM OLD."raw_value"
     OR NEW."source" IS DISTINCT FROM OLD."source"
     OR NEW."created_by_id" IS DISTINCT FROM OLD."created_by_id"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
     OR (NEW."variant_id" IS DISTINCT FROM OLD."variant_id" AND NEW."variant_id" IS NOT NULL)
     OR (NEW."category_id" IS DISTINCT FROM OLD."category_id" AND NEW."category_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'Table % is append-only: raw input cannot be edited', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "raw_attribute_input_append_only"
  BEFORE UPDATE OR DELETE ON "raw_attribute_input"
  FOR EACH ROW EXECUTE FUNCTION forbid_raw_input_edit();
