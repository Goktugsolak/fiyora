import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/server/auth/guard";
import type { Actor } from "@/server/auth/permissions";
import { getDb } from "@/server/db/client";
import { auditQuerySchema } from "@/validators/reports";

type DbLike = Prisma.TransactionClient | ReturnType<typeof getDb>;

/** Metadata values allowed in audit logs: ids, enums, counts. Never secrets, emails, addresses. */
export type AuditMetadata = Record<string, string | number | boolean | null>;

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: AuditMetadata;
};

/** Append-only write. Pass the transaction client when the audited change is transactional. */
export async function recordAudit(entry: AuditEntry, db: DbLike = getDb()): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    },
  });
}

const AUDIT_PAGE_SIZE = 50;

/** Admin audit log browser: filters by action prefix, entity type, actor (name/e-mail) and day. */
export async function listAuditLogs(actor: Actor | null, rawQuery: unknown) {
  await requireAdmin(actor, "audit.list");
  const query = auditQuerySchema.parse(rawQuery ?? {});
  const db = getDb();
  const day = (d: string, plus = 0) => {
    const x = new Date(`${d}T00:00:00+03:00`);
    x.setUTCDate(x.getUTCDate() + plus);
    return x;
  };
  const where = {
    ...(query.action ? { action: { startsWith: query.action } } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.actor
      ? {
          actor: {
            OR: [
              { name: { contains: query.actor, mode: "insensitive" as const } },
              { email: { contains: query.actor, mode: "insensitive" as const } },
            ],
          },
        }
      : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: day(query.from) } : {}),
            ...(query.to ? { lt: day(query.to, 1) } : {}),
          },
        }
      : {}),
  };
  const [total, items, actions] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { name: true, role: true } },
      },
    }),
    db.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
  ]);
  return {
    items,
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    query,
    actions: actions.map((a) => a.action),
  };
}
