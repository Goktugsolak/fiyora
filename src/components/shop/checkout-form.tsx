"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { CreditCardIcon } from "lucide-react";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkoutAction } from "@/server/actions/cart";
import type { AddressView } from "@/server/services/address";
import {
  guestCheckoutSchema,
  SIMULATED_OUTCOMES,
  type GuestCheckoutFormValues,
  type GuestCheckoutInput,
  type SimulatedOutcome,
} from "@/validators/order";

type Values = { addressId: string; simulatedOutcome: SimulatedOutcome };

const newKey = () => crypto.randomUUID();

/**
 * Places the order with an idempotency key that is kept across double submits and renewed only
 * after a finished attempt. Never sends prices (ADR-007).
 */
function useCheckoutSubmit() {
  const t = useTranslations("shop.checkout");
  const translate = useTranslateKey();
  const router = useRouter();
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  // Stays disabled while navigating to the new order.
  const [placed, setPlaced] = useState(false);

  async function submit(values: object) {
    const result = await checkoutAction({ ...values, idempotencyKey });
    if (!result.ok) {
      toast.error(translate(`errors.${result.messageKey}`));
      // A rejected attempt created no order, so the same key may be reused for the next try.
      router.refresh();
      return result;
    }
    setIdempotencyKey(newKey());
    setPlaced(true);
    if (result.data.status === "PAID") toast.success(t("success", { orderNumber: result.data.orderNumber }));
    else toast.error(t("failed"));
    router.push(`/orders/${result.data.orderId}`);
    router.refresh();
    return result;
  }

  return { submit, placed };
}

/** Signed-in customer: sends the chosen saved address id and the test payment outcome. */
export function CheckoutForm({ addresses, totalLabel }: { addresses: AddressView[]; totalLabel: string }) {
  const t = useTranslations("shop.checkout");
  const translate = useTranslateKey();
  const { submit, placed } = useCheckoutSubmit();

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
    await submit(values);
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

      <PaymentFields registration={register("simulatedOutcome")} />

      <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto sm:justify-self-end">
        {busy ? t("submitting") : t("submit", { total: totalLabel })}
      </Button>
    </form>
  );
}

const guestFormSchema = guestCheckoutSchema.omit({ idempotencyKey: true });
type GuestValues = Omit<GuestCheckoutFormValues, "idempotencyKey">;
type GuestOutput = Omit<GuestCheckoutInput, "idempotencyKey">;

const guestAddressFields = [
  { name: "fullName", autoComplete: "name", span: false },
  { name: "phone", autoComplete: "tel", span: false, type: "tel" },
  { name: "city", autoComplete: "address-level1", span: false },
  { name: "district", autoComplete: "address-level2", span: false },
  { name: "neighborhood", autoComplete: "address-level3", span: false },
  { name: "postalCode", autoComplete: "postal-code", span: false, inputMode: "numeric" },
  { name: "line", autoComplete: "street-address", span: true },
] as const;

/**
 * Guest checkout (ADR-036): contact e-mail and delivery address are typed in here and stored only
 * as the order's snapshot. The server decides from the session that this is a guest.
 */
export function GuestCheckoutForm({ totalLabel }: { totalLabel: string }) {
  const t = useTranslations("shop.checkout");
  const tAddress = useTranslations("account.addresses.fields");
  const { submit, placed } = useCheckoutSubmit();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<GuestValues, unknown, GuestOutput>({
    resolver: zodResolver(guestFormSchema),
    defaultValues: {
      contactEmail: "",
      address: {
        fullName: "",
        phone: "",
        city: "",
        district: "",
        neighborhood: "",
        line: "",
        postalCode: "",
      },
      simulatedOutcome: "SUCCESS",
    },
  });

  async function onSubmit(values: GuestOutput) {
    const result = await submit(values);
    if (!result.ok) {
      for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof GuestValues, { message: messages[0] });
      }
    }
  }

  const busy = isSubmitting || placed;
  const emailError = errors.contactEmail?.message;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6">
      <fieldset className="rounded-xl border bg-card p-4 shadow-card">
        <legend className="px-1 font-semibold">{t("contactTitle")}</legend>
        <FormField
          id="guest-email"
          label={t("contactEmail")}
          error={emailError}
          hint={t("contactEmailHint")}
          className="mt-2"
        >
          <Input
            type="email"
            autoComplete="email"
            {...fieldAria("guest-email", emailError, t("contactEmailHint"))}
            {...register("contactEmail")}
          />
        </FormField>
      </fieldset>

      <fieldset className="rounded-xl border bg-card p-4 shadow-card">
        <legend className="px-1 font-semibold">{t("guestAddressTitle")}</legend>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          {guestAddressFields.map((f) => {
            const error = errors.address?.[f.name]?.message;
            const id = `guest-${f.name}`;
            return (
              <FormField
                key={f.name}
                id={id}
                label={tAddress(f.name)}
                error={error}
                className={f.span ? "sm:col-span-2" : undefined}
              >
                <Input
                  type={"type" in f ? f.type : "text"}
                  autoComplete={f.autoComplete}
                  inputMode={"inputMode" in f ? f.inputMode : undefined}
                  {...fieldAria(id, error)}
                  {...register(`address.${f.name}`)}
                />
              </FormField>
            );
          })}
        </div>
      </fieldset>

      <PaymentFields registration={register("simulatedOutcome")} />

      <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto sm:justify-self-end">
        {busy ? t("submitting") : t("submit", { total: totalLabel })}
      </Button>
    </form>
  );
}

/** Test payment outcome (no card fields until a real payment provider is connected). */
function PaymentFields({ registration }: { registration: UseFormRegisterReturn<"simulatedOutcome"> }) {
  const t = useTranslations("shop.checkout");
  return (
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
            <input type="radio" value={outcome} className="mt-1 accent-primary" {...registration} />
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
  );
}
