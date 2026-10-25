import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { OrderStatusValue } from "@/validators/order";

const variant = {
  PENDING_PAYMENT: "secondary",
  PAID: "info",
  PAYMENT_FAILED: "destructive",
  PREPARING: "warning",
  SHIPPED: "info",
  DELIVERED: "success",
  CANCELLED: "outline",
} as const satisfies Record<OrderStatusValue, string>;

export function OrderStatusBadge({ status }: { status: OrderStatusValue }) {
  const t = useTranslations("orderStatuses");
  return <Badge variant={variant[status]}>{t(status)}</Badge>;
}
