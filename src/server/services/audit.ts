import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db/client";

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
