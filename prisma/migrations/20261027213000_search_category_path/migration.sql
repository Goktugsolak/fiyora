-- Search document includes the whole category path (ADR-034): with subcategories, a product in
-- "Oyun Ekran Kartı" must also match "ekran kartı" and "bilgisayar bileşenleri", a laptop in
-- "Gaming Laptop" must match "dizüstü bilgisayar". Same weights as before (brand + categories: B).

CREATE OR REPLACE FUNCTION product_search_document(
  p_id text, p_name text, p_description text, p_brand_id text, p_category_id text,
  OUT doc_text text, OUT doc_vector tsvector)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  brand_cat text;
  variant_text text;
BEGIN
  SELECT concat_ws(' ', b.name, path.names) INTO brand_cat
    FROM brand b,
         LATERAL (
           WITH RECURSIVE up AS (
             SELECT c.id, c.name, c.parent_id, 0 AS depth FROM category c WHERE c.id = p_category_id
             UNION ALL
             SELECT c.id, c.name, c.parent_id, up.depth + 1 FROM category c JOIN up ON c.id = up.parent_id
              WHERE up.depth < 10
           )
           SELECT string_agg(up.name, ' ' ORDER BY up.depth DESC) AS names FROM up
         ) path
   WHERE b.id = p_brand_id;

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

-- A renamed or moved category changes the documents of every product below it.
CREATE OR REPLACE FUNCTION product_search_from_brand_or_category()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'brand' THEN
    PERFORM product_search_refresh(p.id) FROM product p WHERE p.brand_id = NEW.id;
  ELSE
    PERFORM product_search_refresh(p.id)
       FROM product p
      WHERE p.category_id IN (
              WITH RECURSIVE d AS (
                SELECT NEW.id AS id
                UNION ALL
                SELECT c.id FROM category c JOIN d ON c.parent_id = d.id
              )
              SELECT id FROM d);
  END IF;
  RETURN NULL;
END
$$;

DROP TRIGGER product_search_from_category ON category;
CREATE TRIGGER product_search_from_category
  AFTER UPDATE OF name, parent_id ON category
  FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.parent_id IS DISTINCT FROM NEW.parent_id)
  EXECUTE FUNCTION product_search_from_brand_or_category();

-- Rebuild every document once.
SELECT product_search_refresh(id) FROM product;
