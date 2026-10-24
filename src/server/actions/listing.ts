"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { adjustStock, setLowStockThreshold } from "@/server/services/inventory";
import { changePrice, type PriceChangeResult } from "@/server/services/pricing";
import { entityId } from "@/validators/common";

// Shared by the admin and seller panels. Who may act on which listing is decided in the services
// (admin, or the seller the listing belongs to — read from the database).

export async function changePriceAction(
  listingId: string,
  values: unknown,
): Promise<ActionResult<PriceChangeResult>> {
  try {
    return ok(await changePrice(await getActor(), entityId.parse(listingId), values));
  } catch (error) {
    return toActionError(error, "price.change");
  }
}

export async function adjustStockAction(
  listingId: string,
  values: unknown,
): Promise<ActionResult<{ quantity: number }>> {
  try {
    return ok(await adjustStock(await getActor(), entityId.parse(listingId), values));
  } catch (error) {
    return toActionError(error, "stock.adjust");
  }
}

export async function setLowStockThresholdAction(listingId: string, values: unknown): Promise<ActionResult> {
  try {
    await setLowStockThreshold(await getActor(), entityId.parse(listingId), values);
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "stock.threshold");
  }
}
