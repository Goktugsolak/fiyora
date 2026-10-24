import type * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { MapPinIcon, UserIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { key: "profile", href: "/profile", Icon: UserIcon },
  { key: "addresses", href: "/addresses", Icon: MapPinIcon },
] as const;

type AccountShellProps = {
  title: string;
  lead?: string;
  active: (typeof items)[number]["key"];
  actions?: React.ReactNode;
  children: React.ReactNode;
};

/** Static frame (prerendered) around account content that streams in behind Suspense. */
export function AccountShell({ title, lead, active, actions, children }: AccountShellProps) {
  const t = useTranslations("nav");
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[200px_1fr]">
      <nav aria-label={t("account")} className="md:pt-1">
        <ul className="flex gap-2 md:flex-col">
          {items.map(({ key, href, Icon }) => (
            <li key={key}>
              <Link
                href={href}
                aria-current={active === key ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-accent",
                  active === key ? "bg-secondary text-secondary-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {t(key)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-labelledby="account-title">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 id="account-title" className="text-2xl font-bold tracking-tight">
              {title}
            </h1>
            {lead ? <p className="mt-1 text-sm text-muted-foreground">{lead}</p> : null}
          </div>
          {actions}
        </div>
        {children}
      </section>
    </div>
  );
}
