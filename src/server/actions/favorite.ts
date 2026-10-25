"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { addFavorite, removeFavorite } from "@/server/services/favorite";
import { entityId } from "@/validators/common";

// Ownership is enforced in the service (userId in WHERE).

export async function setFavoriteAction(productId: string, favorite: boolean): Promise<ActionResult> {
  try {
    const actor = await getActor();
    const id = entityId.parse(productId);
    if (favorite) await addFavorite(actor, id);
    else await removeFavorite(actor, id);
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "favorite.set");
  }
}
