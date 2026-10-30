import "server-only";
import { getDb } from "@/server/db/client";
import { recordAudit } from "@/server/services/audit";
import { MAX_CART_LINES, MAX_CART_QUANTITY } from "@/validators/order";

// Guest checkout (ADR-036). A guest is an anonymous Better Auth user: the cart, checkout and
// order code stay scoped by userId exactly as for registered users. When the guest signs up or
// signs in, Better Auth's anonymous plugin calls this. The anonymous user row is kept (plugin
// option disableDeleteAnonymousUser): audit_log and inventory_movement are append-only and keep
// pointing at the guest who actually acted.

/**
 * Moves a guest's orders, cart, addresses and favorites to the account they just signed into.
 * Called only from the auth hook with ids taken from the two server-side sessions, never from
 * client input. Cart lines are merged (quantity capped, line limit respected).
 */
export async function transferGuestData(guestUserId: string, userId: string): Promise<void> {
  if (guestUserId === userId) return;
  const db = getDb();
  await db.$transaction(async (tx) => {
    const guest = await tx.user.findUnique({
      where: { id: guestUserId },
      select: { isAnonymous: true },
    });
    if (!guest?.isAnonymous) return;

    const orders = await tx.order.updateMany({ where: { userId: guestUserId }, data: { userId } });
    // Never steal the default flag from an existing account's addresses.
    await tx.address.updateMany({
      where: { userId: guestUserId },
      data: { userId, isDefault: false },
    });

    const owned = new Set(
      (await tx.favorite.findMany({ where: { userId }, select: { productId: true } })).map((f) => f.productId),
    );
    await tx.favorite.updateMany({
      where: { userId: guestUserId, productId: { notIn: [...owned] } },
      data: { userId },
    });

    const guestItems = await tx.cartItem.findMany({
      where: { cart: { userId: guestUserId } },
      orderBy: { createdAt: "asc" },
      select: { listingId: true, quantity: true },
    });
    if (guestItems.length > 0) {
      const cart = await tx.cart.upsert({
        where: { userId },
        create: { userId },
        update: {},
        select: { id: true, items: { select: { id: true, listingId: true, quantity: true } } },
      });
      let lines = cart.items.length;
      for (const item of guestItems) {
        const existing = cart.items.find((i) => i.listingId === item.listingId);
        if (existing) {
          await tx.cartItem.update({
            where: { id: existing.id },
            data: { quantity: Math.min(MAX_CART_QUANTITY, existing.quantity + item.quantity) },
          });
        } else if (lines < MAX_CART_LINES) {
          await tx.cartItem.create({
            data: { cartId: cart.id, listingId: item.listingId, quantity: item.quantity },
          });
          lines++;
        }
      }
      await tx.cartItem.deleteMany({ where: { cart: { userId: guestUserId } } });
    }
    // The guest session is replaced by the account's session; no other session may stay usable.
    await tx.session.deleteMany({ where: { userId: guestUserId } });

    await recordAudit(
      {
        actorId: userId,
        action: "guest.merge",
        entityType: "user",
        entityId: userId,
        metadata: { orders: orders.count, cartLines: guestItems.length },
      },
      tx,
    );
  });
}
