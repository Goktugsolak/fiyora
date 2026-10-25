import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { UserControls } from "@/components/admin/user-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listUsersAdmin } from "@/server/services/user";
import { USER_ROLES_FILTER } from "@/validators/reports";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("title") };
}

type SearchParams = PageProps<"/admin/users">["searchParams"];

export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const t = useTranslations("admin.users");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function UsersContent({ searchParams }: { searchParams: SearchParams }) {
  const actor = await getAdminViewer("/admin/users");
  if (!actor) return <AdminAccessDenied />;
  const sp = await searchParams;
  const raw = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [page, t, tCommon, tRole, format] = await Promise.all([
    listUsersAdmin(actor, raw),
    getTranslations("admin.users"),
    getTranslations("admin.common"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  const bannedParam = page.query.banned === undefined ? "" : page.query.banned ? "1" : "0";

  return (
    <>
      <form
        method="get"
        className="mb-4 grid gap-3 rounded-xl border bg-card p-4 shadow-card sm:grid-cols-[1fr_180px_180px_auto]"
      >
        <div className="grid gap-1.5">
          <Label htmlFor="u-q">{tCommon("search")}</Label>
          <Input id="u-q" name="q" defaultValue={page.query.q ?? ""} placeholder={t("searchPlaceholder")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="u-role">{t("role")}</Label>
          <NativeSelect id="u-role" name="role" defaultValue={page.query.role ?? ""}>
            <option value="">{tCommon("all")}</option>
            {USER_ROLES_FILTER.map((r) => (
              <option key={r} value={r}>
                {tRole(r)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="u-banned">{tCommon("status")}</Label>
          <NativeSelect id="u-banned" name="banned" defaultValue={bannedParam}>
            <option value="">{tCommon("all")}</option>
            <option value="0">{t("active")}</option>
            <option value="1">{t("blocked")}</option>
          </NativeSelect>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit">{tCommon("filter")}</Button>
          <Button variant="ghost" asChild>
            <Link href="/admin/users">{tCommon("clear")}</Link>
          </Button>
        </div>
      </form>

      {page.items.length === 0 ? (
        <EmptyState description={tCommon("empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("user")}</TableHead>
                <TableHead>{t("role")}</TableHead>
                <TableHead className="text-right">{t("orders")}</TableHead>
                <TableHead>{t("joined")}</TableHead>
                <TableHead>{tCommon("status")}</TableHead>
                <TableHead>
                  <span className="sr-only">{tCommon("actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    {tRole(u.role)}
                    {u.seller ? (
                      <Link
                        href={`/admin/sellers/${u.seller.id}`}
                        className="block text-xs text-primary hover:underline"
                      >
                        {u.seller.name}
                      </Link>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{u._count.orders}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {format.dateTime(u.createdAt, { dateStyle: "short" })}
                  </TableCell>
                  <TableCell>
                    {u.banned ? (
                      <Badge variant="destructive">{t("blocked")}</Badge>
                    ) : (
                      <Badge variant="success">{t("active")}</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <UserControls
                      userId={u.id}
                      role={u.role}
                      banned={u.banned}
                      isSelf={u.id === actor.userId}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Pagination
        page={page.page}
        pageCount={page.pageCount}
        total={page.total}
        basePath="/admin/users"
        searchParams={{ q: page.query.q, role: page.query.role, banned: bannedParam || undefined }}
      />
    </>
  );
}
