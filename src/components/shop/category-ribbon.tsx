"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  GitCompareArrowsIcon,
  HeartIcon,
  HomeIcon,
  LaptopIcon,
  LayersIcon,
  MessagesSquareIcon,
  MonitorIcon,
  ShirtIcon,
  SmartphoneIcon,
  SparklesIcon,
  StoreIcon,
  TabletIcon,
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
};

const pill =
  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors";
const idle = "border border-border bg-background text-foreground hover:border-primary/40 hover:bg-secondary";
const active = "bg-primary text-primary-foreground";

/** Category links (real routes) plus shortcuts to filters that exist in the data model. */
export function CategoryRibbon({
  categories = [],
  className,
}: {
  categories?: RibbonCategory[];
  className?: string;
}) {
  const t = useTranslations("shop.ribbon");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("label")}
      className={cn(
        "no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto py-2.5 sm:gap-2",
        className,
      )}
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
  );
}
