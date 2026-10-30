import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { AdminSidebar, AdminSidebarFallback } from "@/components/admin/admin-sidebar";
import { Logo } from "@/components/brand/logo";
import { UserNav, UserNavSkeleton } from "@/components/shop/user-nav";
import { ThemeMenu } from "@/components/theme/theme-menu";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: { default: t("title"), template: `%s · ${t("title")}` }, robots: { index: false } };
}

// Admin strings are serialized to the browser only under /admin.
const ADMIN_CLIENT_NAMESPACES = [
  "nav",
  "auth",
  "account",
  "validation",
  "errors",
  "states",
  "admin",
  "priceHistory",
  "listing",
  "orderStatuses",
  "normalization",
  "roles",
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const [all, t] = await Promise.all([getMessages(), getTranslations("admin")]);
  const messages = Object.fromEntries(ADMIN_CLIENT_NAMESPACES.map((ns) => [ns, all[ns]]));

  return (
    <NextIntlClientProvider messages={messages}>
      <div className="flex min-h-dvh flex-1 flex-col bg-surface lg:flex-row">
        <aside className="border-b border-sidebar-border bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-b-0">
          <div className="flex h-16 items-center gap-2 px-5 [&_.logo-accent]:text-sidebar-primary [&_a]:text-sidebar-foreground">
            <Logo />
          </div>
          <p className="px-6 pb-2 text-xs font-semibold tracking-wider text-sidebar-foreground/60 uppercase">
            {t("brandSuffix")}
          </p>
          <Suspense fallback={<AdminSidebarFallback />}>
            <AdminSidebar />
          </Suspense>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between gap-4 border-b bg-background px-4 sm:px-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              {t("backToStore")}
            </Link>
            <div className="flex items-center gap-2">
              <ThemeMenu />
              <Suspense fallback={<UserNavSkeleton />}>
                <UserNav />
              </Suspense>
            </div>
          </header>
          <main id="main" className="flex-1 px-4 py-8 sm:px-6">
            {/* Each page owns its <Suspense> boundary and admin check (see components/admin/admin-view). */}
            <div className="mx-auto w-full max-w-6xl">{children}</div>
          </main>
        </div>
      </div>
    </NextIntlClientProvider>
  );
}
