"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const productVariant = { DRAFT: "secondary", PUBLISHED: "success", ARCHIVED: "outline" } as const;
const listingVariant = { ACTIVE: "success", PAUSED: "warning", ARCHIVED: "outline" } as const;
const sellerVariant = { ACTIVE: "success", SUSPENDED: "warning" } as const;

export function ProductStatusBadge({ status }: { status: keyof typeof productVariant }) {
  const t = useTranslations("admin.products.statuses");
  return <Badge variant={productVariant[status]}>{t(status)}</Badge>;
}

export function ListingStatusBadge({ status }: { status: keyof typeof listingVariant }) {
  const t = useTranslations("admin.sellers.listingStatuses");
  return <Badge variant={listingVariant[status]}>{t(status)}</Badge>;
}

export function SellerStatusBadge({ status }: { status: keyof typeof sellerVariant }) {
  const t = useTranslations("admin.sellers.statuses");
  return <Badge variant={sellerVariant[status]}>{t(status)}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  const t = useTranslations("admin.common");
  return <Badge variant={active ? "success" : "outline"}>{active ? t("active") : t("inactive")}</Badge>;
}
