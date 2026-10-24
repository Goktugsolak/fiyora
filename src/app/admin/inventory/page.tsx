import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader, AdminSection } from "@/components/admin/page-header";
import { ListingActions } from "@/components/listing/listing-actions";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDb } from "@/server/db/client";
import { listLowStock, listRecentMovements } from "@/server/services/inventory";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.inventory");
  return { title: t("title") };
}

export default function AdminInventoryPage() {
  const t = useTranslations("admin.inventory");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <InventoryContent />
      </Suspense>
    </>
  );
}

async function InventoryContent() {
  const actor = await getAdminViewer("/admin/inventory");
  if (!actor) return <AdminAccessDenied />;
  const [lowStock, movements, t, tReasons, format] = await Promise.all([
    listLowStock(actor),
    listRecentMovements(actor),
    getTranslations("admin.inventory"),
    getTranslations("listing.reasons"),
    getFormatter(),
  ]);
  // Current prices for the action dialogs (Decimal → string for the client).
  const prices = new Map(
    (
      await getDb().sellerListing.findMany({
        where: { id: { in: lowStock.map((r) => r.listingId) } },
        select: { id: true, price: true, currency: true },
      })
    ).map((l) => [l.id, { price: l.price.toFixed(2), currency: l.currency }]),
  );

  return (
    <div className="grid gap-6">
      <AdminSection title={t("lowStockTitle")} description={t("lowStockLead")}>
        {lowStock.length === 0 ? (
          <EmptyState description={t("lowStockEmpty")} />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("product")}</TableHead>
                  <TableHead>{t("seller")}</TableHead>
                  <TableHead className="text-right">{t("quantity")}</TableHead>
                  <TableHead className="text-right">{t("threshold")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStock.map((r) => (
                  <TableRow key={r.listingId}>
                    <TableCell>
                      <Link href={`/admin/products/${r.productId}`} className="font-medium text-primary hover:underline">
                        {r.productName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {r.variantName} · <span className="font-mono">{r.sku}</span>
                      </p>
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/sellers/${r.sellerId}`} className="hover:underline">
                        {r.sellerName}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.quantity === 0 ? <Badge variant="destructive">0</Badge> : r.quantity}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">{r.threshold}</TableCell>
                    <TableCell>
                      <ListingActions
                        listing={{
                          id: r.listingId,
                          label: `${r.productName} · ${r.variantName}`,
                          price: prices.get(r.listingId)?.price ?? "0",
                          currency: prices.get(r.listingId)?.currency ?? "TRY",
                          stock: r.quantity,
                          lowStockThreshold: r.threshold,
                        }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AdminSection>

      <AdminSection title={t("movementsTitle")}>
        {movements.length === 0 ? (
          <EmptyState description={t("movementsEmpty")} />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("product")}</TableHead>
                  <TableHead>{t("seller")}</TableHead>
                  <TableHead className="text-right">{t("delta")}</TableHead>
                  <TableHead className="text-right">{t("after")}</TableHead>
                  <TableHead>{t("reason")}</TableHead>
                  <TableHead>{t("actor")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                      {format.dateTime(m.createdAt, { dateStyle: "short", timeStyle: "short" })}
                    </TableCell>
                    <TableCell>
                      {m.inventory.listing.variant.product.name}
                      <p className="text-xs text-muted-foreground">{m.inventory.listing.variant.name}</p>
                    </TableCell>
                    <TableCell>{m.inventory.listing.seller.name}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{m.quantityAfter}</TableCell>
                    <TableCell>
                      {tReasons(m.reason)}
                      {m.note ? <p className="text-xs text-muted-foreground">{m.note}</p> : null}
                    </TableCell>
                    <TableCell className="text-sm">{m.actor?.name ?? t("system")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AdminSection>
    </div>
  );
}
