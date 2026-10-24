import { Suspense } from "react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AccountShell } from "@/components/account/account-shell";
import { ProfileForm } from "@/components/account/profile-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUserOrRedirect, getActor } from "@/server/auth/session";
import { getMyProfile } from "@/server/services/user";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.profile");
  return { title: t("title") };
}

export default function ProfilePage() {
  const t = useTranslations("account.profile");
  return (
    <AccountShell title={t("title")} lead={t("lead")} active="profile">
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <ProfileContent />
      </Suspense>
    </AccountShell>
  );
}

async function ProfileContent() {
  await requireUserOrRedirect("/profile");
  const [profile, t, tRoles, format] = await Promise.all([
    getMyProfile(await getActor()),
    getTranslations("account.profile"),
    getTranslations("roles"),
    getFormatter(),
  ]);

  return (
    <div className="grid gap-6">
      <Card className="shadow-card">
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">{t("email")}</dt>
              <dd className="mt-1 font-medium break-all">{profile.email}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("role")}</dt>
              <dd className="mt-1">
                <Badge variant="secondary">{tRoles(profile.role)}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("memberSince")}</dt>
              <dd className="mt-1 font-medium">
                {format.dateTime(profile.createdAt, { dateStyle: "long" })}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-semibold">{t("editTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm defaultValues={{ name: profile.name, phone: profile.phone ?? "" }} />
        </CardContent>
      </Card>
    </div>
  );
}
