"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { XIcon } from "lucide-react";
import { compareHref, setCompareIds, useCompareIds } from "@/components/shop/compare-store";
import { Button } from "@/components/ui/button";

/**
 * Keeps the URL and the stored list in step: a /compare visit without ids restores the stored
 * list; a shared /compare?ids=… link becomes the stored list (minus ids the server dropped).
 */
export function CompareSync({ urlIds, validIds }: { urlIds: string[]; validIds: string[] }) {
  const router = useRouter();
  const stored = useCompareIds();
  const validKey = validIds.join(",");
  const storedKey = stored.join(",");

  const hasUrlIds = urlIds.length > 0;

  // No ids in the URL: restore the stored list. The store reads empty during hydration, so this
  // must re-run when the real stored value arrives.
  useEffect(() => {
    if (!hasUrlIds && storedKey) router.replace(compareHref(storedKey.split(",")));
  }, [hasUrlIds, storedKey, router]);

  // Ids in the URL (e.g. a shared link): they become the stored list, minus ids the server dropped.
  useEffect(() => {
    if (hasUrlIds) setCompareIds(validKey ? validKey.split(",") : []);
  }, [hasUrlIds, validKey]);

  return null;
}

export function RemoveFromCompare({
  variantId,
  ids,
  label,
}: {
  variantId: string;
  ids: string[];
  label: string;
}) {
  const t = useTranslations("shop.compare");
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t("remove", { name: label })}
      onClick={() => {
        const next = ids.filter((id) => id !== variantId);
        setCompareIds(next);
        router.replace(compareHref(next));
      }}
    >
      <XIcon aria-hidden="true" />
    </Button>
  );
}

export function ClearCompare() {
  const t = useTranslations("shop.compare");
  return (
    <Button variant="outline" size="sm" asChild onClick={() => setCompareIds([])}>
      <Link href="/compare?ids=">{t("clear")}</Link>
    </Button>
  );
}
