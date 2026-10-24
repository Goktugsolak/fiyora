import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/server/auth/session";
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
