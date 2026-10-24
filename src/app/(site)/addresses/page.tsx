import { Suspense } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/account/account-shell";
import { AddressManager } from "@/components/account/address-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { getActor, requireUserOrRedirect } from "@/server/auth/session";
import { listMyAddresses } from "@/server/services/address";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.addresses");
  return { title: t("title") };
}

export default function AddressesPage() {
  const t = useTranslations("account.addresses");
  return (
    <AccountShell title={t("title")} lead={t("lead")} active="addresses">
      <Suspense fallback={<AddressesSkeleton />}>
        <AddressesContent />
      </Suspense>
    </AccountShell>
  );
}

async function AddressesContent() {
  await requireUserOrRedirect("/addresses");
  const addresses = await listMyAddresses(await getActor());
  return <AddressManager addresses={addresses} />;
}

function AddressesSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
