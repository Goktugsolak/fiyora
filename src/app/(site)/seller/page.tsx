import { Suspense } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ShieldAlertIcon, StoreIcon } from "lucide-react";
import { ListingActions } from "@/components/listing/listing-actions";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { getActor, requireUserOrRedirect } from "@/server/auth/session";
import { ForbiddenError } from "@/server/errors";
import { listMyListings } from "@/server/services/seller-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sellerPanel");
  return { title: t("title"), robots: { index: false } };
}

export default function SellerPanelPage() {
  const t = useTranslations("sellerPanel");
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-64 w-full rounded-xl" />}>
        <SellerPanelContent />
      </Suspense>
    </div>
  );
}

async function SellerPanelContent() {
  await requireUserOrRedirect("/seller");
  const t = await getTranslations("sellerPanel");

  let seller: Awaited<ReturnType<typeof listMyListings>>;
  try {
    seller = await listMyListings(await getActor());
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return (
        <EmptyState className="mt-6" tone="error" icon={<ShieldAlertIcon />} description={t("notSeller")} />
      );
    }
    throw error;
  }

  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">{t("lead", { seller: seller.name })}</p>
      {seller.status === "SUSPENDED" ? (
        <p role="alert" className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          {t("suspended")}
        </p>
      ) : null}
      <div className="mt-6">
        {seller.listings.length === 0 ? (
          <EmptyState icon={<StoreIcon />} description={t("empty")} />
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("product")}</TableHead>
                  <TableHead className="text-right">{t("price")}</TableHead>
                  <TableHead className="text-right">{t("stock")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead className="text-right">{t("actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {seller.listings.map((l) => {
                  const stock = l.inventory?.quantity ?? 0;
                  const threshold = l.inventory?.lowStockThreshold ?? 0;
                  const price = l.price.toFixed(2);
                  return (
                    <TableRow key={l.id}>
                      <TableCell>
                        <p className="font-medium">{l.variant.product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {l.variant.name} · <span className="font-mono">{l.sellerSku ?? l.variant.sku}</span>
                        </p>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatMoney(price, l.currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {stock}
                        {stock <= threshold ? (
                          <Badge variant="warning" className="ml-2">
                            {t("lowStock")}
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant={l.status === "ACTIVE" ? "success" : "outline"}>
                          {t(`statuses.${l.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <ListingActions
                          listing={{
                            id: l.id,
                            label: `${l.variant.product.name} · ${l.variant.name}`,
                            price,
                            currency: l.currency,
                            stock,
                            lowStockThreshold: threshold,
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  );
}
