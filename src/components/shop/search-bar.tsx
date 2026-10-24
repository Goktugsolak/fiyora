"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { SearchIcon, SparklesIcon, TrendingUpIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const POPULAR_SEARCHES = [
  "Dizüstü Bilgisayar",
  "Novabyte Aero",
  "OLED Monitör",
  "Akıllı Telefon",
  "Lumio Book",
  "5G Destekli",
];

export function SearchBar({ className }: { className?: string }) {
  const t = useTranslations("home.search");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentQ = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(currentQ);
  const [prevQ, setPrevQ] = useState(currentQ);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  if (currentQ !== prevQ) {
    setPrevQ(currentQ);
    setQuery(currentQ);
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearch = (term: string) => {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = term.trim();
    if (trimmed) {
      params.set("q", trimmed);
    } else {
      params.delete("q");
    }

    setIsOpen(false);
    startTransition(() => {
      // If we are not on the homepage, navigate to homepage with search query
      const target = pathname === "/" ? `/?${params.toString()}` : `/?${params.toString()}`;
      router.push(target, { scroll: false });
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearch(query);
  };

  const handleClear = () => {
    setQuery("");
    handleSearch("");
  };

  return (
    <div ref={containerRef} className={cn("relative w-full max-w-2xl", className)}>
      <form onSubmit={handleSubmit} className="relative flex w-full items-center">
        <div className="pointer-events-none absolute left-3.5 flex items-center text-muted-foreground">
          <SearchIcon className="size-4.5 text-primary" aria-hidden="true" />
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setIsOpen(true)}
          placeholder={t("placeholder")}
          className="h-11 w-full rounded-xl border border-input/90 bg-background/95 pr-24 pl-10.5 text-sm shadow-xs transition-all placeholder:text-muted-foreground/75 focus:border-primary focus:bg-background focus:ring-4 focus:ring-primary/15 focus:outline-none"
          aria-label={t("placeholder")}
        />

        <div className="absolute right-1.5 flex items-center gap-1">
          {query ? (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={t("clear")}
            >
              <XIcon className="size-4" />
            </button>
          ) : null}
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          >
            {t("button")}
          </button>
        </div>
      </form>

      {/* Autocomplete / Popular Searches dropdown */}
      {isOpen && (
        <div className="absolute top-full z-50 mt-1.5 w-full overflow-hidden rounded-xl border border-border bg-popover p-3 shadow-xl backdrop-blur-md">
          <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold text-muted-foreground">
            <TrendingUpIcon className="size-3.5 text-deal" />
            <span>{t("popular")}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR_SEARCHES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setQuery(item);
                  handleSearch(item);
                }}
                className="group inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-secondary/50 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
              >
                <SparklesIcon className="size-3 text-deal transition-transform group-hover:scale-110" />
                <span>{item}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
