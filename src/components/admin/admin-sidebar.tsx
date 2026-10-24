"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BarChart3Icon,
  BoxesIcon,
  ClipboardListIcon,
  FolderTreeIcon,
  LayoutDashboardIcon,
  PackageIcon,
  RulerIcon,
  ScrollTextIcon,
  StoreIcon,
  TagIcon,
  TrendingUpIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = {
  key:
    | "overview"
    | "products"
    | "categories"
    | "brands"
    | "sellers"
    | "inventory"
    | "prices"
    | "orders"
    | "users"
    | "normalization"
    | "reports"
    | "auditLogs";
  href: string;
  Icon: LucideIcon;
  /** Phase in which the screen is implemented; until then the item is shown but disabled. */
  phase?: number;
};

const items: Item[] = [
  { key: "overview", href: "/admin", Icon: LayoutDashboardIcon },
  { key: "products", href: "/admin/products", Icon: PackageIcon },
  { key: "categories", href: "/admin/categories", Icon: FolderTreeIcon },
  { key: "brands", href: "/admin/brands", Icon: TagIcon },
  { key: "sellers", href: "/admin/sellers", Icon: StoreIcon },
  { key: "inventory", href: "/admin/inventory", Icon: BoxesIcon },
  { key: "prices", href: "/admin/prices", Icon: TrendingUpIcon },
  { key: "orders", href: "/admin/orders", Icon: ClipboardListIcon, phase: 6 },
  { key: "normalization", href: "/admin/normalization", Icon: RulerIcon, phase: 7 },
  { key: "users", href: "/admin/users", Icon: UsersIcon, phase: 9 },
  { key: "reports", href: "/admin/reports", Icon: BarChart3Icon, phase: 9 },
  { key: "auditLogs", href: "/admin/audit-logs", Icon: ScrollTextIcon, phase: 9 },
];

/** Highlights the current section. Reads the URL, so it must render inside <Suspense>. */
export function AdminSidebar() {
  return <SidebarLinks pathname={usePathname()} />;
}

/** Static-shell fallback: same links, no active highlight (no URL access). */
export function AdminSidebarFallback() {
  return <SidebarLinks pathname={null} />;
}

function SidebarLinks({ pathname }: { pathname: string | null }) {
  const t = useTranslations("admin.nav");

  return (
    <nav aria-label={t("label")} className="flex flex-col gap-0.5 p-3">
      {items.map(({ key, href, Icon, phase }) => {
        const active =
          pathname !== null && (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
        const className = "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium";
        if (phase) {
          // Not built yet: no dead link, just a labeled placeholder.
          return (
            <span
              key={key}
              aria-disabled="true"
              className={cn(className, "cursor-not-allowed text-sidebar-foreground/40")}
            >
              <Icon className="size-4" aria-hidden="true" />
              <span className="flex-1">{t(key)}</span>
              <span className="text-[10px] tracking-wide uppercase">{t("comingIn", { phase })}</span>
            </span>
          );
        }
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              className,
              "transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              active ? "bg-sidebar-accent text-sidebar-primary" : "text-sidebar-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
