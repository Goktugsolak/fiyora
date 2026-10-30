"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { MinusIcon, PlusIcon, ShoppingCartIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { addToCartAction, removeCartItemAction, updateCartItemAction } from "@/server/actions/cart";
import { MAX_CART_QUANTITY } from "@/validators/order";

export function AddToCartButton({
  listingId,
  inStock,
  signedOut = false,
}: {
  listingId: string;
  inStock: boolean;
  /** No session yet: the first click starts a guest session (ADR-036), then adds the line. */
  signedOut?: boolean;
}) {
  const t = useTranslations("shop.addToCart");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();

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
          if (signedOut) {
            const { error } = await authClient.signIn.anonymous();
            // A guest session left over in another tab is fine; anything else stops here.
            if (error && error.code !== "ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY") {
              toast.error(t("guestFailed"));
              return;
            }
          }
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
