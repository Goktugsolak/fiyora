import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const [r] = await db.$queryRaw<Record<string, unknown>[]>`
  WITH ordered AS (
    SELECT h.*, lag(price) OVER (PARTITION BY listing_id ORDER BY changed_at, id) AS lag_price,
           row_number() OVER (PARTITION BY listing_id ORDER BY changed_at DESC, id DESC) AS rn_desc
      FROM price_history h)
  SELECT
    current_database() AS db,
    (SELECT count(*) FROM seller_listing)::int AS listings,
    (SELECT count(*) FROM price_history)::int AS rows,
    (SELECT round(avg(c), 2) FROM (SELECT count(*) c FROM price_history GROUP BY listing_id) x) AS avg_rows_per_listing,
    (SELECT count(*) FROM ordered WHERE lag_price IS DISTINCT FROM previous_price)::int AS broken_chain,
    (SELECT count(*) FROM ordered o JOIN seller_listing l ON l.id = o.listing_id WHERE o.rn_desc = 1 AND o.price <> l.price)::int AS last_ne_current,
    (SELECT count(*) FROM price_history WHERE changed_at > now())::int AS future_rows,
    (SELECT min(changed_at)::date FROM price_history) AS oldest`;
console.log(JSON.stringify(r, null, 1));
await db.$disconnect();
