-- Phase 6: cart, orders, simulated payments (ADR-007, ADR-010).
-- Generated with `prisma migrate diff --from-config-datasource`; the diff tried to drop the
-- hand-written search indexes from Phase 5 (Prisma does not know them) — those lines were removed.
-- CHECK constraints and the order number sequence are added by hand at the end.

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'PAYMENT_FAILED', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('SUCCESS', 'FAILED');

-- AlterEnum
ALTER TYPE "InventoryMovementReason" ADD VALUE 'ORDER_CANCELLED';

-- AlterTable
ALTER TABLE "inventory_movement" ADD COLUMN     "order_id" TEXT;

-- CreateTable
CREATE TABLE "cart" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_item" (
    "id" TEXT NOT NULL,
    "cart_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cart_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_order" (
    "id" TEXT NOT NULL,
    "order_number" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "idempotency_key" TEXT NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "shipping_total" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "shipping_address" JSONB NOT NULL,
    "placed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "customer_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "listing_id" TEXT,
    "product_name" TEXT NOT NULL,
    "product_slug" TEXT NOT NULL,
    "variant_name" TEXT NOT NULL,
    "brand_name" TEXT NOT NULL,
    "seller_name" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "order_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "provider" TEXT NOT NULL DEFAULT 'SIMULATED',
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cart_user_id_key" ON "cart"("user_id");

-- CreateIndex
CREATE INDEX "cart_item_listing_id_idx" ON "cart_item"("listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_item_cart_id_listing_id_key" ON "cart_item"("cart_id", "listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_order_order_number_key" ON "customer_order"("order_number");

-- CreateIndex
CREATE INDEX "customer_order_user_id_placed_at_idx" ON "customer_order"("user_id", "placed_at");

-- CreateIndex
CREATE INDEX "customer_order_status_placed_at_idx" ON "customer_order"("status", "placed_at");

-- CreateIndex
CREATE UNIQUE INDEX "customer_order_user_id_idempotency_key_key" ON "customer_order"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "order_item_order_id_idx" ON "order_item"("order_id");

-- CreateIndex
CREATE INDEX "order_item_listing_id_idx" ON "order_item"("listing_id");

-- CreateIndex
CREATE INDEX "payment_order_id_idx" ON "payment"("order_id");

-- CreateIndex
CREATE INDEX "payment_status_created_at_idx" ON "payment"("status", "created_at");

-- CreateIndex
CREATE INDEX "inventory_movement_order_id_idx" ON "inventory_movement"("order_id");

-- AddForeignKey
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "customer_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart" ADD CONSTRAINT "cart_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "seller_listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_order" ADD CONSTRAINT "customer_order_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "customer_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "seller_listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "customer_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------------------------
-- Hand-written constraints
-- ---------------------------------------------------------------------------------------------
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_quantity_range" CHECK ("quantity" BETWEEN 1 AND 99);

ALTER TABLE "customer_order"
  ADD CONSTRAINT "customer_order_totals_non_negative" CHECK ("subtotal" >= 0 AND "shipping_total" >= 0 AND "total" >= 0),
  ADD CONSTRAINT "customer_order_total_sum" CHECK ("total" = "subtotal" + "shipping_total"),
  ADD CONSTRAINT "customer_order_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "customer_order_idempotency_key_length" CHECK (char_length("idempotency_key") BETWEEN 8 AND 100),
  ADD CONSTRAINT "customer_order_paid_at" CHECK (("status" IN ('PAID', 'PREPARING', 'SHIPPED', 'DELIVERED')) <= ("paid_at" IS NOT NULL));

ALTER TABLE "order_item"
  ADD CONSTRAINT "order_item_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_item_unit_price_positive" CHECK ("unit_price" > 0),
  ADD CONSTRAINT "order_item_line_total" CHECK ("line_total" = "unit_price" * "quantity");

ALTER TABLE "payment"
  ADD CONSTRAINT "payment_amount_non_negative" CHECK ("amount" >= 0),
  ADD CONSTRAINT "payment_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "payment_provider_simulated" CHECK ("provider" = 'SIMULATED'),
  ADD CONSTRAINT "payment_failure_reason" CHECK (("status" = 'FAILED') = ("failure_reason" IS NOT NULL));

-- Payments are records of what happened: append-only like price_history (forbid_row_mutation()).
CREATE TRIGGER "payment_append_only"
  BEFORE UPDATE OR DELETE ON "payment"
  FOR EACH ROW EXECUTE FUNCTION forbid_row_mutation();

-- Human-readable order numbers: SM-YYYYMMDD-000123 (sequence value, never reused).
CREATE SEQUENCE "order_number_seq" START 1;
