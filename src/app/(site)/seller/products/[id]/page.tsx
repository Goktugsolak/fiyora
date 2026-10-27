import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, ShieldAlertIcon } from "lucide-react";
import { SellerImageManager } from "@/components/seller/seller-image-manager";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getActor, requireUserOrRedirect } from "@/server/auth/session";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { getMyProductImages } from "@/server/services/seller-images";

type Props = PageProps<"/seller/products/[id]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sellerPanel.images");
  return { title: t("title"), robots: { index: false } };
}

export default function SellerProductImagesPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { id } = await params;
  await requireUserOrRedirect(`/seller/products/${id}`);
  const t = await getTranslations("sellerPanel.images");

  let product: Awaited<ReturnType<typeof getMyProductImages>>;
  try {
    product = await getMyProductImages(await getActor(), id);
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) {
      return (
        <EmptyState
          tone="error"
          icon={<ShieldAlertIcon />}
          description={t(error instanceof ForbiddenError ? "notSeller" : "notFound")}
        />
      );
    }
    throw error;
  }

  return (
    <>
      <Link
        href="/seller"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">{product.name}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("lead")}{" "}
        {product.published ? (
          <Link
            href={`/products/${product.slug}`}
            className="text-primary underline-offset-4 hover:underline"
          >
            {t("viewProduct")}
          </Link>
        ) : null}
      </p>
      <div className="mt-6">
        <SellerImageManager productId={product.id} images={product.images} limits={product.limits} />
      </div>
    </>
  );
}
