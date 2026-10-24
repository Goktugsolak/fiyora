"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { createAddress, deleteAddress, setDefaultAddress, updateAddress } from "@/server/services/address";
import { entityId } from "@/validators/common";

// Every action re-reads the session; ownership is enforced inside the service (userId in WHERE).

export async function saveAddressAction(id: string | null, values: unknown): Promise<ActionResult> {
  try {
    const actor = await getActor();
    if (id === null) await createAddress(actor, values);
    else await updateAddress(actor, entityId.parse(id), values);
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "address.save");
  }
}

export async function deleteAddressAction(id: string): Promise<ActionResult> {
  try {
    await deleteAddress(await getActor(), entityId.parse(id));
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "address.delete");
  }
}

export async function setDefaultAddressAction(id: string): Promise<ActionResult> {
  try {
    await setDefaultAddress(await getActor(), entityId.parse(id));
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "address.setDefault");
  }
}
