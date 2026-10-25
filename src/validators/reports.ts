import { z } from "zod";

// Report date range: inclusive calendar days in Europe/Istanbul. Defaults to the last 30 days;
// invalid input falls back to the default instead of failing the page.

export const REPORT_TIME_ZONE = "Europe/Istanbul";
export const MAX_REPORT_DAYS = 366;
export const REPORT_KINDS = ["orders", "categories", "stock", "prices", "payments"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  // Round-trip check rejects impossible dates such as 2026-02-31 (they would fail in SQL).
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });

/** Today's calendar date in Istanbul as YYYY-MM-DD. */
export function todayInIstanbul(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: REPORT_TIME_ZONE }).format(now);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type ReportRange = { from: string; to: string };

export function parseReportRange(raw: { from?: unknown; to?: unknown }, now = new Date()): ReportRange {
  const today = todayInIstanbul(now);
  const to = isoDay.safeParse(raw.to).success ? (raw.to as string) : today;
  const from = isoDay.safeParse(raw.from).success ? (raw.from as string) : addDays(to, -29);
  if (from > to) return { from: addDays(to, -29), to };
  const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (span > MAX_REPORT_DAYS) return { from: addDays(to, -(MAX_REPORT_DAYS - 1)), to };
  return { from, to };
}

export const reportKindSchema = z.enum(REPORT_KINDS);

export const USER_ROLES_FILTER = ["CUSTOMER", "SELLER", "ADMIN"] as const;

export const adminUserQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  role: z.enum(USER_ROLES_FILTER).optional().catch(undefined),
  banned: z
    .enum(["1", "0"])
    .optional()
    .catch(undefined)
    .transform((v) => (v === undefined ? undefined : v === "1")),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
});

export const banSchema = z.object({ banned: z.boolean() });

export const auditQuerySchema = z.object({
  action: z.string().trim().max(60).optional().catch(undefined),
  entityType: z.string().trim().max(40).optional().catch(undefined),
  actor: z.string().trim().max(100).optional().catch(undefined),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
});
