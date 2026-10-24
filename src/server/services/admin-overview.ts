import "server-only";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";

/** Real counts for the admin home (full dashboard/reports arrive in Phase 9). */
export async function getAdminOverview(actor: Actor | null) {
  await requireAdmin(actor, "admin.overview");
  const db = getDb();
  const [users, products, publishedProducts, sellers, activeListings, categories, brands] = await Promise.all(
    [
      db.user.count(),
      db.product.count(),
      db.product.count({ where: { status: "PUBLISHED" } }),
      db.seller.count(),
      db.sellerListing.count({ where: { status: "ACTIVE" } }),
      db.category.count(),
      db.brand.count(),
    ],
  );
  return { users, products, publishedProducts, sellers, activeListings, categories, brands };
}
