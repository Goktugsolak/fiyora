"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { MapPinIcon, PencilIcon, PlusIcon, StarIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteAddressAction, setDefaultAddressAction } from "@/app/(site)/addresses/actions";
import { useTranslateKey } from "@/components/forms/use-translate-key";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import type { AddressView } from "@/server/services/address";
import { AddressFormDialog } from "./address-form-dialog";

export function AddressManager({ addresses }: { addresses: AddressView[] }) {
  const t = useTranslations("account.addresses");
  const translate = useTranslateKey();
  const router = useRouter();
  const [editing, setEditing] = useState<AddressView | "new" | null>(null);
  const [deleting, setDeleting] = useState<AddressView | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; messageKey?: string }>, successMessage: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(translate(`errors.${result.messageKey}`));
        return;
      }
      toast.success(successMessage);
      setDeleting(null);
      router.refresh();
    });
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden="true" />
          {t("add")}
        </Button>
      </div>

      {addresses.length === 0 ? (
        <EmptyState icon={<MapPinIcon />} description={t("empty")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id}>
              <Card className="h-full shadow-card">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="truncate font-semibold">{a.title}</CardTitle>
                  {a.isDefault ? <Badge variant="success">{t("default")}</Badge> : null}
                </CardHeader>
                <CardContent className="grid gap-0.5 text-sm">
                  <p className="font-medium">{a.fullName}</p>
                  <p className="text-muted-foreground">{a.line}</p>
                  <p className="text-muted-foreground">
                    {[a.neighborhood, a.district, a.city, a.postalCode].filter(Boolean).join(", ")}
                  </p>
                  <p className="text-muted-foreground">{a.phone}</p>
                </CardContent>
                <CardFooter className="mt-auto flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditing(a)}>
                    <PencilIcon aria-hidden="true" />
                    {t("edit")}
                  </Button>
                  {!a.isDefault ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => run(() => setDefaultAddressAction(a.id), t("defaultSet"))}
                    >
                      <StarIcon aria-hidden="true" />
                      {t("makeDefault")}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleting(a)}
                  >
                    <Trash2Icon aria-hidden="true" />
                    {t("delete")}
                  </Button>
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <AddressFormDialog
        key={editing === "new" ? "new" : (editing?.id ?? "closed")}
        address={editing === "new" ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      />

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteConfirmTitle")}</DialogTitle>
            <DialogDescription>{t("deleteConfirmBody", { title: deleting?.title ?? "" })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("cancel")}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => deleting && run(() => deleteAddressAction(deleting.id), t("deleted"))}
            >
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
