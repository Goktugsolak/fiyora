-- Data fix: the base catalog seed stored "0 W" power and "Şarjlı: Yok" on non-electric products
-- (serums, sprays, brushes) and "0 ml" volume on brush/sponge sets. Those are not specifications:
-- they showed up on product pages, offered a meaningless "0 W" filter option and made a search for
-- "güç" match every such product (attribute labels are part of the search text). The seed no
-- longer writes them; this removes the stored rows. The search triggers refresh the products.

-- Variants with 0 W: drop both the power and the charging value.
DELETE FROM "product_attribute_value" pav
 USING "attribute" a
 WHERE a."id" = pav."attribute_id"
   AND a."key" IN ('power_watt', 'is_rechargeable')
   AND pav."variant_id" IN (
         SELECT z."variant_id"
           FROM "product_attribute_value" z
           JOIN "attribute" za ON za."id" = z."attribute_id"
          WHERE za."key" = 'power_watt' AND z."value_number" = 0);

-- 0 ml volume.
DELETE FROM "product_attribute_value" pav
 USING "attribute" a
 WHERE a."id" = pav."attribute_id"
   AND a."key" = 'volume_ml'
   AND pav."value_number" = 0;
