"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { NormalizationOutcome } from "@/server/normalization/types";
import type { NormalizationStatusValue } from "@/validators/normalization";

const kindVariant = { accepted: "success", review: "warning", rejected: "destructive" } as const;
const statusVariant = {
  AUTO_ACCEPTED: "success",
  NEEDS_REVIEW: "warning",
  APPROVED: "info",
  REJECTED: "outline",
} as const satisfies Record<NormalizationStatusValue, string>;

export function NormalizationKindBadge({ kind }: { kind: NormalizationOutcome["kind"] }) {
  const t = useTranslations("normalization.kinds");
  return <Badge variant={kindVariant[kind]}>{t(kind)}</Badge>;
}

export function NormalizationStatusBadge({ status }: { status: NormalizationStatusValue }) {
  const t = useTranslations("normalization.statuses");
  return <Badge variant={statusVariant[status]}>{t(status)}</Badge>;
}
