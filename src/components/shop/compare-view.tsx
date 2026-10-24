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

  useEffect(() => {
    if (urlIds.length === 0) {
      if (storedKey) router.replace(compareHref(storedKey.split(",")));
      return;
    }
    if (validKey !== storedKey) setCompareIds(validKey ? validKey.split(",") : []);
    // Only react to what the server rendered; storedKey changes are caused by this effect itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validKey, urlIds.length]);

  return null;
}

export function RemoveFromCompare({ variantId, ids, label }: { variantId: string; ids: string[]; label: string }) {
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
    <Button
      variant="outline"
      size="sm"
      asChild
      onClick={() => setCompareIds([])}
    >
      <Link href="/compare?ids=">{t("clear")}</Link>
    </Button>
  );
}
