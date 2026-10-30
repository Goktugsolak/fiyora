import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { DEFAULT_CURRENCY, lineTotal, sumMoney, toMoney } from "@/lib/money";
import { assertAuthenticated, type Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { isUniqueViolation } from "@/server/db/errors";
import { ConflictError, InsufficientStockError, NotFoundError } from "@/server/errors";
import { recordAudit } from "@/server/services/audit";
import { isPurchasable, SHIPPING_FEE } from "@/server/services/cart";
import { applyStockChange } from "@/server/services/inventory";
import type { ShippingAddressSnapshot } from "@/server/services/order";
import { parseInput } from "@/server/validation";
import { checkoutSchema, guestCheckoutSchema } from "@/validators/order";

// Checkout (ADR-007): order, simulated payment and stock decrement in ONE transaction, no
// reservation. Prices and totals are read from the database inside the transaction; the input
// has no price fields at all. Idempotent per (userId, idempotencyKey).
// Guests (ADR-036) are anonymous users: same flow, but they type the address and a contact
// e-mail into the form instead of choosing a saved address.

/** Flat shipping fee (ADR-031), same value the cart shows. */
export const SHIPPING_TOTAL = SHIPPING_FEE;
export const SIMULATED_FAILURE_REASON = "INSUFFICIENT_FUNDS_SIMULATED";
/** Title of a guest's address snapshot (the guest form has no title field). */
export const GUEST_ADDRESS_TITLE = "Teslimat adresi";

export type CheckoutResult = {
  orderId: string;
  orderNumber: string;
  status: "PAID" | "PAYMENT_FAILED";
  /** true when the same idempotency key already produced this order (double submit). */
  reused: boolean;
};

export async function checkout(actor: Actor | null, raw: unknown): Promise<CheckoutResult> {
  assertAuthenticated(actor);
  const input = actor.isGuest ? parseInput(guestCheckoutSchema, raw) : parseInput(checkoutSchema, raw);
  const userId = actor.userId;
  const db = getDb();

  const findExisting = async (): Promise<CheckoutResult | null> => {
    const o = await db.order.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
      select: { id: true, orderNumber: true, status: true },
    });
    if (!o) return null;
    return {
      orderId: o.id,
      orderNumber: o.orderNumber,
      status: o.status === "PAYMENT_FAILED" ? "PAYMENT_FAILED" : "PAID",
      reused: true,
    };
  };

  const existing = await findExisting();
  if (existing) return existing;

  let address: ShippingAddressSnapshot | null;
  let contactEmail: string | null = null;
  if ("addressId" in input) {
    address = await db.address.findFirst({
      where: { id: input.addressId, userId },
      select: {
        title: true,
        fullName: true,
        phone: true,
        city: true,
        district: true,
        neighborhood: true,
        line: true,
        postalCode: true,
      },
    });
  } else {
    const a = input.address;
    address = {
      title: GUEST_ADDRESS_TITLE,
      fullName: a.fullName,
      phone: a.phone,
      city: a.city,
      district: a.district,
      neighborhood: a.neighborhood ?? null,
      line: a.line,
      postalCode: a.postalCode ?? null,
    };
    contactEmail = input.contactEmail;
  }
  if (!address) throw new NotFoundError("addressNotFound");

  try {
    return await db.$transaction(async (tx) => {
      const cartRows = await tx.cartItem.findMany({
        where: { cart: { userId } },
        select: { listingId: true },
      });
      if (cartRows.length === 0) throw new ConflictError("cartEmpty");

      // Hold the offers' current prices for the rest of the transaction: changePrice() takes
      // FOR UPDATE on the same rows and waits. Sorted ids → consistent lock order.
      const listingIds = [...new Set(cartRows.map((r) => r.listingId))].sort();
      await tx.$queryRaw`SELECT id FROM seller_listing WHERE id IN (${Prisma.join(listingIds)}) ORDER BY id FOR SHARE`;

      const items = await tx.cartItem.findMany({
        where: { cart: { userId } },
        orderBy: { listingId: "asc" },
        select: {
          quantity: true,
          listing: {
            select: {
              id: true,
              price: true,
              currency: true,
              status: true,
              seller: { select: { name: true, status: true } },
              variant: {
                select: {
                  name: true,
                  sku: true,
                  isActive: true,
                  product: {
                    select: { name: true, slug: true, status: true, brand: { select: { name: true } } },
                  },
                },
              },
            },
          },
        },
      });
      if (items.some((i) => !isPurchasable(i.listing))) throw new ConflictError("cartHasUnavailable");
      if (items.some((i) => i.listing.currency !== DEFAULT_CURRENCY))
        throw new ConflictError("currencyMismatch");

      const lines = items.map((i) => {
        const unit = toMoney(i.listing.price.toString());
        return {
          listingId: i.listing.id,
          quantity: i.quantity,
          productName: i.listing.variant.product.name,
          productSlug: i.listing.variant.product.slug,
          variantName: i.listing.variant.name,
          brandName: i.listing.variant.product.brand.name,
          sellerName: i.listing.seller.name,
          sku: i.listing.variant.sku,
          unitPrice: unit.toFixed(2),
          lineTotal: lineTotal(unit, i.quantity).toFixed(2),
        };
      });
      const subtotal = sumMoney(lines.map((l) => l.lineTotal));
      const total = subtotal.plus(toMoney(SHIPPING_TOTAL));

      const order = await tx.order.create({
        data: {
          orderNumber: await nextOrderNumber(tx),
          userId,
          idempotencyKey: input.idempotencyKey,
          status: "PENDING_PAYMENT",
          subtotal: subtotal.toFixed(2),
          shippingTotal: SHIPPING_TOTAL,
          total: total.toFixed(2),
          currency: DEFAULT_CURRENCY,
          shippingAddress: address,
          contactEmail,
          items: { create: lines },
        },
        select: { id: true, orderNumber: true },
      });

      if (input.simulatedOutcome === "SUCCESS") {
        // Conditional decrement per line; any shortfall throws and rolls back everything above.
        for (const l of lines) {
          await applyStockChange(tx, {
            listingId: l.listingId,
            delta: -l.quantity,
            reason: "SALE",
            actorId: userId,
            orderId: order.id,
          }).catch((error: unknown) => {
            // Customer-facing wording (the default key describes a manual stock adjustment).
            if (error instanceof InsufficientStockError)
              throw new InsufficientStockError("checkoutInsufficientStock");
            throw error;
          });
        }
        await tx.payment.create({
          data: {
            orderId: order.id,
            status: "SUCCESS",
            amount: total.toFixed(2),
            currency: DEFAULT_CURRENCY,
          },
        });
        await tx.order.update({ where: { id: order.id }, data: { status: "PAID", paidAt: new Date() } });
        await tx.cartItem.deleteMany({ where: { cart: { userId } } });
      } else {
        // Failed payment: the order is kept as a record, stock and cart are untouched.
        await tx.payment.create({
          data: {
            orderId: order.id,
            status: "FAILED",
            amount: total.toFixed(2),
            currency: DEFAULT_CURRENCY,
            failureReason: SIMULATED_FAILURE_REASON,
          },
        });
        await tx.order.update({ where: { id: order.id }, data: { status: "PAYMENT_FAILED" } });
      }

      const status = input.simulatedOutcome === "SUCCESS" ? "PAID" : "PAYMENT_FAILED";
      await recordAudit(
        {
          actorId: userId,
          action: "order.place",
          entityType: "order",
          entityId: order.id,
          metadata: { status, lines: lines.length },
        },
        tx,
      );
      return { orderId: order.id, orderNumber: order.orderNumber, status, reused: false };
    });
  } catch (error) {
    // A concurrent request with the same key committed first. Depending on timing this surfaces as
    // a unique violation on (user_id, idempotency_key) or as an empty cart (the winner emptied it);
    // either way the key has been used, so return that order.
    const again = await findExisting();
    if (again) return again;
    if (isUniqueViolation(error)) throw new ConflictError();
    throw error;
  }
}

/** SM-YYYYMMDD-000123 (Istanbul date + sequence value; numbers are never reused). */
async function nextOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
  const [row] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('order_number_seq') AS n`;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" })
    .format(new Date())
    .replaceAll("-", "");
  return `SM-${day}-${String(row!.n).padStart(6, "0")}`;
}
