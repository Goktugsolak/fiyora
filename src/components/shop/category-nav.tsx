import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRightIcon } from "lucide-react";
import type { CategorySummary } from "@/server/services/catalog";

/** Breadcrumb (parents) and subcategory links above a category's results (ADR-034). */
export async function CategoryNav({
  trail,
  current,
  subcategories,
}: {
  trail: { name: string; slug: string }[];
  current: { name: string };
  subcategories: CategorySummary[];
}) {
  const t = await getTranslations("shop.categoryNav");
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-4 px-4 pt-6 sm:px-6">
      <nav
        aria-label={t("breadcrumb")}
        className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-foreground">
          {t("home")}
        </Link>
        {trail.map((c) => (
          <span key={c.slug} className="contents">
            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
            <Link href={`/categories/${c.slug}`} className="hover:text-foreground">
              {c.name}
            </Link>
          </span>
        ))}
        <ChevronRightIcon className="size-3.5" aria-hidden="true" />
        <span aria-current="page" className="text-foreground">
          {current.name}
        </span>
      </nav>

      {subcategories.length > 0 ? (
        <nav aria-label={t("subcategories")}>
          <h2 className="mb-2 text-sm font-semibold">{t("subcategories")}</h2>
          <ul className="flex flex-wrap gap-2">
            {subcategories.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/categories/${c.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold transition-colors hover:border-primary/40 hover:bg-secondary"
                >
                  {c.name}
                  <span className="font-normal text-muted-foreground">
                    {t("count", { count: c.productCount })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
