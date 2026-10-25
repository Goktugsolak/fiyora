import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAuditLogs } from "@/server/services/audit";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.auditLogs");
  return { title: t("title") };
}

type SearchParams = PageProps<"/admin/audit-logs">["searchParams"];

export default function AdminAuditLogsPage({ searchParams }: PageProps<"/admin/audit-logs">) {
  const t = useTranslations("admin.auditLogs");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <AuditContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Metadata holds only ids, enums and numbers (AuditMetadata); shown as key=value pairs. */
function metadataText(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") return "";
  return Object.entries(metadata as Record<string, unknown>)
    .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

async function AuditContent({ searchParams }: { searchParams: SearchParams }) {
  const actor = await getAdminViewer("/admin/audit-logs");
  if (!actor) return <AdminAccessDenied />;
  const sp = await searchParams;
  const raw = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [page, t, tCommon, tRole, format] = await Promise.all([
    listAuditLogs(actor, raw),
    getTranslations("admin.auditLogs"),
    getTranslations("admin.common"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  const q = page.query;

  return (
    <>
      <form
        method="get"
        className="mb-4 grid gap-3 rounded-xl border bg-card p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_150px_150px_auto]"
      >
        <div className="grid gap-1.5">
          <Label htmlFor="a-action">{t("action")}</Label>
          <NativeSelect id="a-action" name="action" defaultValue={q.action ?? ""}>
            <option value="">{tCommon("all")}</option>
            {page.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-entity">{t("entity")}</Label>
          <Input
            id="a-entity"
            name="entityType"
            defaultValue={q.entityType ?? ""}
            placeholder={t("entityPlaceholder")}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-actor">{t("actor")}</Label>
          <Input id="a-actor" name="actor" defaultValue={q.actor ?? ""} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-from">{t("from")}</Label>
          <Input id="a-from" type="date" name="from" defaultValue={q.from ?? ""} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-to">{t("to")}</Label>
          <Input id="a-to" type="date" name="to" defaultValue={q.to ?? ""} />
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit">{tCommon("filter")}</Button>
          <Button variant="ghost" asChild>
            <Link href="/admin/audit-logs">{tCommon("clear")}</Link>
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
                <TableHead>{t("date")}</TableHead>
                <TableHead>{t("actor")}</TableHead>
                <TableHead>{t("action")}</TableHead>
                <TableHead>{t("entity")}</TableHead>
                <TableHead>{t("details")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((a) => (
                <TableRow key={a.id} className="align-top">
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {format.dateTime(a.createdAt, { dateStyle: "short", timeStyle: "medium" })}
                  </TableCell>
                  <TableCell className="text-sm">
                    {a.actor ? (
                      <>
                        {a.actor.name}
                        <span className="block text-xs text-muted-foreground">{tRole(a.actor.role)}</span>
                      </>
                    ) : (
                      t("system")
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{a.action}</TableCell>
                  <TableCell className="text-xs">
                    {a.entityType}
                    {a.entityId ? (
                      <span className="block font-mono text-muted-foreground">{a.entityId}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="max-w-80 font-mono text-xs break-words text-muted-foreground">
                    {metadataText(a.metadata) || "—"}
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
        basePath="/admin/audit-logs"
        searchParams={{ action: q.action, entityType: q.entityType, actor: q.actor, from: q.from, to: q.to }}
      />
    </>
  );
}
