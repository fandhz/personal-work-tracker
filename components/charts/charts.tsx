"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "next-themes";

/** Categorical slots in fixed order (validated reference palette), light & dark steps. */
const SERIES_LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const SERIES_DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

export function useSeriesColors() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark" ? SERIES_DARK : SERIES_LIGHT;
}

const axisTick = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };
const gridStroke = "hsl(var(--border))";

function ChartTooltip({ active, payload, label, unit }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      {label ? <p className="mb-1 font-medium">{label}</p> : null}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-muted-foreground">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-foreground">
            {p.value}
            {unit ?? ""}
          </span>
        </p>
      ))}
    </div>
  );
}

const legendStyle = { fontSize: 11, paddingTop: 4 };

export interface SeriesDef {
  key: string;
  label: string;
  /** index into the categorical palette, or an explicit color */
  slot?: number;
  color?: string;
}

export function BarSeriesChart<T extends Record<string, unknown>>({
  data,
  xKey,
  series,
  height = 240,
  stacked,
  unit,
  refLine,
}: {
  data: T[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  stacked?: boolean;
  unit?: string;
  refLine?: { y: number; label: string };
}) {
  const colors = useSeriesColors();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.6 }} />
        {series.length > 1 ? <Legend wrapperStyle={legendStyle} iconType="square" iconSize={8} /> : null}
        {refLine ? <ReferenceLine y={refLine.y} stroke="#ef4444" strokeDasharray="4 3" label={{ value: refLine.label, fontSize: 10, fill: "#ef4444", position: "insideTopRight" }} ifOverflow="extendDomain" /> : null}
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            fill={s.color ?? colors[s.slot ?? i]}
            stackId={stacked ? "a" : undefined}
            radius={stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]) : [4, 4, 0, 0]}
            maxBarSize={28}
            stroke="hsl(var(--card))"
            strokeWidth={stacked ? 1 : 0}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Bars colored per data point (e.g. per project/priority/status). */
export function ColoredBarChart({
  data,
  height = 220,
  unit,
  layout = "vertical",
  refLine,
  name = "Value",
}: {
  data: { label: string; value: number; color: string }[];
  height?: number;
  unit?: string;
  layout?: "vertical" | "horizontal";
  refLine?: { y: number; label: string };
  name?: string;
}) {
  const horizontal = layout === "horizontal";
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 4, right: 16, left: horizontal ? 8 : -18, bottom: 0 }}>
        <CartesianGrid horizontal={!horizontal} vertical={horizontal} stroke={gridStroke} strokeDasharray="3 3" />
        {horizontal
          ? [
              <XAxis key="x" type="number" tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />,
              <YAxis key="y" type="category" dataKey="label" tick={axisTick} tickLine={false} axisLine={false} width={120} />,
            ]
          : [
              <XAxis key="x" dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} />,
              <YAxis key="y" tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />,
            ]}
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.6 }} />
        {refLine && !horizontal ? <ReferenceLine y={refLine.y} stroke="#ef4444" strokeDasharray="4 3" label={{ value: refLine.label, fontSize: 10, fill: "#ef4444", position: "insideTopRight" }} ifOverflow="extendDomain" /> : null}
        <Bar dataKey="value" name={name} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={26}>
          {data.map((d) => (
            <Cell key={d.label} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LineSeriesChart<T extends Record<string, unknown>>({
  data,
  xKey,
  series,
  height = 240,
  unit,
  area,
  refLine,
}: {
  data: T[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  unit?: string;
  area?: boolean;
  refLine?: { y: number; label: string };
}) {
  const colors = useSeriesColors();
  const Chart = area ? AreaChart : LineChart;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Chart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ stroke: "hsl(var(--muted-foreground))", strokeDasharray: "3 3" }} />
        {series.length > 1 ? <Legend wrapperStyle={legendStyle} iconType="plainline" iconSize={12} /> : null}
        {refLine ? <ReferenceLine y={refLine.y} stroke="#ef4444" strokeDasharray="4 3" label={{ value: refLine.label, fontSize: 10, fill: "#ef4444", position: "insideTopRight" }} ifOverflow="extendDomain" /> : null}
        {series.map((s, i) => {
          const color = s.color ?? colors[s.slot ?? i];
          return area ? (
            <Area key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12} dot={false} activeDot={{ r: 4 }} animationDuration={500} />
          ) : (
            <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} animationDuration={500} />
          );
        })}
      </Chart>
    </ResponsiveContainer>
  );
}

/** Donut with a side legend that doubles as the value table. */
export function Donut({
  data,
  centerLabel,
  centerValue,
  height = 180,
}: {
  data: { label: string; value: number; color: string }[];
  centerLabel?: string;
  centerValue?: React.ReactNode;
  height?: number;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const nonZero = data.filter((d) => d.value > 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonZero.length ? nonZero : [{ label: "None", value: 1, color: "hsl(var(--muted))" }]}
              dataKey="value"
              nameKey="label"
              innerRadius="64%"
              outerRadius="100%"
              paddingAngle={nonZero.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {(nonZero.length ? nonZero : [{ label: "None", value: 1, color: "hsl(var(--muted))" }]).map((d) => (
                <Cell key={d.label} fill={d.color} />
              ))}
            </Pie>
            {nonZero.length ? <Tooltip content={<ChartTooltip />} /> : null}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold tabular-nums">{centerValue ?? total}</span>
          {centerLabel ? <span className="text-[11px] text-muted-foreground">{centerLabel}</span> : null}
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />
            <span className="truncate text-muted-foreground">{d.label}</span>
            <span className="ml-auto font-medium tabular-nums">{d.value}</span>
            <span className="w-9 text-right tabular-nums text-muted-foreground">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
