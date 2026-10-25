-- AlterTable
ALTER TABLE "product" ADD COLUMN     "search_text" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "search_vector" tsvector;

-- CreateTable
CREATE TABLE "favorite" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "favorite_product_id_idx" ON "favorite"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "favorite_user_id_product_id_key" ON "favorite"("user_id", "product_id");

-- AddForeignKey
ALTER TABLE "favorite" ADD CONSTRAINT "favorite_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite" ADD CONSTRAINT "favorite_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------
-- Search document (ADR-013, ADR-020). Hand-written: Prisma does not manage tsvector/triggers.
-- Comparison key is always lower(unaccent(x)) — PostgreSQL's lower() does not do Turkish İ/ı
-- (ADR-013 finding), unaccent maps İ→I, ı→i, ş→s … first. The app's normalizeSearchText()
-- produces the same key (tests/integration/search.test.ts keeps both sides in sync).
-- unaccent() is STABLE, so the columns are trigger-maintained instead of generated.
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION search_fold(t text) RETURNS text
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT lower(unaccent(coalesce(t, ''))) $$;

-- Builds the document from the given product fields plus its brand, category, active variants and
-- their attribute values ("RAM 16 GB"). Name A, brand/category B, variants/attributes C, description D.
CREATE OR REPLACE FUNCTION product_search_document(
  p_id text, p_name text, p_description text, p_brand_id text, p_category_id text,
  OUT doc_text text, OUT doc_vector tsvector)
  LANGUAGE plpgsql STABLE
AS $$
DECLARE
  brand_cat text;
  variant_text text;
BEGIN
  SELECT concat_ws(' ', b.name, c.name) INTO brand_cat
    FROM brand b, category c
   WHERE b.id = p_brand_id AND c.id = p_category_id;

  SELECT coalesce(string_agg(concat_ws(' ', v.name, a.vals), ' '), '') INTO variant_text
    FROM product_variant v
    LEFT JOIN LATERAL (
      SELECT string_agg(concat_ws(' ', at.label, av.display_value), ' ') AS vals
        FROM product_attribute_value av
        JOIN attribute at ON at.id = av.attribute_id
       WHERE av.variant_id = v.id) a ON true
   WHERE v.product_id = p_id AND v.is_active;

  doc_text := search_fold(concat_ws(' ', p_name, brand_cat, variant_text));
  doc_vector :=
       setweight(to_tsvector('simple', search_fold(p_name)), 'A')
    || setweight(to_tsvector('simple', search_fold(brand_cat)), 'B')
    || setweight(to_tsvector('simple', search_fold(variant_text)), 'C')
    || setweight(to_tsvector('simple', search_fold(left(p_description, 4000))), 'D');
END
$$;

CREATE OR REPLACE FUNCTION product_search_refresh(p_id text) RETURNS void
  LANGUAGE sql
AS $$
  UPDATE product p
     SET (search_text, search_vector) = (
       SELECT d.doc_text, d.doc_vector
         FROM product_search_document(p.id, p.name, p.description, p.brand_id, p.category_id) d)
   WHERE p.id = p_id;
$$;

-- Product's own fields: compute on the row being written (no recursive UPDATE).
CREATE OR REPLACE FUNCTION product_search_before_write() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  SELECT d.doc_text, d.doc_vector INTO NEW.search_text, NEW.search_vector
    FROM product_search_document(NEW.id, NEW.name, NEW.description, NEW.brand_id, NEW.category_id) d;
  RETURN NEW;
END
$$;

CREATE TRIGGER product_search_before_write
  BEFORE INSERT OR UPDATE OF name, description, brand_id, category_id ON product
  FOR EACH ROW EXECUTE FUNCTION product_search_before_write();

-- Children: refresh the owning product(s).
CREATE OR REPLACE FUNCTION product_search_from_variant() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN PERFORM product_search_refresh(OLD.product_id); END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.product_id <> OLD.product_id) THEN
    PERFORM product_search_refresh(NEW.product_id);
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER product_search_from_variant
  AFTER INSERT OR UPDATE OF name, is_active, product_id OR DELETE ON product_variant
  FOR EACH ROW EXECUTE FUNCTION product_search_from_variant();

CREATE OR REPLACE FUNCTION product_search_from_attribute_value() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM product_search_refresh(v.product_id)
     FROM product_variant v
    WHERE v.id IN (CASE WHEN TG_OP = 'DELETE' THEN OLD.variant_id ELSE NEW.variant_id END,
                   CASE WHEN TG_OP = 'UPDATE' THEN OLD.variant_id END);
  RETURN NULL;
END
$$;

CREATE TRIGGER product_search_from_attribute_value
  AFTER INSERT OR UPDATE OR DELETE ON product_attribute_value
  FOR EACH ROW EXECUTE FUNCTION product_search_from_attribute_value();

CREATE OR REPLACE FUNCTION product_search_from_brand_or_category() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'brand' THEN
    PERFORM product_search_refresh(p.id) FROM product p WHERE p.brand_id = NEW.id;
  ELSE
    PERFORM product_search_refresh(p.id) FROM product p WHERE p.category_id = NEW.id;
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER product_search_from_brand
  AFTER UPDATE OF name ON brand
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name)
  EXECUTE FUNCTION product_search_from_brand_or_category();

CREATE TRIGGER product_search_from_category
  AFTER UPDATE OF name ON category
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name)
  EXECUTE FUNCTION product_search_from_brand_or_category();

-- Backfill existing products.
SELECT product_search_refresh(id) FROM product;

CREATE INDEX "product_search_vector_idx" ON "product" USING GIN ("search_vector");
CREATE INDEX "product_search_text_trgm_idx" ON "product" USING GIN ("search_text" gin_trgm_ops);
