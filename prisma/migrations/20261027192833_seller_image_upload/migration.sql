-- Seller image uploads (ADR-035). The search indexes from the init migration are raw SQL that Prisma
-- does not model; migrate dev proposes dropping them, those statements were removed on purpose.

-- AlterTable
ALTER TABLE "product_image" ADD COLUMN     "uploaded_by_seller_id" TEXT;

-- CreateTable
CREATE TABLE "product_image_file" (
    "image_id" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_image_file_pkey" PRIMARY KEY ("image_id")
);

-- CreateIndex
CREATE INDEX "product_image_uploaded_by_seller_id_idx" ON "product_image"("uploaded_by_seller_id");

-- AddForeignKey
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_uploaded_by_seller_id_fkey" FOREIGN KEY ("uploaded_by_seller_id") REFERENCES "seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_image_file" ADD CONSTRAINT "product_image_file_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "product_image"("id") ON DELETE CASCADE ON UPDATE CASCADE;
