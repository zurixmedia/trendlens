"use client";

/**
 * Dashboard.tsx
 * Scientific investigation dashboard featuring:
 * 1. Global Explorer: worldwide point investigation with search and interactive map
 * 2. Regional Baseline: Lagos vs Kano 1981–2025 comparative temperature analysis
 * 3. Shared scientific methodology and NASA POWER / MERRA-2 attribution
 */

import { useState, useCallback } from "react";
import { fetchAllLocations } from "@/lib/nasa-power";
import { computeDashboardAnalysis, type DashboardAnalysis } from "@/lib/analysis";
import TrendChart from "./TrendChart";
import SeasonalFingerprint from "./SeasonalFingerprint";
import RegionComparison from "./RegionComparison";
import GlobalExplorer from "./GlobalExplorer";

type FetchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; analysis: DashboardAnalysis };

type ActiveTab = "global" | "baseline" | "all";

function fmt(v: number | null | undefined, dec = 3, unit = ""): string {
  if (v == null || !isFinite(v)) return "—";
  return `${v.toFixed(dec)}${unit}`;
}

function MKInterpretation({ pValue, direction }: { pValue: number; direction: string }) {
  const significant = pValue < 0.05;
  return (
    <div className="text-xs text-slate-400 space-y-1 mt-2">
      <p>
        <span className={significant ? "text-amber-300 font-medium" : "text-slate-300 font-medium"}>
          {significant
            ? direction === "increasing"
              ? "Statistically significant increasing trend"
              : "Statistically significant decreasing trend"
            : "No statistically significant trend"}
        </span>{" "}
        at α = 0.05 (two-sided, unadjusted Mann–Kendall).
      </p>
      <p className="text-slate-500">
        Note: p ≥ 0.05 is not proof that no trend exists. Serial autocorrelation in annual-mean
        temperature series can affect the Type-I error rate; this result is not corrected for serial
        correlation.
      </p>
    </div>
  );
}

function RegionPanel({
  regionData,
  color,
}: {
  regionData: DashboardAnalysis["lagos"] | DashboardAnalysis["kano"];
  color: string;
}) {
  const { trend, seasonalSlopes, locationName } = regionData;
  const mk = trend.mannKendallResult;

  return (
    <div className="space-y-6">
      {/* Trend metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Period mean" value={fmt(trend.overallMean, 2, " °C")} color={color} />
        <StatCard
          label="OLS slope"
          value={fmt(trend.olsSlopePerDecade, 3, " °C/dec")}
          color={color}
        />
        <StatCard
          label="Theil–Sen slope"
          value={fmt(trend.theilSenSlopePerDecade, 3, " °C/dec")}
          color={color}
        />
        <StatCard
          label="MK p-value†"
          value={mk ? (mk.pValue < 0.001 ? "<0.001" : mk.pValue.toFixed(4)) : "—"}
          color={color}
        />
        <StatCard label="MK τ" value={fmt(mk?.tau, 4)} color={color} />
        <StatCard label="n (annual)" value={String(trend.n)} color={color} />
      </div>

      {/* Mann-Kendall interpretation */}
      {mk && (
        <MKInterpretation pValue={mk.pValue} direction={trend.direction} />
      )}

      {/* Time series chart */}
      <TrendChart locationName={locationName} trend={trend} color={color} />

      {/* Seasonal fingerprint */}
      <SeasonalFingerprint
        locationName={locationName}
        slopes={seasonalSlopes}
        color={color}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="bg-slate-900/60 border border-slate-700/60 rounded p-3">
      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">{label}</div>
      <div className="font-mono text-sm font-semibold" style={{ color }}>
        {value}
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 space-y-4">
      <div
        className="w-10 h-10 rounded-full border-2 border-sky-500 border-t-transparent animate-spin"
        aria-label="Loading"
      />
      <p className="text-slate-400 text-sm">Fetching NASA POWER data for Lagos and Kano…</p>
      <p className="text-slate-600 text-xs">
        Retrieving 1981–2025 monthly T2M observations from MERRA-2
      </p>
    </div>
  );
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("global");
  const [state, setState] = useState<FetchState>({ status: "idle" });

  const runFetch = useCallback(async () => {
    setState({ status: "loading" });

    const results = await fetchAllLocations(1981, 2025);

    const lagosResult = results.get("Lagos");
    const kanoResult = results.get("Kano");

    if (!lagosResult || !lagosResult.ok) {
      const msg = lagosResult?.ok === false ? lagosResult.error.message : "Lagos fetch failed";
      setState({ status: "error", message: `Lagos: ${msg}` });
      return;
    }
    if (!kanoResult || !kanoResult.ok) {
      const msg = kanoResult?.ok === false ? kanoResult.error.message : "Kano fetch failed";
      setState({ status: "error", message: `Kano: ${msg}` });
      return;
    }

    const analysis = computeDashboardAnalysis(lagosResult.data, kanoResult.data);
    setState({ status: "success", analysis });
  }, []);

  return (
    <div className="min-h-screen bg-[#060e1a] text-slate-200 font-sans">
      {/* ── Header ── */}
      <header className="border-b border-slate-800 bg-[#070f1c]/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sky-400 text-lg">🔭</span>
              <h1 className="text-lg font-bold tracking-tight text-white">TrendLens</h1>
              <span className="hidden sm:inline text-slate-600">|</span>
              <span className="hidden sm:inline text-xs text-slate-400 uppercase tracking-widest">
                Earth System Trend Detective
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              NASA POWER · T2M near-surface air temperature · MERRA-2 reanalysis
            </p>
          </div>

          {/* Section Navigation Tabs */}
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-900 border border-slate-800 p-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("global")}
                className={`px-3 py-1.5 rounded font-medium transition-all ${
                  activeTab === "global"
                    ? "bg-amber-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                🌐 Global Explorer
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("baseline")}
                className={`px-3 py-1.5 rounded font-medium transition-all ${
                  activeTab === "baseline"
                    ? "bg-sky-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                🇳🇬 Lagos vs Kano
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-3 py-1.5 rounded font-medium transition-all ${
                  activeTab === "all"
                    ? "bg-slate-700 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                All Sections
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
        {/* ── SECTION 1: GLOBAL EXPLORER ── */}
        {(activeTab === "global" || activeTab === "all") && (
          <GlobalExplorer />
        )}

        {/* ── SECTION 2: LAGOS VS KANO REGIONAL BASELINE ── */}
        {(activeTab === "baseline" || activeTab === "all") && (
          <section className="space-y-6 pt-4 border-t border-slate-800/80">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sky-400 text-lg">📊</span>
                  <h2 className="text-lg font-bold tracking-tight text-white uppercase tracking-wider">
                    Regional Baseline: Lagos vs Kano, Nigeria
                  </h2>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Comparative scientific investigation of equatorial coastal vs semi-arid Sahel temperature trends (1981–2025)
                </p>
              </div>

              <div className="flex items-center gap-3">
                {state.status === "success" && (
                  <span className="text-[11px] text-slate-500 font-mono">
                    Retrieved {new Date(state.analysis.lagos.fetchedAt).toUTCString()}
                  </span>
                )}
                <button
                  onClick={runFetch}
                  disabled={state.status === "loading"}
                  className="px-4 py-2 rounded text-xs font-semibold tracking-wider uppercase
                    bg-sky-700 hover:bg-sky-600 disabled:opacity-50 disabled:cursor-not-allowed
                    transition-colors text-white border border-sky-600"
                >
                  {state.status === "loading"
                    ? "Fetching…"
                    : state.status === "idle"
                    ? "Load Lagos & Kano"
                    : "Reload Baseline"}
                </button>
              </div>
            </div>

            {/* Baseline: Idle state */}
            {state.status === "idle" && (
              <div className="p-10 rounded-lg border border-slate-800 bg-slate-900/30 flex flex-col items-center justify-center text-center space-y-4">
                <div className="text-4xl">🇳🇬</div>
                <h3 className="text-base font-semibold text-white">
                  Investigate Lagos and Kano Historical Trends
                </h3>
                <p className="text-slate-400 text-xs max-w-lg">
                  Click <strong className="text-sky-400">Load Lagos &amp; Kano</strong> to retrieve 1,080 validated monthly
                  observations from NASA POWER (1981–2025) and calculate annual means, Theil–Sen slopes, and Mann–Kendall tests.
                </p>
                <button
                  onClick={runFetch}
                  className="px-5 py-2.5 rounded text-xs font-semibold uppercase tracking-wider bg-sky-700 hover:bg-sky-600 text-white border border-sky-600 transition-colors"
                >
                  Load Lagos &amp; Kano
                </button>
              </div>
            )}

            {/* Baseline: Loading state */}
            {state.status === "loading" && <LoadingState />}

            {/* Baseline: Error state */}
            {state.status === "error" && (
              <div className="p-8 rounded-lg border border-red-800/80 bg-red-950/20 text-center space-y-3">
                <div className="text-3xl">⚠️</div>
                <h3 className="text-sm font-semibold text-red-300">Baseline Data Retrieval Failed</h3>
                <p className="text-xs font-mono text-slate-400 max-w-md mx-auto">{state.message}</p>
                <p className="text-[11px] text-slate-500">
                  Sample data is not substituted. Please check network connection and retry.
                </p>
                <button
                  onClick={runFetch}
                  className="px-4 py-2 rounded text-xs font-semibold bg-red-900/60 hover:bg-red-800 text-red-200 border border-red-700 transition-colors"
                >
                  Retry Baseline Request
                </button>
              </div>
            )}

            {/* Baseline: Success state */}
            {state.status === "success" && (
              <div className="space-y-8">
                {/* Data source banner */}
                <div className="rounded border border-sky-900/60 bg-sky-950/30 px-4 py-3 text-xs text-sky-300 space-y-1">
                  <p>
                    <span className="font-semibold text-sky-200">Data source:</span> NASA POWER
                    (Prediction of Worldwide Energy Resource) —{" "}
                    <a
                      href="https://power.larc.nasa.gov/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-sky-100"
                    >
                      power.larc.nasa.gov
                    </a>
                    . Variable: T2M (temperature at 2 m above surface). Meteorological data are
                    derived from the{" "}
                    <a
                      href="https://gmao.gsfc.nasa.gov/reanalysis/MERRA-2/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-sky-100"
                    >
                      MERRA-2
                    </a>{" "}
                    reanalysis. Community: Science and Biogeochemical (SB). Units: °C.
                  </p>
                  <p>
                    <span className="font-semibold text-sky-200">Period:</span> January 1981 –
                    December 2025 · Monthly data · Annual means calculated from 12 valid monthly values.
                  </p>
                </div>

                {/* Regional panels */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                  {[
                    { key: "lagos" as const, color: "#38bdf8", label: "Lagos" },
                    { key: "kano" as const, color: "#34d399", label: "Kano" },
                  ].map(({ key, color, label }) => (
                    <div key={key} className="bg-slate-900/40 border border-slate-800 rounded-lg p-5">
                      <div className="flex items-center gap-2 mb-5">
                        <div
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <h3 className="text-base font-semibold text-white">{label}, Nigeria</h3>
                        <span className="text-xs text-slate-500 font-mono">
                          {key === "lagos" ? "6.52°N 3.38°E" : "12.00°N 8.59°E"}
                        </span>
                      </div>
                      <RegionPanel regionData={state.analysis[key]} color={color} />
                    </div>
                  ))}
                </div>

                {/* Regional comparison table */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                    Regional Comparison Matrix
                  </h3>
                  <div className="bg-slate-900/40 border border-slate-800 rounded-lg p-5">
                    <RegionComparison analysis={state.analysis} />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── SECTION 3: METHODOLOGY & LIMITATIONS ── */}
        <section className="space-y-4 pt-4 border-t border-slate-800/80">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Scientific Methodology &amp; Limitations
          </h2>
          <div className="bg-slate-900/40 border border-slate-800 rounded-lg p-5 space-y-3 text-xs text-slate-400 leading-relaxed">
            <div>
              <h3 className="text-slate-300 font-semibold mb-1">Annual means</h3>
              <p>
                Annual means are computed from the 12 valid monthly values for each year. Years
                with any missing monthly value (NASA POWER sentinel −999) are excluded from
                annual-trend analysis. Missing values are never interpolated or silently substituted.
              </p>
            </div>
            <div>
              <h3 className="text-slate-300 font-semibold mb-1">
                Ordinary least squares (OLS) slope
              </h3>
              <p>
                Linear regression of annual means on calendar year. Gives the best linear
                unbiased estimate under Gauss–Markov assumptions but is sensitive to outliers
                and serial autocorrelation.
              </p>
            </div>
            <div>
              <h3 className="text-slate-300 font-semibold mb-1">
                Theil–Sen slope estimator
              </h3>
              <p>
                Median of all pairwise slopes. More resistant to outliers than OLS. Reported in
                °C per decade. Used as the primary trend magnitude estimate.
              </p>
            </div>
            <div>
              <h3 className="text-slate-300 font-semibold mb-1">
                †Mann–Kendall trend test (unadjusted)
              </h3>
              <p>
                Non-parametric test of monotonic trend applied to the annual-mean time series.
                Includes tie correction and continuity correction on the Z statistic. The
                reported p-value is <em>unadjusted for serial correlation</em>. Annual surface
                temperatures typically exhibit positive autocorrelation, which inflates the
                Type-I error rate; the true p-value may be larger than reported. A result of
                p &lt; 0.05 is not proof of trend, and p ≥ 0.05 is not proof that no trend
                exists. Kendall&apos;s τ quantifies the direction and magnitude of monotonic association.
              </p>
            </div>
            <div>
              <h3 className="text-slate-300 font-semibold mb-1">
                Seasonal fingerprint
              </h3>
              <p>
                Theil–Sen slope is computed separately for each calendar month using the
                corresponding month-only time series across all years. These are exploratory
                descriptive estimates. No separate significance test is applied to each month,
                and multiple-comparison issues are not addressed.
              </p>
            </div>
            <div>
              <h3 className="text-slate-300 font-semibold mb-1">
                Annual aggregate cross-check
              </h3>
              <p>
                Calculated annual means are compared with NASA POWER&apos;s month-13 annual aggregate
                value. Discrepancies beyond 0.05 °C are flagged as warnings and listed above.
              </p>
            </div>
          </div>
        </section>

        {/* ── FOOTER & ATTRIBUTION ── */}
        <footer className="border-t border-slate-800 pt-6 text-[11px] text-slate-600 space-y-1">
          <p>
            Data: NASA POWER Project, funded through NASA&apos;s Earth Science Directorate Applied
            Science Program.{" "}
            <a
              href="https://power.larc.nasa.gov/docs/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-400"
            >
              NASA POWER Documentation
            </a>{" "}
            ·{" "}
            <a
              href="https://gmao.gsfc.nasa.gov/reanalysis/MERRA-2/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-400"
            >
              MERRA-2 Reanalysis
            </a>{" "}
            · Geocoding by{" "}
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-400"
            >
              Open-Meteo
            </a>{" "}
            · Map tiles by{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-400"
            >
              OpenStreetMap
            </a>
          </p>
          <p>
            Built for the NASA Space Apps Challenge &quot;Be An Earth System Trend Detective!&quot;
            · TrendLens Global Explorer
          </p>
        </footer>
      </main>
    </div>
  );
}
