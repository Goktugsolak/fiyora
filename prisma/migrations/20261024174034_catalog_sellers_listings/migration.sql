-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AttributeDataType" AS ENUM ('NUMBER', 'TEXT', 'BOOLEAN', 'ENUM');

-- CreateEnum
CREATE TYPE "UnitFamily" AS ENUM ('NONE', 'DATA_SIZE', 'LENGTH', 'MASS', 'POWER', 'FREQUENCY', 'DURATION');

-- CreateEnum
CREATE TYPE "SellerStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "InventoryMovementReason" AS ENUM ('INITIAL', 'RESTOCK', 'MANUAL_ADJUSTMENT', 'SALE', 'RETURN', 'CORRECTION');

-- CreateEnum
CREATE TYPE "PriceChangeSource" AS ENUM ('INITIAL', 'MANUAL', 'BULK_IMPORT', 'SEED');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "seller_id" TEXT;

-- CreateTable
CREATE TABLE "product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category_id" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "status" "ProductStatus" NOT NULL DEFAULT 'DRAFT',
    "warranty_months" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variant" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_variant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_image" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_placeholder" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attribute" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "data_type" "AttributeDataType" NOT NULL,
    "unit_family" "UnitFamily" NOT NULL DEFAULT 'NONE',
    "canonical_unit" TEXT,
    "allowed_values" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_attribute" (
    "id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "attribute_id" TEXT NOT NULL,
    "is_filterable" BOOLEAN NOT NULL DEFAULT false,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "category_attribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_attribute_value" (
    "id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "attribute_id" TEXT NOT NULL,
    "value_number" DECIMAL(14,4),
    "value_text" TEXT,
    "value_bool" BOOLEAN,
    "display_value" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_attribute_value_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seller" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "contact_email" TEXT NOT NULL,
    "tax_number" TEXT,
    "status" "SellerStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seller_listing" (
    "id" TEXT NOT NULL,
    "seller_id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "seller_sku" TEXT,
    "price" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "status" "ListingStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seller_listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "low_stock_threshold" INTEGER NOT NULL DEFAULT 5,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_movement" (
    "id" TEXT NOT NULL,
    "inventory_id" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "quantity_after" INTEGER NOT NULL,
    "reason" "InventoryMovementReason" NOT NULL,
    "actor_id" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_movement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_history" (
    "id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "previous_price" DECIMAL(12,2),
    "currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "source" "PriceChangeSource" NOT NULL,
    "changed_by_id" TEXT,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_slug_key" ON "product"("slug");

-- CreateIndex
CREATE INDEX "product_category_id_status_idx" ON "product"("category_id", "status");

-- CreateIndex
CREATE INDEX "product_brand_id_idx" ON "product"("brand_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variant_sku_key" ON "product_variant"("sku");

-- CreateIndex
CREATE INDEX "product_variant_product_id_idx" ON "product_variant"("product_id");

-- CreateIndex
CREATE INDEX "product_image_product_id_sort_order_idx" ON "product_image"("product_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "attribute_key_key" ON "attribute"("key");

-- CreateIndex
CREATE UNIQUE INDEX "category_attribute_category_id_attribute_id_key" ON "category_attribute"("category_id", "attribute_id");

-- CreateIndex
CREATE INDEX "product_attribute_value_attribute_id_value_number_idx" ON "product_attribute_value"("attribute_id", "value_number");

-- CreateIndex
CREATE INDEX "product_attribute_value_attribute_id_value_text_idx" ON "product_attribute_value"("attribute_id", "value_text");

-- CreateIndex
CREATE UNIQUE INDEX "product_attribute_value_variant_id_attribute_id_key" ON "product_attribute_value"("variant_id", "attribute_id");

-- CreateIndex
CREATE UNIQUE INDEX "seller_slug_key" ON "seller"("slug");

-- CreateIndex
CREATE INDEX "seller_listing_variant_id_status_price_idx" ON "seller_listing"("variant_id", "status", "price");

-- CreateIndex
CREATE UNIQUE INDEX "seller_listing_seller_id_variant_id_key" ON "seller_listing"("seller_id", "variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "seller_listing_seller_id_seller_sku_key" ON "seller_listing"("seller_id", "seller_sku");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_listing_id_key" ON "inventory"("listing_id");

-- CreateIndex
CREATE INDEX "inventory_movement_inventory_id_created_at_idx" ON "inventory_movement"("inventory_id", "created_at");

-- CreateIndex
CREATE INDEX "price_history_listing_id_changed_at_idx" ON "price_history"("listing_id", "changed_at");

-- CreateIndex
CREATE INDEX "user_seller_id_idx" ON "user"("seller_id");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_attribute" ADD CONSTRAINT "category_attribute_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_attribute" ADD CONSTRAINT "category_attribute_attribute_id_fkey" FOREIGN KEY ("attribute_id") REFERENCES "attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_value" ADD CONSTRAINT "product_attribute_value_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_value" ADD CONSTRAINT "product_attribute_value_attribute_id_fkey" FOREIGN KEY ("attribute_id") REFERENCES "attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller" ADD CONSTRAINT "seller_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_listing" ADD CONSTRAINT "seller_listing_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_listing" ADD CONSTRAINT "seller_listing_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "seller_listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "seller_listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written constraints (docs/DATABASE_DESIGN.md §8)
-- ---------------------------------------------------------------------------

-- Data step: SELLER users created before the Seller model existed have no seller link.
-- They are demoted to CUSTOMER so the role/seller consistency CHECK can be added; the dev seed
-- re-links the demo seller user to a Seller and restores its role.
UPDATE "user" SET "role" = 'CUSTOMER' WHERE "role" = 'SELLER' AND "seller_id" IS NULL;

-- A user is SELLER exactly when it is linked to a seller.
ALTER TABLE "user" ADD CONSTRAINT "user_role_seller_consistency_chk"
  CHECK (("role" = 'SELLER') = ("seller_id" IS NOT NULL));

-- URL slugs: lowercase ASCII words separated by single hyphens.
ALTER TABLE "category" ADD CONSTRAINT "category_slug_format_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "brand"    ADD CONSTRAINT "brand_slug_format_chk"    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "product"  ADD CONSTRAINT "product_slug_format_chk"  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "seller"   ADD CONSTRAINT "seller_slug_format_chk"   CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

ALTER TABLE "product" ADD CONSTRAINT "product_warranty_nonnegative_chk"
  CHECK ("warranty_months" IS NULL OR "warranty_months" >= 0);
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_sort_nonnegative_chk" CHECK ("sort_order" >= 0);

-- At most one default variant per product.
CREATE UNIQUE INDEX "product_variant_one_default_per_product"
  ON "product_variant"("product_id") WHERE "is_default";

-- Exactly one typed value per attribute value row.
ALTER TABLE "product_attribute_value" ADD CONSTRAINT "product_attribute_value_one_value_chk"
  CHECK (num_nonnulls("value_number", "value_text", "value_bool") = 1);

-- Money and stock.
ALTER TABLE "seller_listing" ADD CONSTRAINT "seller_listing_price_positive_chk" CHECK ("price" > 0);
ALTER TABLE "seller_listing" ADD CONSTRAINT "seller_listing_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_quantity_nonnegative_chk" CHECK ("quantity" >= 0);
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_threshold_nonnegative_chk" CHECK ("low_stock_threshold" >= 0);
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_delta_nonzero_chk" CHECK ("delta" <> 0);
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_after_nonnegative_chk" CHECK ("quantity_after" >= 0);
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_price_positive_chk" CHECK ("price" > 0);
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_previous_positive_chk"
  CHECK ("previous_price" IS NULL OR "previous_price" > 0);
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');

-- Append-only ledgers (function created in 20261024171740_auth_and_audit).
CREATE TRIGGER "inventory_movement_append_only"
  BEFORE UPDATE OR DELETE ON "inventory_movement"
  FOR EACH ROW EXECUTE FUNCTION "forbid_row_mutation"();
CREATE TRIGGER "price_history_append_only"
  BEFORE UPDATE OR DELETE ON "price_history"
  FOR EACH ROW EXECUTE FUNCTION "forbid_row_mutation"();
