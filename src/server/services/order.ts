import "server-only";
import type { OrderStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/server/auth/guard";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { ConflictError, NotFoundError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { applyStockChange } from "@/server/services/inventory";
import { parseInput } from "@/server/validation";
import { adminOrderQuerySchema, canTransition, orderStatusChangeSchema } from "@/validators/order";

// Customer: own orders only (userId in WHERE; someone else's order is a 404, SECURITY.md S1).
// Admin: all orders and status changes along ORDER_TRANSITIONS.

export type ShippingAddressSnapshot = {
  title: string;
  fullName: string;
  phone: string;
  city: string;
  district: string;
  neighborhood: string | null;
  line: string;
  postalCode: string | null;
};

const detailSelect = {
  id: true,
  orderNumber: true,
  status: true,
  subtotal: true,
  shippingTotal: true,
  total: true,
  currency: true,
  shippingAddress: true,
  contactEmail: true,
  placedAt: true,
  paidAt: true,
  cancelledAt: true,
  items: {
    orderBy: { productName: "asc" as const },
    select: {
      id: true,
      productName: true,
      productSlug: true,
      variantName: true,
      brandName: true,
      sellerName: true,
      sku: true,
      unitPrice: true,
      quantity: true,
      lineTotal: true,
    },
  },
  payments: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, status: true, amount: true, provider: true, failureReason: true, createdAt: true },
  },
} as const;

function toDetail<T extends { subtotal: { toFixed(n: number): string }; shippingAddress: unknown }>(o: T) {
  return { ...o, shippingAddress: o.shippingAddress as ShippingAddressSnapshot };
}

export async function listMyOrders(actor: Actor | null) {
  assertAuthenticated(actor);
  return getDb().order.findMany({
    where: { userId: actor.userId },
    orderBy: { placedAt: "desc" },
    take: 100,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      total: true,
      currency: true,
      placedAt: true,
      _count: { select: { items: true } },
    },
  });
}

export async function getMyOrder(actor: Actor | null, orderId: string) {
  assertAuthenticated(actor);
  const order = await getDb().order.findFirst({
    where: { id: orderId, userId: actor.userId },
    select: detailSelect,
  });
  if (!order) throw new NotFoundError();
  return toDetail(order);
}

export async function listOrdersAdmin(actor: Actor | null, rawQuery: unknown) {
  await requireAdmin(actor, "order.list");
  const query = adminOrderQuerySchema.parse(rawQuery ?? {});
  const db = getDb();
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q ? { orderNumber: { contains: query.q.toUpperCase() } } : {}),
  };
  const [total, items] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { placedAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        currency: true,
        placedAt: true,
        user: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
  ]);
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
    query,
  };
}

export async function getOrderAdmin(actor: Actor | null, orderId: string) {
  await requireAdmin(actor, "order.view", { type: "order", id: orderId });
  const order = await getDb().order.findUnique({
    where: { id: orderId },
    select: { ...detailSelect, user: { select: { name: true, email: true } } },
  });
  if (!order) throw new NotFoundError();
  return toDetail(order);
}

/**
 * Admin status change along ORDER_TRANSITIONS. Cancelling a paid order puts the sold quantity back
 * (InventoryMovement ORDER_CANCELLED, linked to the order) in the same transaction.
 */
export async function changeOrderStatus(actor: Actor | null, orderId: string, raw: unknown) {
  const admin = await requireAdmin(actor, "order.status", { type: "order", id: orderId });
  const { status: next, note } = parseInput(orderStatusChangeSchema, raw);

  return getDb().$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: OrderStatus }[]>`
      SELECT status FROM customer_order WHERE id = ${orderId} FOR UPDATE`;
    if (!row) throw new NotFoundError();
    if (!canTransition(row.status, next)) throw new ConflictError("invalidOrderTransition");

    if (next === "CANCELLED") {
      const items = await tx.orderItem.findMany({
        where: { orderId, listingId: { not: null } },
        orderBy: { listingId: "asc" },
        select: { listingId: true, quantity: true },
      });
      for (const item of items) {
        await applyStockChange(tx, {
          listingId: item.listingId!,
          delta: item.quantity,
          reason: "ORDER_CANCELLED",
          actorId: admin.userId,
          orderId,
          note: note ?? null,
        });
      }
    }

    await tx.order.update({
      where: { id: orderId },
      data: { status: next, ...(next === "CANCELLED" ? { cancelledAt: new Date() } : {}) },
    });
    await recordAudit(
      {
        actorId: admin.userId,
        action: "order.status",
        entityType: "order",
        entityId: orderId,
        metadata: { from: row.status, to: next },
      },
      tx,
    );
    return { from: row.status, to: next };
  });
}

export type OrderDetail = Awaited<ReturnType<typeof getMyOrder>>;
