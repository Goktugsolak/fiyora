"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { changeOrderStatusAction } from "@/app/admin/actions";
import { useServerAction } from "@/components/forms/use-server-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ORDER_TRANSITIONS, type OrderStatusValue } from "@/validators/order";

/** Offers only the transitions allowed from the current status; the service checks them again. */
export function OrderStatusForm({ orderId, status }: { orderId: string; status: OrderStatusValue }) {
  const t = useTranslations("admin.orders");
  const tStatus = useTranslations("orderStatuses");
  const run = useServerAction();
  const [pending, startTransition] = useTransition();
  const options = ORDER_TRANSITIONS[status];
  const [next, setNext] = useState<OrderStatusValue | "">(options[0] ?? "");
  const [note, setNote] = useState("");

  if (options.length === 0) return <p className="text-sm text-muted-foreground">{t("finalStatus")}</p>;

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!next) return;
        startTransition(async () => {
          await run(() => changeOrderStatusAction(orderId, { status: next, note: note || undefined }), {
            success: t("statusChanged"),
            onSuccess: () => setNote(""),
          });
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="order-next-status">{t("nextStatus")}</Label>
        <NativeSelect
          id="order-next-status"
          value={next}
          onChange={(e) => setNext(e.target.value as OrderStatusValue)}
        >
          {options.map((s) => (
            <option key={s} value={s}>
              {tStatus(s)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="order-note">{t("note")}</Label>
        <Input id="order-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </div>
      {next === "CANCELLED" ? <p className="text-xs text-muted-foreground">{t("cancelWarning")}</p> : null}
      <Button type="submit" disabled={pending || !next}>
        {t("apply")}
      </Button>
    </form>
  );
}
