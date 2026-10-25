import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SparklesIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { toSearchFilters, understandQuery } from "@/server/services/query-understanding";
import { toSearchParams, type SearchFilters } from "@/validators/search";

/**
 * "Did you mean these filters?" for a plain text search ("16 gb ram laptop" → category + RAM).
 * Shown only when the query was read into structured filters; it links to them instead of
 * silently changing the results.
 */
export async function QuerySuggestion({ filters }: { filters: SearchFilters }) {
  if (!filters.q || filters.category || filters.attributes.length || filters.minPrice || filters.maxPrice)
    return null;
  const [{ parsed, source }, t, tSort] = await Promise.all([
    understandQuery(filters.q).catch(() => ({ parsed: null, source: "rules" as const })),
    getTranslations("shop.querySuggestion"),
    getTranslations("shop.search.sort"),
  ]);
  if (!parsed) return null;
  const structured = parsed.understood.filter((u) => u.kind !== "text");
  if (structured.length === 0) return null;

  const href = `/search?${toSearchParams(toSearchFilters(parsed)).toString()}`;
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
        <SparklesIcon className="size-4 text-primary" aria-hidden="true" />
        <span className="font-medium">{t(source === "ai" ? "titleAi" : "titleRules")}</span>
        <ul className="flex flex-wrap gap-1.5">
          {parsed.understood.map((u, i) => (
            <li key={i}>
              <Badge variant="outline">
                {u.kind === "category" || u.kind === "brand"
                  ? u.label
                  : u.kind === "price"
                    ? [
                        u.min ? t("min", { price: formatMoney(u.min) }) : "",
                        u.max ? t("max", { price: formatMoney(u.max) }) : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : u.kind === "attribute"
                      ? `${u.label}: ${u.display}`
                      : u.kind === "sort"
                        ? tSort(u.sort)
                        : t("text", { text: u.text })}
              </Badge>
            </li>
          ))}
        </ul>
        <Button size="sm" asChild className="ml-auto">
          <Link href={href}>{t("apply")}</Link>
        </Button>
      </div>
    </div>
  );
}
