import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ShoppingCartIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getActor, getCurrentUser } from "@/server/auth/session";
import { getMyCartCount } from "@/server/services/cart";
import { UserMenu } from "./user-menu";

export async function UserNav() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("nav")]);

  if (!user) {
    return (
      <nav aria-label={t("account")} className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/login">{t("login")}</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/register">{t("register")}</Link>
        </Button>
      </nav>
    );
  }

  // Only display data crosses to the client; the role here just toggles links; the pages re-check.
  return (
    <UserMenu
      name={user.name}
      email={user.email}
      isAdmin={user.role === "ADMIN"}
      isSeller={user.role === "SELLER"}
    />
  );
}

export function UserNavSkeleton() {
  return <Skeleton className="h-8 w-36 rounded-md" aria-hidden="true" />;
}

/** Cart link with the number of units; signed-out visitors are sent to /login by proxy.ts. */
export async function CartNav() {
  const [actor, t] = await Promise.all([getActor(), getTranslations("nav")]);
  let count = 0;
  try {
    count = await getMyCartCount(actor);
  } catch {
    // The header must render even when the database is down.
  }
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link href="/cart" aria-label={t("cartCount", { count })} className="relative">
        <ShoppingCartIcon aria-hidden="true" />
        <span className="hidden sm:inline">{t("cart")}</span>
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground tabular-nums"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
