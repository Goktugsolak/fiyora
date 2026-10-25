"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { addToCart, removeCartItem, updateCartItem } from "@/server/services/cart";
import { checkout, type CheckoutResult } from "@/server/services/checkout";
import { entityId } from "@/validators/common";

// Cart lines are scoped to the actor inside the service (userId in WHERE). Checkout takes no
// price fields: totals are computed from the database (ADR-007).

export async function addToCartAction(values: unknown): Promise<ActionResult> {
  try {
    await addToCart(await getActor(), values);
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "cart.add");
  }
}

export async function updateCartItemAction(itemId: string, values: unknown): Promise<ActionResult> {
  try {
    await updateCartItem(await getActor(), entityId.parse(itemId), values);
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "cart.update");
  }
}

export async function removeCartItemAction(itemId: string): Promise<ActionResult> {
  try {
    await removeCartItem(await getActor(), entityId.parse(itemId));
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "cart.remove");
  }
}

export async function checkoutAction(values: unknown): Promise<ActionResult<CheckoutResult>> {
  try {
    return ok(await checkout(await getActor(), values));
  } catch (error) {
    return toActionError(error, "checkout");
  }
}
