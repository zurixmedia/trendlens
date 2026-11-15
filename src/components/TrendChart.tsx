"use client";

/**
 * TrendChart.tsx
 * Annual temperature time-series chart for one location.
 * Uses Recharts with real data only.
 */

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import type { TrendAnalysis } from "@/lib/analysis";

interface TrendChartProps {
  locationName: string;
  trend: TrendAnalysis;
  color: string;
}

export default function TrendChart({ locationName, trend, color }: TrendChartProps) {
  const { annualSeries, olsResult, overallMean } = trend;

  if (annualSeries.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-slate-400 text-sm">
        No annual data available
      </div>
    );
  }

  // Build chart data: include OLS fitted line
  const chartData = annualSeries.map((r) => {
    const fitted =
      olsResult !== null
        ? olsResult.intercept + olsResult.slope * r.year
        : undefined;
    return {
      year: r.year,
      observed: parseFloat(r.calculatedMean.toFixed(3)),
      fitted: fitted !== undefined ? parseFloat(fitted.toFixed(3)) : undefined,
    };
  });

  return (
    <div>
      <p className="text-xs text-slate-400 mb-3">
        {locationName} · Annual mean T2M (°C) · {trend.startYear}–{trend.endYear} · n={trend.n}
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" strokeOpacity={0.5} />
          <XAxis
            dataKey="year"
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "#1e3a5f" }}
          />
          <YAxis
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "#1e3a5f" }}
            tickFormatter={(v: number) => v.toFixed(1)}
            domain={["auto", "auto"]}
            label={{
              value: "°C",
              angle: -90,
              position: "insideLeft",
              fill: "#64748b",
              fontSize: 11,
              dx: 10,
            }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0f1f38",
              border: "1px solid #1e3a5f",
              borderRadius: "4px",
              color: "#e2e8f0",
              fontSize: 12,
            }}
            formatter={(value, name) => [
              typeof value === "number" ? `${value.toFixed(3)} °C` : String(value),
              name === "observed" ? "Observed mean" : "OLS trend",
            ]}
            labelFormatter={(label) => `Year: ${label}`}
          />
          {/* Mean reference line */}
          {isFinite(overallMean) && (
            <ReferenceLine
              y={overallMean}
              stroke="#475569"
              strokeDasharray="6 3"
              strokeWidth={1}
            />
          )}
          {/* Observed annual means */}
          <Line
            type="monotone"
            dataKey="observed"
            stroke={color}
            strokeWidth={1.5}
            dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 4 }}
            name="observed"
          />
          {/* OLS fitted trend */}
          {olsResult && (
            <Line
              type="monotone"
              dataKey="fitted"
              stroke="#94a3b8"
              strokeWidth={1.5}
              strokeDasharray="6 3"
              dot={false}
              name="fitted"
            />
          )}
        </LineChart>
      </ResponsiveContainer>
      <p className="text-[10px] text-slate-500 mt-1">
        Dashed line = OLS linear trend · Horizontal dash = period mean ({isFinite(overallMean) ? overallMean.toFixed(2) : "—"} °C)
      </p>
    </div>
  );
}
