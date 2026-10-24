import "server-only";
import { getTranslations } from "next-intl/server";
import { ShieldAlertIcon } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { Actor } from "@/server/auth/permissions";
import { requireUserOrRedirect } from "@/server/auth/session";
import { recordAudit } from "@/server/services/audit";

/**
 * Resolves the admin viewing an /admin page. Redirects anonymous users to /login; for signed-in
 * non-admins it records `access.denied` and returns null so the page renders <AdminAccessDenied />
 * without calling any admin service. This is a UX gate — services still enforce requireAdmin.
 *
 * Call it inside the page's own <Suspense> boundary: layouts and page segments render in parallel,
 * so a check in the layout would not stop the page from running.
 */
export async function getAdminViewer(path: string): Promise<Actor | null> {
  const user = await requireUserOrRedirect(path);
  if (user.role === "ADMIN") return { userId: user.userId, role: user.role };
  await recordAudit({ actorId: user.userId, action: "access.denied", entityType: "route", entityId: path });
  return null;
}

export async function AdminAccessDenied() {
  const t = await getTranslations("admin");
  return (
    <EmptyState
      tone="error"
      icon={<ShieldAlertIcon />}
      title={t("accessDeniedTitle")}
      description={t("accessDeniedBody")}
    />
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="grid gap-4" aria-hidden="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="mt-2 h-64 w-full rounded-xl" />
    </div>
  );
}
