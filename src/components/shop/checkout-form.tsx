"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { CreditCardIcon } from "lucide-react";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { checkoutAction } from "@/server/actions/cart";
import type { AddressView } from "@/server/services/address";
import { SIMULATED_OUTCOMES, type SimulatedOutcome } from "@/validators/order";

type Values = { addressId: string; simulatedOutcome: SimulatedOutcome };

const newKey = () => crypto.randomUUID();

/**
 * Sends only the address id, the chosen demo outcome and an idempotency key — never prices
 * (ADR-007). The key is kept across double submits and renewed only after a finished attempt.
 */
export function CheckoutForm({ addresses, totalLabel }: { addresses: AddressView[]; totalLabel: string }) {
  const t = useTranslations("shop.checkout");
  const translate = useTranslateKey();
  const router = useRouter();
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  // Stays disabled while navigating to the new order.
  const [placed, setPlaced] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: {
      addressId: addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? "",
      simulatedOutcome: "SUCCESS",
    },
  });

  async function onSubmit(values: Values) {
    const result = await checkoutAction({ ...values, idempotencyKey });
    if (!result.ok) {
      toast.error(translate(`errors.${result.messageKey}`));
      // A rejected attempt created no order, so the same key may be reused for the next try.
      router.refresh();
      return;
    }
    setIdempotencyKey(newKey());
    setPlaced(true);
    if (result.data.status === "PAID") toast.success(t("success", { orderNumber: result.data.orderNumber }));
    else toast.error(t("failed"));
    router.push(`/orders/${result.data.orderId}`);
    router.refresh();
  }

  const busy = isSubmitting || placed;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6">
      <fieldset className="rounded-xl border bg-card p-4 shadow-card">
        <legend className="px-1 font-semibold">{t("addressTitle")}</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {addresses.map((a) => (
            <label
              key={a.id}
              className="flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary/5"
            >
              <input
                type="radio"
                value={a.id}
                className="mt-1 accent-primary"
                {...register("addressId", { required: "validation.addressRequired" })}
              />
              <span className="grid gap-0.5">
                <span className="font-medium">{a.title}</span>
                <span>{a.fullName}</span>
                <span className="text-muted-foreground">{a.line}</span>
                <span className="text-muted-foreground">
                  {[a.neighborhood, a.district, a.city].filter(Boolean).join(", ")}
                </span>
              </span>
            </label>
          ))}
        </div>
        {errors.addressId?.message ? (
          <p className="mt-2 text-sm text-destructive">{translate(errors.addressId.message)}</p>
        ) : null}
      </fieldset>

      <fieldset className="rounded-xl border bg-card p-4 shadow-card">
        <legend className="flex items-center gap-2 px-1 font-semibold">
          <CreditCardIcon className="size-4" aria-hidden="true" />
          {t("paymentTitle")}
          <Badge variant="warning">{t("demoBadge")}</Badge>
        </legend>
        <FormAlert tone="info" className="mt-2">
          {t("demoNotice")}
        </FormAlert>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {SIMULATED_OUTCOMES.map((outcome) => (
            <label
              key={outcome}
              className="flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary/5"
            >
              <input
                type="radio"
                value={outcome}
                className="mt-1 accent-primary"
                {...register("simulatedOutcome")}
              />
              <span className="grid gap-0.5">
                <span className="font-medium">
                  {t(outcome === "SUCCESS" ? "outcomeSuccess" : "outcomeFailed")}
                </span>
                <span className="text-muted-foreground">
                  {t(outcome === "SUCCESS" ? "outcomeSuccessHint" : "outcomeFailedHint")}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto sm:justify-self-end">
        {busy ? t("submitting") : t("submit", { total: totalLabel })}
      </Button>
    </form>
  );
}
