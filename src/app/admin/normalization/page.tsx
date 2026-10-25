import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminAccessDenied, AdminPageSkeleton, getAdminViewer } from "@/components/admin/admin-view";
import { NormalizationStatusBadge } from "@/components/admin/normalization-badges";
import {
  NormalizationReviewActions,
  type CorrectionAttribute,
} from "@/components/admin/normalization-review-actions";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { isAIEnabled } from "@/server/ai";
import type { Actor } from "@/server/auth/permissions";
import { REASON_CODES, type ReasonCode } from "@/server/normalization/types";
import {
  getDictionaryStats,
  listCorrectionAttributes,
  listNormalizationResults,
} from "@/server/services/normalization";
import { NORMALIZATION_STATUSES } from "@/validators/normalization";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.normalization");
  return { title: t("title") };
}

type SearchParams = PageProps<"/admin/normalization">["searchParams"];

export default function AdminNormalizationPage({ searchParams }: PageProps<"/admin/normalization">) {
  const t = useTranslations("admin.normalization");
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("lead")} />
      <Suspense fallback={<AdminPageSkeleton />}>
        <NormalizationContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const isReason = (r: string | null): r is ReasonCode =>
  r !== null && (REASON_CODES as readonly string[]).includes(r);

async function correctionAttributesByCategory(actor: Actor, categoryIds: (string | null)[]) {
  const unique = [...new Set(categoryIds)];
  const lists = await Promise.all(unique.map((id) => listCorrectionAttributes(actor, id)));
  return new Map<string | null, CorrectionAttribute[]>(unique.map((id, i) => [id, lists[i]!]));
}

async function NormalizationContent({ searchParams }: { searchParams: SearchParams }) {
  const actor = await getAdminViewer("/admin/normalization");
  if (!actor) return <AdminAccessDenied />;
  const sp = await searchParams;
  const raw = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [page, stats, t, tStatus, tReason, tMethod, format] = await Promise.all([
    listNormalizationResults(actor, raw),
    getDictionaryStats(actor),
    getTranslations("admin.normalization"),
    getTranslations("normalization.statuses"),
    getTranslations("normalization.reasons"),
    getTranslations("normalization.methods"),
    getFormatter(),
  ]);
  const pendingView = page.query.status === "NEEDS_REVIEW";
  const aiEnabled = isAIEnabled();
  const attrs = pendingView
    ? await correctionAttributesByCategory(
        actor,
        page.items.map((i) => i.rawInput.category?.id ?? null),
      )
    : new Map<string | null, CorrectionAttribute[]>();

  return (
    <div className="grid gap-4">
      <nav aria-label={t("title")} className="flex flex-wrap gap-2">
        {NORMALIZATION_STATUSES.map((s) => (
          <Link
            key={s}
            href={s === "NEEDS_REVIEW" ? "/admin/normalization" : `/admin/normalization?status=${s}`}
            aria-current={page.query.status === s ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors hover:border-primary",
              page.query.status === s && "border-primary bg-primary/10 font-semibold text-primary",
            )}
          >
            {tStatus(s)}
            <span className="text-muted-foreground tabular-nums">{page.counts[s] ?? 0}</span>
          </Link>
        ))}
      </nav>
      <p className="text-xs text-muted-foreground">{t("dictionaryNote", { aliases: stats.aliases })}</p>

      {page.items.length === 0 ? (
        <EmptyState description={t("empty")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("rawInput")}</TableHead>
                <TableHead>{t("product")}</TableHead>
                <TableHead>{t("suggestion")}</TableHead>
                <TableHead>{t("reason")}</TableHead>
                <TableHead className="text-right">{t("confidence")}</TableHead>
                <TableHead>
                  {pendingView ? <span className="sr-only">{t("approve")}</span> : t("reviewed")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((r) => {
                const variant = r.rawInput.variant;
                return (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="max-w-64">
                      <p className="font-mono text-xs break-words">
                        <span className="text-muted-foreground">{r.rawInput.rawName || t("noName")}: </span>
                        {r.rawInput.rawValue}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t(`sources.${r.rawInput.source}`)} ·{" "}
                        {format.dateTime(r.createdAt, { dateStyle: "short" })}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {variant ? (
                        <Link
                          href={`/admin/products/${variant.product.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {variant.product.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                      {variant ? (
                        <p className="text-xs text-muted-foreground">
                          {variant.name} · <span className="font-mono">{variant.sku}</span>
                        </p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">{r.rawInput.category?.name}</p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {r.attribute ? <p className="font-medium">{r.attribute.label}</p> : null}
                      {r.displayValue ? (
                        <p>{r.displayValue}</p>
                      ) : (
                        <p className="text-muted-foreground">{t("noSuggestion")}</p>
                      )}
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {tMethod(r.method)} · <span className="font-mono">{r.ruleId}</span>
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {isReason(r.reasonCode) ? tReason(r.reasonCode) : (r.reasonCode ?? "—")}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {Math.round(r.confidence * 100)}%
                    </TableCell>
                    <TableCell>
                      {pendingView ? (
                        <NormalizationReviewActions
                          resultId={r.id}
                          canApprove={!!r.attribute && !!r.displayValue}
                          attributes={attrs.get(r.rawInput.category?.id ?? null) ?? []}
                          suggestedAttributeId={r.attribute?.id ?? null}
                          aiEnabled={aiEnabled}
                        />
                      ) : (
                        <div className="grid gap-1 text-xs">
                          <NormalizationStatusBadge status={r.status} />
                          {r.reviewedBy && r.reviewedAt ? (
                            <span className="text-muted-foreground">
                              {t("by", {
                                name: r.reviewedBy.name,
                                date: format.dateTime(r.reviewedAt, {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                }),
                              })}
                            </span>
                          ) : null}
                          {r.reviewNote ? (
                            <span className="text-muted-foreground">{r.reviewNote}</span>
                          ) : null}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <Pagination
        page={page.page}
        pageCount={page.pageCount}
        total={page.total}
        basePath="/admin/normalization"
        searchParams={{ status: page.query.status === "NEEDS_REVIEW" ? undefined : page.query.status }}
      />
    </div>
  );
}
