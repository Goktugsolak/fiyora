"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { MinusIcon, PlusIcon, ShoppingCartIcon, Trash2Icon } from "lucide-react";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import { addToCartAction, removeCartItemAction, updateCartItemAction } from "@/server/actions/cart";
import { MAX_CART_QUANTITY } from "@/validators/order";

export function AddToCartButton({
  listingId,
  inStock,
  loginHref,
}: {
  listingId: string;
  inStock: boolean;
  /** Set when signed out: the button becomes a link to the login page (ADR-010). */
  loginHref?: string;
}) {
  const t = useTranslations("shop.addToCart");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();

  if (loginHref) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link href={loginHref} aria-label={t("loginToBuy")}>
          <ShoppingCartIcon aria-hidden="true" />
          {t("add")}
        </Link>
      </Button>
    );
  }

  if (!inStock) {
    return (
      <Button variant="outline" size="sm" disabled>
        {t("outOfStock")}
      </Button>
    );
  }

  return (
    <Button
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await run(() => addToCartAction({ listingId, quantity: 1 }), { success: t("added") });
        })
      }
    >
      <ShoppingCartIcon aria-hidden="true" />
      {t("add")}
    </Button>
  );
}

export function CartLineControls({ itemId, quantity }: { itemId: string; quantity: number }) {
  const t = useTranslations("shop.cart");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();

  const setQuantity = (next: number) =>
    startTransition(async () => {
      await run(() => updateCartItemAction(itemId, { quantity: next }));
    });

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-lg border" role="group" aria-label={t("quantity")}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("decrease")}
          disabled={pending || quantity <= 1}
          onClick={() => setQuantity(quantity - 1)}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <span className="min-w-8 text-center text-sm font-medium tabular-nums" aria-live="polite">
          {quantity}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("increase")}
          disabled={pending || quantity >= MAX_CART_QUANTITY}
          onClick={() => setQuantity(quantity + 1)}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("remove")}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await run(() => removeCartItemAction(itemId), { success: t("removed") });
          })
        }
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </div>
  );
}
