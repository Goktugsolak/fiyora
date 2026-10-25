"use client";

import { useFormatter } from "next-intl";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/money";

type Point = { day: string; value: string | number };

/**
 * One series per chart (orders and revenue are separate charts: no dual axis). Single hue
 * (--chart-1), thin bars with rounded data ends, recessive grid, hover tooltip. The page shows the
 * same numbers in a table for screen readers.
 */
export function DailyBarChart({
  data,
  kind,
  label,
}: {
  data: Point[];
  kind: "count" | "money";
  label: string;
}) {
  const format = useFormatter();
  const rows = data.map((d) => ({ day: d.day, value: Number(d.value) }));
  const fmt = (v: number) => (kind === "money" ? formatMoney(v.toFixed(2)) : format.number(v));
  const dayLabel = (day: string) =>
    format.dateTime(new Date(`${day}T12:00:00Z`), { day: "numeric", month: "short" });

  return (
    <figure aria-label={label} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="day"
            tickFormatter={dayLabel}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            allowDecimals={kind === "money"}
            tickFormatter={(v: number) =>
              kind === "money" ? format.number(v, { notation: "compact" }) : format.number(v)
            }
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
              color: "var(--popover-foreground)",
              fontSize: 12,
            }}
            labelFormatter={(day) => dayLabel(String(day))}
            formatter={(v) => [fmt(Number(v)), label]}
          />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
