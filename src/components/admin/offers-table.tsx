"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { ListingStatusBadge } from "./status-badge";

type OfferView = {
  id: string;
  sellerId: string;
  sellerName: string;
  variantName: string;
  price: string;
  currency: string;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  stock: number;
};

export function OffersTable({ offers }: { offers: OfferView[] }) {
  const t = useTranslations("admin.offers");
  if (offers.length === 0) return <EmptyState description={t("empty")} />;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("seller")}</TableHead>
            <TableHead>{t("variant")}</TableHead>
            <TableHead className="text-right">{t("price")}</TableHead>
            <TableHead className="text-right">{t("stock")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {offers.map((o) => (
            <TableRow key={o.id}>
              <TableCell>
                <Link href={`/admin/sellers/${o.sellerId}`} className="text-primary hover:underline">
                  {o.sellerName}
                </Link>
              </TableCell>
              <TableCell>{o.variantName}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatMoney(o.price, o.currency)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{o.stock}</TableCell>
              <TableCell>
                <ListingStatusBadge status={o.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
