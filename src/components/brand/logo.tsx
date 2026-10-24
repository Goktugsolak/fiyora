import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

function LogoMark({ className }: { className?: string }) {
  // Two overlapping price tags: one catalog item, many seller offers.
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path
        d="M9 12.5V9.8c0-.5.4-.8.8-.8h6.4c.3 0 .5.1.7.3l5.8 5.8c.4.4.4 1 0 1.4l-6.4 6.4c-.4.4-1 .4-1.4 0L9.3 17.3a1 1 0 0 1-.3-.7v-4.1Z"
        className="fill-primary-foreground/35"
      />
      <path
        d="M11.5 15V12.3c0-.5.4-.8.8-.8h6.4c.3 0 .5.1.7.3l5.8 5.8c.4.4.4 1 0 1.4l-6.4 6.4c-.4.4-1 .4-1.4 0l-5.6-5.6a1 1 0 0 1-.3-.7V15Z"
        className="fill-primary-foreground"
      />
      <circle cx="15" cy="15" r="1.5" className="fill-deal" />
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
      <span className="text-lg font-bold tracking-tight">
        {t("name")}
        <span className="ml-1 rounded-md bg-deal px-1.5 py-0.5 align-middle text-xs font-bold text-deal-foreground">
          {t("suffix")}
        </span>
      </span>
    </Link>
  );
}
