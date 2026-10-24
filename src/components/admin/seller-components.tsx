"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { PlusIcon, UserMinusIcon } from "lucide-react";
import {
  addSellerMemberAction,
  createListingAction,
  removeSellerMemberAction,
  saveSellerAction,
  setListingStatusAction,
} from "@/app/admin/actions";
import { FormField, fieldAria } from "@/components/forms/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ListingActions } from "@/components/listing/listing-actions";
import { formatMoney } from "@/lib/money";
import {
  LISTING_STATUSES,
  SELLER_STATUSES,
  listingCreateSchema,
  sellerMemberSchema,
  sellerSchema,
  type ListingCreateFormValues,
  type ListingCreateInput,
  type SellerFormValues,
  type SellerInput,
} from "@/validators/catalog";
import { SellerStatusBadge } from "./status-badge";
import { useServerAction } from "@/components/forms/use-server-action";

// ---------------------------------------------------------------------------
// List + create
// ---------------------------------------------------------------------------

type SellerRow = {
  id: string;
  name: string;
  slug: string;
  contactEmail: string;
  status: "ACTIVE" | "SUSPENDED";
  listingCount: number;
  memberCount: number;
};

export function SellerList({ sellers }: { sellers: SellerRow[] }) {
  const t = useTranslations("admin");
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <PlusIcon aria-hidden="true" />
          {t("sellers.new")}
        </Button>
      </div>
      {sellers.length === 0 ? (
        <EmptyState description={t("common.empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("sellers.contactEmail")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("sellers.listings")}</TableHead>
                <TableHead className="text-right">{t("sellers.members")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sellers.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <Link
                      href={`/admin/sellers/${s.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {s.name}
                    </Link>
                    <p className="font-mono text-xs text-muted-foreground">{s.slug}</p>
                  </TableCell>
                  <TableCell className="text-sm">{s.contactEmail}</TableCell>
                  <TableCell>
                    <SellerStatusBadge status={s.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.listingCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.memberCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {creating ? <SellerCreateDialog onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function SellerFields({
  form,
  idPrefix,
}: {
  form: ReturnType<typeof useForm<SellerFormValues, unknown, SellerInput>>;
  idPrefix: string;
}) {
  const t = useTranslations("admin");
  const {
    register,
    formState: { errors },
  } = form;
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <>
      <FormField id={id("name")} label={t("common.name")} error={errors.name?.message}>
        <Input {...fieldAria(id("name"), errors.name?.message)} {...register("name")} />
      </FormField>
      <FormField
        id={id("slug")}
        label={t("common.slug")}
        error={errors.slug?.message}
        hint={t("common.slugHint")}
      >
        <Input
          className="font-mono"
          {...fieldAria(id("slug"), errors.slug?.message, t("common.slugHint"))}
          {...register("slug")}
        />
      </FormField>
      <FormField id={id("email")} label={t("sellers.contactEmail")} error={errors.contactEmail?.message}>
        <Input
          type="email"
          {...fieldAria(id("email"), errors.contactEmail?.message)}
          {...register("contactEmail")}
        />
      </FormField>
      <FormField
        id={id("tax")}
        label={t("sellers.taxNumber")}
        error={errors.taxNumber?.message}
        hint={t("sellers.taxNumberHint")}
      >
        <Input
          inputMode="numeric"
          {...fieldAria(id("tax"), errors.taxNumber?.message, t("sellers.taxNumberHint"))}
          {...register("taxNumber")}
        />
      </FormField>
      <FormField id={id("status")} label={t("common.status")} error={errors.status?.message}>
        <NativeSelect {...fieldAria(id("status"), errors.status?.message)} {...register("status")}>
          {SELLER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`sellers.statuses.${s}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
    </>
  );
}

function SellerCreateDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("admin");
  const router = useRouter();
  const runAction = useServerAction();
  const form = useForm<SellerFormValues, unknown, SellerInput>({
    resolver: zodResolver(sellerSchema),
    defaultValues: { name: "", slug: "", contactEmail: "", taxNumber: "", status: "ACTIVE" },
  });

  async function onSubmit(values: SellerInput) {
    const created = await runAction(() => saveSellerAction(null, values), {
      success: t("common.saved"),
      setError: form.setError,
      refresh: false,
    });
    if (created) router.push(`/admin/sellers/${created.id}`);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("sellers.new")}</DialogTitle>
        </DialogHeader>
        <form id="seller-create" onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <SellerFields form={form} idPrefix="sc" />
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="seller-create" disabled={form.formState.isSubmitting}>
            {t("common.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Detail: edit form
// ---------------------------------------------------------------------------

export function SellerForm({ seller }: { seller: SellerFormValues & { id: string } }) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const { id, ...defaultValues } = seller;
  const form = useForm<SellerFormValues, unknown, SellerInput>({
    resolver: zodResolver(sellerSchema),
    defaultValues,
  });

  async function onSubmit(values: SellerInput) {
    await runAction(() => saveSellerAction(id, values), {
      success: t("common.saved"),
      setError: form.setError,
      onSuccess: () => form.reset(undefined, { keepValues: true }),
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
      <SellerFields form={form} idPrefix="se" />
      <div className="sm:col-span-2">
        <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Detail: members
// ---------------------------------------------------------------------------

export function SellerMembers({
  sellerId,
  members,
}: {
  sellerId: string;
  members: { id: string; name: string; email: string }[];
}) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(sellerMemberSchema), defaultValues: { email: "" } });

  async function onSubmit(values: { email: string }) {
    await runAction(() => addSellerMemberAction(sellerId, values), {
      success: t("sellers.memberAdded"),
      setError,
      onSuccess: () => reset(),
    });
  }

  return (
    <div className="grid gap-4">
      {members.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("sellers.noMembers")}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{m.name}</p>
                <p className="truncate text-sm text-muted-foreground">{m.email}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await runAction(() => removeSellerMemberAction(sellerId, m.id), {
                      success: t("sellers.memberRemoved"),
                    });
                  })
                }
              >
                <UserMinusIcon aria-hidden="true" />
                {t("sellers.removeMember")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-wrap items-end gap-3">
        <FormField
          id="member-email"
          label={t("sellers.memberEmail")}
          error={errors.email?.message}
          className="min-w-64 flex-1"
        >
          <Input type="email" {...fieldAria("member-email", errors.email?.message)} {...register("email")} />
        </FormField>
        <Button type="submit" variant="outline" disabled={isSubmitting}>
          {t("sellers.addMember")}
        </Button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Detail: listings
// ---------------------------------------------------------------------------

type ListingView = {
  id: string;
  productId: string;
  productName: string;
  variantName: string;
  sku: string;
  sellerSku: string | null;
  price: string;
  currency: string;
  status: (typeof LISTING_STATUSES)[number];
  stock: number;
  lowStockThreshold: number;
  lowStock: boolean;
};

export function SellerListings({
  sellerId,
  sellerActive,
  listings,
  variants,
}: {
  sellerId: string;
  sellerActive: boolean;
  listings: ListingView[];
  variants: { id: string; label: string }[];
}) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const [creating, setCreating] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid gap-4">
      {listings.length === 0 ? (
        <EmptyState description={t("sellers.noListings")} />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("sellers.variant")}</TableHead>
                <TableHead>{t("sellers.sellerSku")}</TableHead>
                <TableHead className="text-right">{t("offers.price")}</TableHead>
                <TableHead className="text-right">{t("sellers.stock")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listings.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <Link
                      href={`/admin/products/${l.productId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {l.productName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {l.variantName} · <span className="font-mono">{l.sku}</span>
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{l.sellerSku ?? t("common.none")}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(l.price, l.currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {l.stock}
                    {l.lowStock ? (
                      <Badge variant="warning" className="ml-2">
                        {t("sellers.lowStock")}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <NativeSelect
                      aria-label={`${t("common.status")}: ${l.productName}`}
                      defaultValue={l.status}
                      disabled={pending}
                      className="min-w-32"
                      onChange={(e) => {
                        const status = e.target.value;
                        startTransition(async () => {
                          await runAction(() => setListingStatusAction(l.id, status), {
                            success: t("common.saved"),
                          });
                        });
                      }}
                    >
                      {LISTING_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`sellers.listingStatuses.${s}`)}
                        </option>
                      ))}
                    </NativeSelect>
                  </TableCell>
                  <TableCell>
                    <ListingActions
                      listing={{
                        id: l.id,
                        label: `${l.productName} · ${l.variantName}`,
                        price: l.price,
                        currency: l.currency,
                        stock: l.stock,
                        lowStockThreshold: l.lowStockThreshold,
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div>
        <Button
          variant="outline"
          onClick={() => setCreating(true)}
          disabled={!sellerActive || variants.length === 0}
        >
          <PlusIcon aria-hidden="true" />
          {t("sellers.newListing")}
        </Button>
        {variants.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("sellers.noVariants")}</p>
        ) : null}
      </div>
      {creating ? (
        <ListingCreateDialog sellerId={sellerId} variants={variants} onClose={() => setCreating(false)} />
      ) : null}
    </div>
  );
}

function ListingCreateDialog({
  sellerId,
  variants,
  onClose,
}: {
  sellerId: string;
  variants: { id: string; label: string }[];
  onClose: () => void;
}) {
  const t = useTranslations("admin");
  const runAction = useServerAction();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ListingCreateFormValues, unknown, ListingCreateInput>({
    resolver: zodResolver(listingCreateSchema),
    defaultValues: { variantId: "", price: "", initialStock: 0, sellerSku: "", status: "ACTIVE" },
  });

  async function onSubmit(values: ListingCreateInput) {
    // Price travels as text; the server converts it with decimal arithmetic (no floats).
    await runAction(() => createListingAction(sellerId, values), {
      success: t("sellers.listingCreated"),
      setError,
      onSuccess: onClose,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("sellers.newListing")}</DialogTitle>
        </DialogHeader>
        <form id="listing-create" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <FormField id="l-variant" label={t("sellers.variant")} error={errors.variantId?.message}>
            <NativeSelect {...fieldAria("l-variant", errors.variantId?.message)} {...register("variantId")}>
              <option value="">{t("sellers.chooseVariant")}</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="l-price" label={t("sellers.price")} error={errors.price?.message}>
              <Input
                inputMode="decimal"
                placeholder={t("sellers.pricePlaceholder")}
                {...fieldAria("l-price", errors.price?.message)}
                {...register("price")}
              />
            </FormField>
            <FormField id="l-stock" label={t("sellers.initialStock")} error={errors.initialStock?.message}>
              <Input
                type="number"
                min={0}
                {...fieldAria("l-stock", errors.initialStock?.message)}
                {...register("initialStock")}
              />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="l-ssku" label={t("sellers.sellerSku")} error={errors.sellerSku?.message}>
              <Input
                className="font-mono"
                {...fieldAria("l-ssku", errors.sellerSku?.message)}
                {...register("sellerSku")}
              />
            </FormField>
            <FormField id="l-status" label={t("common.status")} error={errors.status?.message}>
              <NativeSelect {...fieldAria("l-status", errors.status?.message)} {...register("status")}>
                {LISTING_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`sellers.listingStatuses.${s}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="listing-create" disabled={isSubmitting}>
            {t("common.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
