import { z } from "zod";
import { addressSchema } from "./account";
import { email, entityId } from "./common";

// Cart / checkout / order inputs. There is deliberately no price or total field anywhere:
// prices are always read from the database on the server (ADR-007, SECURITY.md S5). Unknown keys
// (e.g. a client-sent "price") are stripped by z.object.

export const MAX_CART_QUANTITY = 99;
export const MAX_CART_LINES = 50;

const quantity = z.coerce
  .number({ error: "validation.number" })
  .int("validation.integer")
  .min(1, "validation.min")
  .max(MAX_CART_QUANTITY, "validation.max");

export const addToCartSchema = z.object({
  listingId: entityId,
  quantity: quantity.default(1),
});

export const cartQuantitySchema = z.object({ quantity });

export const SIMULATED_OUTCOMES = ["SUCCESS", "FAILED"] as const;
export type SimulatedOutcome = (typeof SIMULATED_OUTCOMES)[number];

// Generated per checkout attempt (crypto.randomUUID()); repeated submits reuse it.
const idempotencyKey = z
  .string()
  .min(8)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/);
const simulatedOutcome = z.enum(SIMULATED_OUTCOMES, { error: "validation.required" });

export const checkoutSchema = z.object({
  addressId: z.string({ error: "validation.required" }).min(1, "validation.addressRequired").max(64),
  idempotencyKey,
  simulatedOutcome,
});

/** Guest checkout (ADR-036): the address is typed in once and stored only as the order snapshot. */
export const guestShippingSchema = addressSchema.omit({ title: true, isDefault: true });

export const guestCheckoutSchema = z.object({
  contactEmail: email,
  address: guestShippingSchema,
  idempotencyKey,
  simulatedOutcome,
});

export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PAID",
  "PAYMENT_FAILED",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

/** Allowed admin transitions. PAYMENT_FAILED, DELIVERED and CANCELLED are final. */
export const ORDER_TRANSITIONS: Record<OrderStatusValue, readonly OrderStatusValue[]> = {
  PENDING_PAYMENT: [],
  PAID: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  PAYMENT_FAILED: [],
  CANCELLED: [],
};

export function canTransition(from: OrderStatusValue, to: OrderStatusValue): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export const orderStatusChangeSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: "validation.required" }),
  note: z.string().trim().max(200).optional(),
});

export const adminOrderQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional().catch(undefined),
  q: z.string().trim().max(50).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25).catch(25),
});

export const orderIdSchema = entityId;

export type CheckoutFormValues = z.input<typeof checkoutSchema>;
export type GuestCheckoutFormValues = z.input<typeof guestCheckoutSchema>;
export type GuestCheckoutInput = z.output<typeof guestCheckoutSchema>;
