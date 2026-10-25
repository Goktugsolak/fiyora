import "dotenv/config";
import pg from "pg";

// Direct access to the E2E (test) database for fixtures and assertions. Parameterized queries only.
// Refuses anything but a *_test database (the same guard as scripts/e2e-server.mjs).

let pool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (pool) return pool;
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL tanımlı değil (.env).");
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("E2E yalnızca *_test veritabanında çalışır.");
  pool = new pg.Pool({ connectionString: url, max: 2 });
  return pool;
}

export async function sql<T extends pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await getPool().query<T>(text, params)).rows;
}

export type Offer = {
  listingId: string;
  slug: string;
  sku: string;
  productName: string;
  sellerName: string;
  price: string;
  quantity: number;
};

/**
 * A published, purchasable offer with at least `minStock` units. `skip` returns a different offer
 * for each scenario so they do not compete for the same stock.
 */
export async function findOffer(minStock = 5, skip = 0): Promise<Offer> {
  const rows = await sql<Offer>(
    `SELECT l.id AS "listingId", p.slug, v.sku, p.name AS "productName", s.name AS "sellerName",
            l.price::text AS price, i.quantity
       FROM seller_listing l
       JOIN inventory i ON i.listing_id = l.id
       JOIN seller s ON s.id = l.seller_id
       JOIN product_variant v ON v.id = l.variant_id
       JOIN product p ON p.id = v.product_id
      WHERE l.status = 'ACTIVE' AND s.status = 'ACTIVE' AND v.is_active AND p.status = 'PUBLISHED'
        AND l.currency = 'TRY' AND i.quantity >= $1
      ORDER BY p.slug, s.name
      OFFSET $2 LIMIT 1`,
    [minStock, skip],
  );
  if (!rows[0]) throw new Error("Uygun teklif bulunamadı (seed çalıştı mı?).");
  return rows[0];
}

export async function stockOf(listingId: string): Promise<number> {
  const [row] = await sql<{ quantity: number }>(`SELECT quantity FROM inventory WHERE listing_id = $1`, [
    listingId,
  ]);
  return row!.quantity;
}

/**
 * Test-only stock override (simulates another buyer). Recorded as a CORRECTION movement so the
 * ledger stays consistent with the quantity.
 */
export async function setStock(listingId: string, quantity: number): Promise<void> {
  const current = await stockOf(listingId);
  const [inv] = await sql<{ id: string }>(
    `UPDATE inventory SET quantity = $2 WHERE listing_id = $1 RETURNING id`,
    [listingId, quantity],
  );
  await sql(
    `INSERT INTO inventory_movement (id, inventory_id, delta, quantity_after, reason, note)
     VALUES (gen_random_uuid()::text, $1, $2, $3, 'CORRECTION', 'e2e')`,
    [inv!.id, quantity - current, quantity],
  );
}

export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = null;
}
