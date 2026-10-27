"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AppWindowIcon,
  BriefcaseIcon,
  CableIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircuitBoardIcon,
  CpuIcon,
  Gamepad2Icon,
  GitCompareArrowsIcon,
  HeadphonesIcon,
  HeartIcon,
  HomeIcon,
  KeyboardIcon,
  LaptopIcon,
  LayersIcon,
  MessagesSquareIcon,
  MonitorIcon,
  MouseIcon,
  PcCaseIcon,
  PlugZapIcon,
  PrinterIcon,
  RouterIcon,
  ShirtIcon,
  SmartphoneIcon,
  SparklesIcon,
  StoreIcon,
  TabletIcon,
  TabletSmartphoneIcon,
  WebcamIcon,
  WrenchIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type RibbonCategory = { id: string; name: string; slug: string; productCount?: number };

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "dizustu-bilgisayar": LaptopIcon,
  "akilli-telefon": SmartphoneIcon,
  tablet: TabletIcon,
  monitor: MonitorIcon,
  "kisisel-bakim": SparklesIcon,
  "giyim-moda": ShirtIcon,
  "kozmetik-makyaj": HeartIcon,
  "ev-bakim-temizlik": HomeIcon,
  "bilgisayar-bilesenleri": CpuIcon,
  "hazir-bilgisayar": PcCaseIcon,
  klavye: KeyboardIcon,
  "mouse-aksesuar": MouseIcon,
  "kulaklik-ses": HeadphonesIcon,
  "yayinci-ekipmanlari": WebcamIcon,
  "gaming-ekipmanlari": Gamepad2Icon,
  "ag-ekipmanlari": RouterIcon,
  "kablo-baglanti": CableIcon,
  "guc-sarj": PlugZapIcon,
  "laptop-aksesuar": BriefcaseIcon,
  "yazici-ofis": PrinterIcon,
  "tablet-mobil-aksesuar": TabletSmartphoneIcon,
  "yazilim-dijital": AppWindowIcon,
  "elektronik-gelistirme": CircuitBoardIcon,
  "tamir-bakim": WrenchIcon,
};

const pill =
  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors";
const idle = "border border-border bg-background text-foreground hover:border-primary/40 hover:bg-secondary";
const active = "bg-primary text-primary-foreground";

/**
 * Category links (real routes) plus shortcuts to filters that exist in the data model. When the row
 * overflows, a button on the right scrolls to the hidden items; at the far right it moves to the
 * left edge and scrolls back to the start.
 */
export function CategoryRibbon({
  categories = [],
  className,
}: {
  categories?: RibbonCategory[];
  className?: string;
}) {
  const t = useTranslations("shop.ribbon");
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [edge, setEdge] = useState<"none" | "more" | "end">("none");

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const update = () => {
      const overflow = nav.scrollWidth - nav.clientWidth;
      if (overflow <= 1) setEdge("none");
      else setEdge(nav.scrollLeft >= overflow - 1 ? "end" : "more");
    };
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    nav.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      nav.removeEventListener("scroll", update);
    };
  }, []);

  const scroll = () => {
    const nav = navRef.current;
    if (!nav) return;
    if (edge === "end") nav.scrollTo({ left: 0, behavior: "smooth" });
    else nav.scrollBy({ left: nav.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div className={cn("relative", className)}>
      <nav
        ref={navRef}
        aria-label={t("label")}
        className="no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto scroll-smooth py-2.5 sm:gap-2"
      >
        <Link href="/search" className={cn(pill, pathname === "/search" ? active : idle)}>
          <LayersIcon className="size-3.5" aria-hidden="true" />
          {t("all")}
        </Link>
        {categories.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.slug] ?? SparklesIcon;
          const href = `/categories/${cat.slug}`;
          const isActive = pathname === href;
          return (
            <Link
              key={cat.id}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(pill, isActive ? active : idle)}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {cat.name}
            </Link>
          );
        })}
        <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
        <Link href="/search?multi=1&sort=offers" className={cn(pill, idle)}>
          <StoreIcon className="size-3.5 text-primary" aria-hidden="true" />
          {t("multiSeller")}
        </Link>
        <Link href="/compare" className={cn(pill, pathname === "/compare" ? active : idle)}>
          <GitCompareArrowsIcon className="size-3.5" aria-hidden="true" />
          {t("compare")}
        </Link>
        <Link href="/assistant" className={cn(pill, pathname === "/assistant" ? active : idle)}>
          <MessagesSquareIcon className="size-3.5" aria-hidden="true" />
          {t("assistant")}
        </Link>
      </nav>
      {edge !== "none" ? (
        <div
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center from-background from-55% to-transparent",
            edge === "end" ? "left-0 bg-linear-to-r pr-8" : "right-0 bg-linear-to-l pl-8",
          )}
        >
          <button
            type="button"
            onClick={scroll}
            aria-label={edge === "end" ? t("scrollStart") : t("scrollMore")}
            title={edge === "end" ? t("scrollStart") : t("scrollMore")}
            className="pointer-events-auto inline-flex size-8 items-center justify-center rounded-full border bg-background text-foreground shadow-card transition-colors hover:border-primary/40 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {edge === "end" ? (
              <ChevronLeftIcon className="size-4" aria-hidden="true" />
            ) : (
              <ChevronRightIcon className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      ) : null}
    </div>
  );
}
