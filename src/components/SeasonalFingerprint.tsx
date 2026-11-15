"use client";

/**
 * SeasonalFingerprint.tsx
 * Bar chart of Theil–Sen slope by calendar month (exploratory).
 */

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
  ResponsiveContainer,
} from "recharts";
import type { SeasonalSlope } from "@/lib/statistics";

const MONTH_ABBR = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

interface SeasonalFingerprintProps {
  locationName: string;
  slopes: SeasonalSlope[];
  color: string;
}

export default function SeasonalFingerprint({
  locationName,
  slopes,
  color,
}: SeasonalFingerprintProps) {
  if (slopes.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 text-slate-400 text-sm">
        No monthly data available
      </div>
    );
  }

  const data = slopes.map((s) => ({
    month: MONTH_ABBR[s.month - 1],
    // Convert per-year slope to per-decade
    slopePerDecade: parseFloat((s.slope * 10).toFixed(4)),
    n: s.n,
  }));

  return (
    <div>
      <p className="text-xs text-slate-400 mb-3">
        {locationName} · Theil–Sen slope per calendar month (°C/decade) — exploratory estimates
      </p>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" strokeOpacity={0.5} />
          <XAxis
            dataKey="month"
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "#1e3a5f" }}
          />
          <YAxis
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "#1e3a5f" }}
            tickFormatter={(v: number) => v.toFixed(2)}
            label={{
              value: "°C/dec",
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
            formatter={(value) => [
              typeof value === "number" ? `${value.toFixed(3)} °C/decade` : String(value),
              "Theil–Sen slope",
            ]}
          />
          <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />
          <Bar dataKey="slopePerDecade" radius={[2, 2, 0, 0]}>
            {data.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={entry.slopePerDecade >= 0 ? color : "#ef4444"}
                fillOpacity={0.85}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="text-[10px] text-slate-500 mt-1">
        These are month-specific exploratory estimates. No separate significance test is applied to each month.
        Positive = warming; negative = cooling for that month.
      </p>
    </div>
  );
}
