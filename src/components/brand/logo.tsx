import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Fiyora mark (ADR-032): a rising and a falling price line cross; the spark marks the best offer.
 * Colors are theme tokens, so the mark follows light/dark mode and the color palettes.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      {/* Rising price (faded) */}
      <path
        d="M6.5 22.5C11 21.5 13.5 12.5 25.5 9.5"
        fill="none"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="stroke-primary-foreground/45"
      />
      {/* Falling price (the deal) */}
      <path
        d="M6.5 9.5C12.5 10.5 16.5 21 25.5 22.5"
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        className="stroke-primary-foreground"
      />
      <circle cx="25.5" cy="22.5" r="1.9" className="fill-primary-foreground" />
      {/* Spark at the crossing */}
      <path
        d="M15.7 9.6c.5 3.8 1.7 5 5.5 5.6-3.8.5-5 1.7-5.5 5.5-.5-3.8-1.7-5-5.5-5.5 3.8-.6 5-1.8 5.5-5.6Z"
        strokeWidth="1.6"
        strokeLinejoin="round"
        paintOrder="stroke"
        className="fill-deal stroke-primary"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  const t = useTranslations("brand");
  return (
    <Link
      href="/"
      aria-label={t("homeLink")}
      className={cn(
        "inline-flex items-center gap-2 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <LogoMark />
      <span className="text-xl leading-none font-extrabold tracking-tight">
        {t("namePrefix")}
        <span className="logo-accent text-primary">{t("nameSuffix")}</span>
      </span>
    </Link>
  );
}
