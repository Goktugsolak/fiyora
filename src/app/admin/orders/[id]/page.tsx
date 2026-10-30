import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, PackageXIcon } from "lucide-react";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { OrderStatusForm } from "@/components/admin/order-status-form";
import { AdminPageHeader } from "@/components/admin/page-header";
import { OrderDetailView } from "@/components/orders/order-detail";
import { EmptyState } from "@/components/ui/empty-state";
import { NotFoundError } from "@/server/errors";
import { getOrderAdmin } from "@/server/services/order";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.orders");
  return { title: t("title") };
}

type Params = PageProps<"/admin/orders/[id]">["params"];

export default function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  const t = useTranslations("admin.orders");
  return (
    <>
      <Link
        href="/admin/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <Suspense fallback={<AdminPageSkeleton />}>
        <OrderContent params={params} />
      </Suspense>
    </>
  );
}

async function OrderContent({ params }: { params: Params }) {
  const actor = await getAdminViewer("/admin/orders");
  if (!actor) return <AdminAccessDenied />;
  const [{ id }, t, tCommon] = await Promise.all([
    params,
    getTranslations("admin.orders"),
    getTranslations("admin.common"),
  ]);

  let order: Awaited<ReturnType<typeof getOrderAdmin>>;
  try {
    order = await getOrderAdmin(actor, id);
  } catch (error) {
    // The response is already streaming, so show an explicit state instead of notFound().
    if (error instanceof NotFoundError) {
      return <EmptyState tone="error" icon={<PackageXIcon />} description={tCommon("empty")} />;
    }
    throw error;
  }

  return (
    <>
      <AdminPageHeader title={t("detailTitle", { orderNumber: order.orderNumber })} />
      <OrderDetailView
        order={order}
        linkProducts={false}
        aside={
          <>
            <section className="rounded-xl border bg-card p-4 text-sm shadow-card">
              <h2 className="font-semibold">{t("customerTitle")}</h2>
              <p className="mt-2 font-medium">{order.user.name}</p>
              {/* A guest's account e-mail is a placeholder; the contact e-mail is the real one (ADR-036). */}
              <p className="text-muted-foreground">{order.contactEmail ?? order.user.email}</p>
            </section>
            <section className="rounded-xl border bg-card p-4 shadow-card">
              <h2 className="mb-3 font-semibold">{t("changeStatus")}</h2>
              <OrderStatusForm orderId={order.id} status={order.status} />
            </section>
          </>
        }
      />
    </>
  );
}
