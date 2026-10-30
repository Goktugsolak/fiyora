import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeftIcon, ChevronRightIcon, SearchXIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { AutoSubmitSelect } from "@/components/shop/auto-submit-select";
import { ProductGrid } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { cn } from "cn";
import type { CategorySummary } from "@/server/services/catalog";
import type { FacetAttribute, SearchResult } from "@/server/services/search";
import { SEARCH_SORTS, toSearchParams, type SearchFilters } from "@/validators/search";

type Props = {
  result: SearchResult;
  /** "/search" or "/categories/<slug>" — forms and links stay on this path. */
  basePath: string;
  title: string;
  /** Shown on /search only; on a category page the category comes from the URL path. */
  categories?: CategorySummary[];
};

/** Results + GET filter form (state lives in the URL); every value is re-validated on the server. */
export function SearchResults({ result, basePath, title, categories }: Props) {
  const t = useTranslations("shop.search");
  const { applied } = result;
  const onCategoryPage = !categories;
  // On a category page the category lives in the path, not in the query string.
  const linkFilters = (f: Partial<SearchFilters>) => {
    const params = toSearchParams(onCategoryPage ? { ...f, category: undefined } : f);
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("count", { count: result.total })}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        {/* Mobile: collapsible <details>; desktop: always-open panel. */}
        <aside className="min-w-0" aria-label={t("filtersLabel")}>
          <details className="rounded-xl border bg-card shadow-card lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold">
              <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
              {t("showFilters")}
            </summary>
            <div className="px-4 pb-4">
              <FilterForm
                result={result}
                basePath={basePath}
                categories={categories}
                linkFilters={linkFilters}
              />
            </div>
          </details>
          <div className="hidden lg:block">
            <FilterForm
              result={result}
              basePath={basePath}
              categories={categories}
              linkFilters={linkFilters}
            />
          </div>
        </aside>

        <section className="min-w-0" aria-label={t("resultsLabel")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ActiveFilters result={result} linkFilters={linkFilters} onCategoryPage={onCategoryPage} />
            <form method="get" action={basePath} className="ml-auto flex items-center gap-2">
              <HiddenFilters filters={applied} except={["sort", "page"]} omitCategory={onCategoryPage} />
              <label htmlFor="sort" className="text-sm whitespace-nowrap text-muted-foreground">
                {t("sort.label")}
              </label>
              <AutoSubmitSelect id="sort" name="sort" defaultValue={applied.sort} className="w-52">
                {SEARCH_SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(`sort.${s}`)}
                  </option>
                ))}
              </AutoSubmitSelect>
            </form>
          </div>

          <div className="mt-4">
            {result.items.length === 0 ? (
              <EmptyState
                icon={<SearchXIcon />}
                title={t("emptyTitle")}
                description={t("emptyBody")}
                action={
                  <Button variant="outline" asChild>
                    <Link href={linkFilters({ q: applied.q })}>{t("clearFilters")}</Link>
                  </Button>
                }
              />
            ) : (
              <ProductGrid products={result.items} />
            )}
          </div>

          {result.pageCount > 1 ? (
            <nav
              aria-label={t("pagination")}
              className="mt-6 flex items-center justify-between gap-3 text-sm"
            >
              <p className="text-muted-foreground">
                {t("pageOf", { page: result.page, pageCount: result.pageCount })}
              </p>
              <div className="flex gap-2">
                {result.page > 1 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={linkFilters({ ...applied, page: result.page - 1 })} rel="prev">
                      <ChevronLeftIcon aria-hidden="true" />
                      {t("previous")}
                    </Link>
                  </Button>
                ) : null}
                {result.page < result.pageCount ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={linkFilters({ ...applied, page: result.page + 1 })} rel="next">
                      {t("next")}
                      <ChevronRightIcon aria-hidden="true" />
                    </Link>
                  </Button>
                ) : null}
              </div>
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}

type Keys = keyof SearchFilters;

/** Carries the current filters into another GET form (e.g. the sort selector). */
function HiddenFilters({
  filters,
  except,
  omitCategory,
}: {
  filters: SearchFilters;
  except: Keys[];
  omitCategory: boolean;
}) {
  const rest: Partial<SearchFilters> = { ...filters };
  for (const k of except) delete rest[k];
  if (omitCategory) delete rest.category;
  return (
    <>
      {[...toSearchParams(rest).entries()].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

function FilterForm({
  result,
  basePath,
  categories,
  linkFilters,
}: Pick<Props, "result" | "basePath" | "categories"> & {
  linkFilters: (f: Partial<SearchFilters>) => string;
}) {
  const t = useTranslations("shop.filters");
  const { applied, facets } = result;
  const selected = (key: string) => applied.attributes.find((a) => a.key === key);

  return (
    <form method="get" action={basePath} className="grid gap-5 text-sm">
      {applied.q ? <input type="hidden" name="q" value={applied.q} /> : null}
      {applied.sort !== "relevance" ? <input type="hidden" name="sort" value={applied.sort} /> : null}

      {categories ? (
        <nav className="grid gap-1.5" aria-label={t("category")}>
          <p className="mb-1.5 font-semibold">{t("category")}</p>
          {/* Category is a navigation, not a form field: brand and attribute
              facets belong to one category, so they are dropped on switch. */}
          {applied.category ? <input type="hidden" name="category" value={applied.category} /> : null}
          <CategoryLink
            href={linkFilters({ ...categoryNeutral(applied), category: undefined })}
            label={t("allCategories")}
            active={!applied.category}
          />
          {categories.map((c) => (
            <CategoryLink
              key={c.slug}
              href={linkFilters({ ...categoryNeutral(applied), category: c.slug })}
              label={c.name}
              count={c.productCount}
              active={applied.category === c.slug}
            />
          ))}
        </nav>
      ) : null}

      {facets.brands.length > 0 ? (
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 font-semibold">{t("brand")}</legend>
          {facets.brands.map((b) => (
            <Choice
              key={b.slug}
              type="checkbox"
              name="brand"
              value={b.slug}
              label={b.name}
              count={b.count}
              checked={applied.brands?.includes(b.slug) ?? false}
            />
          ))}
        </fieldset>
      ) : null}

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 font-semibold">{t("price")}</legend>
        <div className="flex items-center gap-2">
          <Input
            name="min"
            inputMode="decimal"
            placeholder={t("min")}
            aria-label={t("min")}
            defaultValue={applied.minPrice ?? ""}
          />
          <span aria-hidden="true">–</span>
          <Input
            name="max"
            inputMode="decimal"
            placeholder={t("max")}
            aria-label={t("max")}
            defaultValue={applied.maxPrice ?? ""}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 font-semibold">{t("availability")}</legend>
        <Choice
          type="checkbox"
          name="stock"
          value="1"
          label={t("inStock")}
          checked={applied.inStock ?? false}
        />
        <Choice
          type="checkbox"
          name="multi"
          value="1"
          label={t("multiSeller")}
          checked={applied.multiSeller ?? false}
        />
      </fieldset>

      {facets.attributes.length > 0 ? (
        facets.attributes.map((a) => <AttributeFacet key={a.key} attr={a} selected={selected(a.key)} />)
      ) : !result.category ? (
        <p className="text-xs text-muted-foreground">{t("attributesHint")}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" className="flex-1">
          {t("apply")}
        </Button>
        <Button variant="ghost" asChild>
          <Link href={linkFilters({ q: applied.q })}>{t("clear")}</Link>
        </Button>
      </div>
    </form>
  );
}

function AttributeFacet({
  attr,
  selected,
}: {
  attr: FacetAttribute;
  selected: SearchFilters["attributes"][number] | undefined;
}) {
  const t = useTranslations("shop.filters");
  if (attr.range) {
    const range = selected?.kind === "range" ? selected : undefined;
    return (
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 font-semibold">
          {attr.label}
          {attr.unit ? ` (${attr.unit})` : ""}
        </legend>
        <div className="flex items-center gap-2">
          <Input
            name={`f.${attr.key}.min`}
            inputMode="decimal"
            placeholder={attr.range.min}
            aria-label={`${attr.label} ${t("min")}`}
            defaultValue={range?.min ?? ""}
          />
          <span aria-hidden="true">–</span>
          <Input
            name={`f.${attr.key}.max`}
            inputMode="decimal"
            placeholder={attr.range.max}
            aria-label={`${attr.label} ${t("max")}`}
            defaultValue={range?.max ?? ""}
          />
        </div>
      </fieldset>
    );
  }
  const values =
    selected?.kind === "values"
      ? selected.values
      : selected?.kind === "bool"
        ? [selected.value ? "1" : "0"]
        : [];
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 font-semibold">{attr.label}</legend>
      {attr.options.map((o) => (
        <Choice
          key={o.value}
          type={attr.dataType === "BOOLEAN" ? "radio" : "checkbox"}
          name={`f.${attr.key}`}
          value={o.value}
          label={attr.dataType === "BOOLEAN" ? (o.value === "1" ? t("yes") : t("no")) : o.label}
          count={o.count}
          checked={values.includes(o.value)}
        />
      ))}
    </fieldset>
  );
}

/** Filters that still make sense in another category (query, sort, price, availability). */
function categoryNeutral(applied: SearchFilters): Partial<SearchFilters> {
  return {
    q: applied.q,
    sort: applied.sort,
    minPrice: applied.minPrice,
    maxPrice: applied.maxPrice,
    inStock: applied.inStock,
    multiSeller: applied.multiSeller,
  };
}

function CategoryLink({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count?: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md py-0.5 hover:text-primary",
        active && "font-semibold text-primary",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-full border",
          active ? "border-primary" : "border-input",
        )}
      >
        {active ? <span className="size-2 rounded-full bg-primary" /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined ? (
        <span className="text-xs font-normal text-muted-foreground tabular-nums">{count}</span>
      ) : null}
    </Link>
  );
}

function Choice({
  type,
  name,
  value,
  label,
  count,
  checked,
}: {
  type: "checkbox" | "radio";
  name: string;
  value: string;
  label: string;
  count?: number;
  checked: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-md py-0.5 hover:text-primary">
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={checked}
        className="size-4 accent-primary"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined ? (
        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
      ) : null}
    </label>
  );
}

function ActiveFilters({
  result,
  linkFilters,
  onCategoryPage,
}: {
  result: SearchResult;
  linkFilters: (f: Partial<SearchFilters>) => string;
  onCategoryPage: boolean;
}) {
  const t = useTranslations("shop.filters");
  const { applied, facets } = result;
  const chips: { label: string; href: string }[] = [];
  const without = (patch: Partial<SearchFilters>) => linkFilters({ ...applied, ...patch, page: 1 });

  if (applied.q) chips.push({ label: t("queryChip", { q: applied.q }), href: without({ q: undefined }) });
  if (applied.category && !onCategoryPage && result.category) {
    chips.push({ label: result.category.name, href: without({ category: undefined, attributes: [] }) });
  }
  for (const slug of applied.brands ?? []) {
    const name = facets.brands.find((b) => b.slug === slug)?.name ?? slug;
    chips.push({ label: name, href: without({ brands: applied.brands?.filter((b) => b !== slug) }) });
  }
  if (applied.minPrice || applied.maxPrice) {
    const range = `${applied.minPrice ? formatMoney(applied.minPrice) : "…"} – ${applied.maxPrice ? formatMoney(applied.maxPrice) : "…"}`;
    chips.push({
      label: t("priceChip", { range }),
      href: without({ minPrice: undefined, maxPrice: undefined }),
    });
  }
  if (applied.inStock) chips.push({ label: t("stockChip"), href: without({ inStock: undefined }) });
  if (applied.multiSeller) chips.push({ label: t("multiChip"), href: without({ multiSeller: undefined }) });
  for (const a of applied.attributes) {
    const facet = facets.attributes.find((f) => f.key === a.key);
    const label = facet?.label ?? a.key;
    let value: string;
    if (a.kind === "bool") value = a.value ? t("yes") : t("no");
    else if (a.kind === "range")
      value = `${a.min ?? "…"} – ${a.max ?? "…"}${facet?.unit ? ` ${facet.unit}` : ""}`;
    else value = a.values.map((v) => facet?.options.find((o) => o.value === v)?.label ?? v).join(", ");
    chips.push({
      label: `${label}: ${value}`,
      href: without({ attributes: applied.attributes.filter((x) => x.key !== a.key) }),
    });
  }

  if (chips.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t("active")}>
      {chips.map((c) => (
        <li key={c.label}>
          <Link
            href={c.href}
            aria-label={t("remove", { label: c.label })}
            className="inline-flex items-center gap-1 rounded-full border bg-secondary px-2.5 py-1 text-xs font-medium hover:bg-secondary/70"
          >
            {c.label}
            <XIcon className="size-3" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
