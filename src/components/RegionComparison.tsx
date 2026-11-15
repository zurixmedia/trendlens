"use client";

/**
 * RegionComparison.tsx
 * Side-by-side key metrics for Lagos and Kano.
 */

import type { DashboardAnalysis } from "@/lib/analysis";

interface RegionComparisonProps {
  analysis: DashboardAnalysis;
}

function fmt(v: number | null | undefined, decimals = 3, unit = ""): string {
  if (v == null || !isFinite(v)) return "—";
  return `${v.toFixed(decimals)}${unit}`;
}

function directionLabel(d: string): string {
  if (d === "increasing") return "↑ Increasing (p < 0.05)";
  if (d === "decreasing") return "↓ Decreasing (p < 0.05)";
  return "No significant trend (p ≥ 0.05)";
}

function directionClass(d: string): string {
  if (d === "increasing") return "text-amber-400";
  if (d === "decreasing") return "text-sky-400";
  return "text-slate-400";
}

export default function RegionComparison({ analysis }: RegionComparisonProps) {
  const regions = [
    { data: analysis.lagos, color: "#38bdf8" },
    { data: analysis.kano, color: "#34d399" },
  ];

  const rows: Array<{ label: string; getValue: (d: typeof analysis.lagos) => string }> = [
    {
      label: "Period",
      getValue: (d) => `${d.trend.startYear}–${d.trend.endYear}`,
    },
    {
      label: "Annual observations (n)",
      getValue: (d) => String(d.trend.n),
    },
    {
      label: "Period mean (°C)",
      getValue: (d) => fmt(d.trend.overallMean, 2, " °C"),
    },
    {
      label: "OLS slope",
      getValue: (d) => fmt(d.trend.olsSlopePerDecade, 3, " °C/decade"),
    },
    {
      label: "Theil–Sen slope",
      getValue: (d) => fmt(d.trend.theilSenSlopePerDecade, 3, " °C/decade"),
    },
    {
      label: "Mann–Kendall S",
      getValue: (d) => fmt(d.trend.mannKendallResult?.S, 0),
    },
    {
      label: "Mann–Kendall τ",
      getValue: (d) => fmt(d.trend.mannKendallResult?.tau, 4),
    },
    {
      label: "MK p-value (unadjusted)",
      getValue: (d) => fmt(d.trend.mannKendallResult?.pValue, 4),
    },
    {
      label: "Trend direction (α = 0.05)",
      getValue: (d) => directionLabel(d.trend.direction),
    },
    {
      label: "Missing monthly values",
      getValue: (d) => String(d.missingCount),
    },
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-slate-700">
            <th className="text-left py-2 pr-4 font-medium text-slate-400 w-1/3">Metric</th>
            {regions.map(({ data, color }) => (
              <th
                key={data.locationName}
                className="text-left py-2 px-4 font-semibold"
                style={{ color }}
              >
                {data.locationName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={row.label}
              className={`border-b border-slate-800 ${i % 2 === 0 ? "bg-slate-900/30" : ""}`}
            >
              <td className="py-2 pr-4 text-slate-400 font-mono text-xs">{row.label}</td>
              {regions.map(({ data }) => (
                <td
                  key={data.locationName}
                  className={`py-2 px-4 font-mono text-xs ${
                    row.label === "Trend direction (α = 0.05)"
                      ? directionClass(data.trend.direction)
                      : "text-slate-200"
                  }`}
                >
                  {row.getValue(data)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Warnings */}
      {regions.some((r) => r.data.warnings.length > 0) && (
        <div className="mt-4 space-y-2">
          {regions.map(({ data }) =>
            data.warnings.map((w, i) => (
              <div
                key={`${data.locationName}-${i}`}
                className="text-[11px] font-mono text-amber-400 bg-amber-900/20 border border-amber-800/40 rounded px-3 py-1"
              >
                ⚠ {w}
              </div>
            )),
          )}
        </div>
      )}
    </div>
  );
}
