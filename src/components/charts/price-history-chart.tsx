"use client";

import type * as React from "react";
import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { NativeSelect } from "@/components/ui/native-select";
import { formatMoney } from "@/lib/money";
import {
  PRICE_RANGES,
  hasEnoughHistory,
  seriesStats,
  sliceSeries,
  type PricePoint,
  type PriceRange,
} from "@/lib/price-series";
import { cn } from "@/lib/utils";

export type PriceHistorySeries = {
  variantId: string;
  variantName: string;
  currency: string;
  points: PricePoint[];
  activeOffers: number;
};

type ChartDatum = { t: number; price: number; raw: string };

/**
 * Lowest-offer price over time for one variant at a time. Single series → no legend box; the title
 * says what is plotted. Built only from recorded changes (see lib/price-series).
 */
export function PriceHistoryChart({
  series,
  showDemoNote = false,
}: {
  series: PriceHistorySeries[];
  showDemoNote?: boolean;
}) {
  const t = useTranslations("priceHistory");
  const format = useFormatter();
  const [variantId, setVariantId] = useState(series[0]?.variantId ?? "");
  const [range, setRange] = useState<PriceRange>(90);
  // Fixed per mount so the window does not drift between renders.
  const [now] = useState(() => new Date());

  const current = series.find((s) => s.variantId === variantId) ?? series[0];
  const windowed = useMemo(
    () => (current ? sliceSeries(current.points, range, now) : []),
    [current, range, now],
  );
  const stats = seriesStats(windowed);
  const enough = hasEnoughHistory(windowed);

  // Extend the last recorded price to "now" so the step reads as "still in force"; no new value.
  const data: ChartDatum[] = useMemo(() => {
    const rows = windowed.map((p) => ({ t: Date.parse(p.at), price: Number(p.price), raw: p.price }));
    const last = rows.at(-1);
    if (last && last.t < now.getTime()) rows.push({ ...last, t: now.getTime() });
    return rows;
  }, [windowed, now]);

  if (!current) return null;
  const currency = current.currency;
  const rangeLabel = t(`ranges.${range}`);
  const dateShort = (ms: number) => format.dateTime(new Date(ms), { day: "numeric", month: "short" });
  const dateLong = (ms: number) => format.dateTime(new Date(ms), { dateStyle: "medium" });

  return (
    <div className="grid gap-4">
      {/* Filters: one row above the chart. */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        {series.length > 1 ? (
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{t("variant")}</span>
            <NativeSelect
              value={current.variantId}
              onChange={(e) => setVariantId(e.target.value)}
              className="min-w-56"
            >
              {series.map((s) => (
                <option key={s.variantId} value={s.variantId}>
                  {s.variantName}
                </option>
              ))}
            </NativeSelect>
          </label>
        ) : (
          <span />
        )}
        <div
          role="radiogroup"
          aria-label={t("range")}
          className="inline-flex rounded-lg border bg-surface p-0.5"
        >
          {PRICE_RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={range === r}
              onClick={() => setRange(r)}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                range === r
                  ? "bg-card text-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`ranges.${r}`)}
            </button>
          ))}
        </div>
      </div>

      {current.activeOffers === 0 ? (
        <Notice>{t("noOffers")}</Notice>
      ) : !stats ? (
        <Notice>{t("noData")}</Notice>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label={t("min")} value={formatMoney(stats.min, currency)} />
            <StatTile label={t("max")} value={formatMoney(stats.max, currency)} />
            <StatTile label={t("last")} value={formatMoney(stats.last, currency)} />
            <StatTile
              label={t("change")}
              hint={t("changeHint")}
              value={
                stats.changePct === null
                  ? "—"
                  : `${Number(stats.changePct) > 0 ? "+" : ""}${stats.changePct.replace(".", ",")}%`
              }
              trend={stats.changePct === null ? 0 : Math.sign(Number(stats.changePct))}
            />
          </dl>

          {enough ? (
            <figure className="grid gap-2">
              <div
                role="img"
                aria-label={t("chartLabel", { variant: current.variantName, range: rangeLabel })}
                className="h-60 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
                    <XAxis
                      dataKey="t"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={dateShort}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                      tickLine={false}
                      axisLine={{ stroke: "var(--border)" }}
                      minTickGap={32}
                    />
                    <YAxis
                      dataKey="price"
                      domain={["auto", "auto"]}
                      width={64}
                      tickFormatter={(v: number) =>
                        format.number(v, { notation: "compact", maximumFractionDigits: 1 })
                      }
                      tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
                      content={({ active, payload }) => {
                        const d = payload?.[0]?.payload as ChartDatum | undefined;
                        if (!active || !d) return null;
                        return (
                          <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-raised">
                            <p className="flex items-center gap-2 font-semibold tabular-nums">
                              <span
                                aria-hidden="true"
                                className="inline-block h-0.5 w-3 rounded bg-chart-1"
                              />
                              {formatMoney(d.raw, currency)}
                            </p>
                            <p className="text-muted-foreground">{dateLong(d.t)}</p>
                          </div>
                        );
                      }}
                    />
                    <Line
                      type="stepAfter"
                      dataKey="price"
                      stroke="var(--chart-1)"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      dot={false}
                      activeDot={{ r: 5, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <figcaption className="text-xs text-muted-foreground">
                {t("source")}
                {showDemoNote ? ` ${t("demoNote")}` : ""}
              </figcaption>
            </figure>
          ) : (
            <Notice>{t("notEnough", { price: formatMoney(stats.last, currency) })}</Notice>
          )}

          {/* Table view: every value reachable without the chart (accessibility, print). */}
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              {t("tableToggle")}
            </summary>
            <div className="mt-2 max-h-64 overflow-auto rounded-lg border">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-surface">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {t("date")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      {t("price")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {windowed.map((p) => (
                    <tr key={p.at} className="border-t">
                      <td className="px-3 py-1.5">{dateLong(Date.parse(p.at))}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {formatMoney(p.price, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  hint,
  trend,
}: {
  label: string;
  value: string;
  hint?: string;
  trend?: number;
}) {
  const Icon =
    trend === undefined ? null : trend < 0 ? ArrowDownRightIcon : trend > 0 ? ArrowUpRightIcon : MinusIcon;
  return (
    <div className="rounded-lg border bg-surface px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      {/* A <dl> group may only hold <dt>/<dd>, so the hint lives inside the <dd>. */}
      <dd className="mt-0.5">
        <span className="flex items-center gap-1 text-lg font-semibold tabular-nums">
          {Icon ? (
            // Icon carries the direction (with color as a secondary cue); the text stays in text ink.
            <Icon
              aria-hidden="true"
              className={cn(
                "size-4",
                trend! < 0 ? "text-price-down" : trend! > 0 ? "text-price-up" : "text-muted-foreground",
              )}
            />
          ) : null}
          {value}
        </span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </dd>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed bg-surface px-4 py-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
