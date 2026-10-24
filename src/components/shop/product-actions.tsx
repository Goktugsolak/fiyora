"use client";

import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckIcon, GitCompareArrowsIcon, HeartIcon } from "lucide-react";
import { toast } from "sonner";
import { useServerAction } from "@/components/forms/use-server-action";
import { compareHref, MAX_COMPARE, setCompareIds, useCompareIds } from "@/components/shop/compare-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { setFavoriteAction } from "@/server/actions/favorite";

export function FavoriteButton({
  productId,
  initial,
  loginHref,
}: {
  productId: string;
  initial: boolean;
  /** Set when signed out: the button becomes a link to the login page. */
  loginHref?: string;
}) {
  const t = useTranslations("shop.favorite");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();
  const [favorite, setOptimistic] = useOptimistic(initial);

  if (loginHref) {
    return (
      <Button variant="outline" asChild>
        <Link href={loginHref}>
          <HeartIcon aria-hidden="true" />
          {t("loginToSave")}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      aria-pressed={favorite}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const next = !favorite;
          setOptimistic(next);
          await run(() => setFavoriteAction(productId, next), { success: next ? t("added") : t("removed") });
        })
      }
    >
      <HeartIcon aria-hidden="true" className={cn(favorite && "fill-current text-destructive")} />
      {favorite ? t("remove") : t("add")}
    </Button>
  );
}

export function CompareButton({ variantId }: { variantId: string }) {
  const t = useTranslations("shop.compareButton");
  const ids = useCompareIds();
  const inList = ids.includes(variantId);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        aria-pressed={inList}
        onClick={() => {
          if (inList) return setCompareIds(ids.filter((id) => id !== variantId));
          if (ids.length >= MAX_COMPARE) return toast.error(t("full", { max: MAX_COMPARE }));
          setCompareIds([...ids, variantId]);
        }}
      >
        {inList ? <CheckIcon aria-hidden="true" /> : <GitCompareArrowsIcon aria-hidden="true" />}
        {inList ? t("added") : t("add")}
      </Button>
      {ids.length > 0 ? (
        <Button variant="link" asChild>
          <Link href={compareHref(ids)}>{t("go", { count: ids.length })}</Link>
        </Button>
      ) : null}
    </div>
  );
}
