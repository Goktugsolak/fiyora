"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { SearchIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Plain GET form to /search (native submit, no client routing logic). Client-side only to pre-fill the current
 * query; `key` resets the uncontrolled input when the URL query changes.
 */
export function SearchBar({ className }: { className?: string }) {
  const t = useTranslations("shop.searchBar");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const q = pathname === "/search" ? (searchParams.get("q") ?? "") : "";

  return (
    <form
      action="/search"
      method="get"
      role="search"
      className={cn("relative flex w-full max-w-2xl items-center", className)}
    >
      <SearchIcon className="pointer-events-none absolute left-3 size-4 text-primary" aria-hidden="true" />
      <input
        key={q}
        type="search"
        name="q"
        defaultValue={q}
        maxLength={100}
        placeholder={t("placeholder")}
        aria-label={t("label")}
        className="h-10 w-full min-w-0 rounded-xl border border-input bg-background pr-16 pl-9 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-3 focus:ring-ring/30 focus:outline-none sm:pr-20"
      />
      <button
        type="submit"
        className="absolute right-1 inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("submit")}
      </button>
    </form>
  );
}
