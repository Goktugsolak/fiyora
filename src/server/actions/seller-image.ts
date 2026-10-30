"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { ValidationError } from "@/server/errors";
import { MAX_UPLOAD_BYTES } from "@/server/images/process";
import { removeMyProductImage, uploadMyProductImage } from "@/server/services/seller-images";
import { entityId } from "@/validators/common";

// Seller photo uploads (ADR-035). The service decides whether this seller may touch the product.

export async function uploadSellerImageAction(
  productId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string; url: string }>> {
  try {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ValidationError({ file: ["validation.imageEmpty"] }, "imageEmpty");
    }
    // Checked before reading the body into memory; the service checks the bytes again.
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new ValidationError({ file: ["validation.imageTooLarge"] }, "imageTooLarge");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const alt = formData.get("alt");
    return ok(
      await uploadMyProductImage(await getActor(), entityId.parse(productId), bytes, {
        alt: typeof alt === "string" ? alt : undefined,
      }),
    );
  } catch (error) {
    return toActionError(error, "image.upload");
  }
}

export async function removeSellerImageAction(imageId: string): Promise<ActionResult> {
  try {
    await removeMyProductImage(await getActor(), entityId.parse(imageId));
    return ok(undefined);
  } catch (error) {
    return toActionError(error, "image.remove");
  }
}
