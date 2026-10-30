import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { OrderDetailView } from "@/components/orders/order-detail";
import { Skeleton } from "@/components/ui/skeleton";
import { getActor, requireUserOrRedirect } from "@/server/auth/session";
import { NotFoundError } from "@/server/errors";
import { getMyOrder, type OrderDetail } from "@/server/services/order";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop.orders");
  return { title: t("title"), robots: { index: false } };
}

type Props = PageProps<"/orders/[id]">;

export default function OrderPage({ params }: Props) {
  const t = useTranslations("shop.orders");
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <Link
        href="/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <OrderContent params={params} />
      </Suspense>
    </div>
  );
}

async function OrderContent({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const user = await requireUserOrRedirect(`/orders/${id}`, { allowGuest: true });
  const t = await getTranslations("shop.orders");

  let order: OrderDetail;
  try {
    order = await getMyOrder(await getActor(), id);
  } catch (error) {
    // Someone else's order looks exactly like a missing one (SECURITY.md S1).
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold tracking-tight">
        {t("detailTitle", { orderNumber: order.orderNumber })}
      </h1>
      {user.isGuest ? (
        <FormAlert tone="info" className="mb-4">
          <p className="font-semibold">{t("guestNoticeTitle")}</p>
          <p>{t("guestNotice")}</p>
          {order.contactEmail ? <p>{t("contactEmail", { email: order.contactEmail })}</p> : null}
          <Link
            href={`/register?next=${encodeURIComponent(`/orders/${order.id}`)}`}
            className="mt-1 inline-block font-medium text-primary hover:underline"
          >
            {t("guestRegister")}
          </Link>
        </FormAlert>
      ) : null}
      <OrderDetailView order={order} linkProducts />
    </>
  );
}
