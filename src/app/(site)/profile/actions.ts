"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { updateMyProfile } from "@/server/services/user";

export async function updateProfileAction(values: unknown): Promise<ActionResult> {
  try {
    // The actor comes from the session cookie, never from the client payload.
    await updateMyProfile(await getActor(), values);
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "profile.update");
  }
}
