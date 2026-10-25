"use server";

import { ok, toActionError, type ActionResult } from "@/server/actions/result";
import { getActor } from "@/server/auth/session";
import { createBrand, updateBrand } from "@/server/services/brand";
import { createCategory, deleteCategory, updateCategory } from "@/server/services/category";
import { createListing, setListingStatus } from "@/server/services/listing";
import {
  approveResult,
  correctResult,
  previewRawAttributes,
  rejectResult,
  requestAISuggestion,
  submitRawAttributes,
} from "@/server/services/normalization";
import { changeOrderStatus } from "@/server/services/order";
import {
  addProductImage,
  createProduct,
  createVariant,
  removeProductImage,
  setVariantAttributes,
  updateProduct,
  updateVariant,
} from "@/server/services/product";
import { addSellerMember, createSeller, removeSellerMember, updateSeller } from "@/server/services/seller";
import { changeUserRole, setUserBanned } from "@/server/services/user";
import { entityId } from "@/validators/common";

// Thin entry points: session → actor, id validation, service call, safe error mapping.
// Authorization is enforced inside every service (requireAdmin / seller ownership).

async function run<T>(context: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return ok(await fn());
  } catch (error) {
    return toActionError(error, context);
  }
}

const id = (value: string) => entityId.parse(value);

export async function saveCategoryAction(categoryId: string | null, values: unknown) {
  return run("category.save", async () => {
    const actor = await getActor();
    if (categoryId === null) await createCategory(actor, values);
    else await updateCategory(actor, id(categoryId), values);
  });
}

export async function deleteCategoryAction(categoryId: string) {
  return run("category.delete", async () => deleteCategory(await getActor(), id(categoryId)));
}

export async function saveBrandAction(brandId: string | null, values: unknown) {
  return run("brand.save", async () => {
    const actor = await getActor();
    if (brandId === null) await createBrand(actor, values);
    else await updateBrand(actor, id(brandId), values);
  });
}

export async function createProductAction(values: unknown) {
  return run("product.create", async () => createProduct(await getActor(), values));
}

export async function updateProductAction(productId: string, values: unknown) {
  return run("product.update", async () => updateProduct(await getActor(), id(productId), values));
}

export async function saveVariantAction(productId: string, variantId: string | null, values: unknown) {
  return run("variant.save", async () => {
    const actor = await getActor();
    if (variantId === null) await createVariant(actor, id(productId), values);
    else await updateVariant(actor, id(variantId), values);
  });
}

export async function saveVariantAttributesAction(variantId: string, values: unknown) {
  return run("variant.attributes", async () => setVariantAttributes(await getActor(), id(variantId), values));
}

export async function addProductImageAction(productId: string, values: unknown) {
  return run("image.add", async () => addProductImage(await getActor(), id(productId), values));
}

export async function removeProductImageAction(imageId: string) {
  return run("image.remove", async () => removeProductImage(await getActor(), id(imageId)));
}

export async function saveSellerAction(sellerId: string | null, values: unknown) {
  return run("seller.save", async () => {
    const actor = await getActor();
    if (sellerId === null) return createSeller(actor, values);
    await updateSeller(actor, id(sellerId), values);
    return { id: sellerId };
  });
}

export async function addSellerMemberAction(sellerId: string, values: unknown) {
  return run("seller.member.add", async () => addSellerMember(await getActor(), id(sellerId), values));
}

export async function removeSellerMemberAction(sellerId: string, userId: string) {
  return run("seller.member.remove", async () =>
    removeSellerMember(await getActor(), id(sellerId), id(userId)),
  );
}

export async function createListingAction(sellerId: string, values: unknown) {
  return run("listing.create", async () => createListing(await getActor(), id(sellerId), values));
}

export async function setListingStatusAction(listingId: string, status: unknown) {
  return run("listing.status", async () => setListingStatus(await getActor(), id(listingId), { status }));
}

export async function changeOrderStatusAction(orderId: string, values: unknown) {
  return run("order.status", async () => changeOrderStatus(await getActor(), id(orderId), values));
}

export async function previewRawAttributesAction(variantId: string, values: unknown) {
  return run("normalization.preview", async () =>
    previewRawAttributes(await getActor(), id(variantId), values),
  );
}

export async function submitRawAttributesAction(variantId: string, values: unknown) {
  return run("normalization.submit", async () =>
    submitRawAttributes(await getActor(), id(variantId), values),
  );
}

export async function approveNormalizationAction(resultId: string, values: unknown) {
  return run("normalization.approve", async () => approveResult(await getActor(), id(resultId), values));
}

export async function rejectNormalizationAction(resultId: string, values: unknown) {
  return run("normalization.reject", async () => rejectResult(await getActor(), id(resultId), values));
}

export async function correctNormalizationAction(resultId: string, values: unknown) {
  return run("normalization.correct", async () => correctResult(await getActor(), id(resultId), values));
}

export async function requestAISuggestionAction(resultId: string) {
  return run("normalization.ai", async () => requestAISuggestion(await getActor(), id(resultId)));
}

export async function changeUserRoleAction(userId: string, role: unknown) {
  return run("user.role.change", async () => changeUserRole(await getActor(), id(userId), role));
}

export async function setUserBannedAction(userId: string, values: unknown) {
  return run("user.ban", async () => setUserBanned(await getActor(), id(userId), values));
}
