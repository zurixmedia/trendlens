"use client";

/**
 * GlobalExplorer.tsx
 * Interactive Global Explorer section:
 * - Search by city, region, or country (Open-Meteo Geocoding API)
 * - Interactive Leaflet world map with OpenStreetMap tiles and click-to-coordinate
 * - NASA POWER monthly T2M analysis (1981–2025) reusing the verified statistical pipeline
 */

import { useState, useCallback, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { searchLocations, type GeocodingResult, isValidCoordinate } from "@/lib/geocoding";
import { fetchLocationData } from "@/lib/nasa-power";
import { analyseRegion, type RegionAnalysis } from "@/lib/analysis";
import TrendChart from "./TrendChart";
import SeasonalFingerprint from "./SeasonalFingerprint";
import type { MapLocation } from "./GlobalMap";

// Dynamic import of Leaflet map (client-side only)
const GlobalMap = dynamic(() => import("./GlobalMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[380px] sm:h-[440px] rounded-lg border border-slate-700 bg-slate-950 flex flex-col items-center justify-center text-slate-400 text-sm gap-2">
      <div className="w-8 h-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
      <span>Loading interactive world map…</span>
    </div>
  ),
});

type AnalysisState =
  | { status: "idle" }
  | { status: "loading"; targetName: string }
  | { status: "error"; message: string }
  | { status: "success"; analysis: RegionAnalysis; location: MapLocation };

function fmt(v: number | null | undefined, dec = 3, unit = ""): string {
  if (v == null || !isFinite(v)) return "—";
  return `${v.toFixed(dec)}${unit}`;
}

export default function GlobalExplorer() {
  // Search state
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Selected investigation coordinates
  const [selectedLocation, setSelectedLocation] = useState<MapLocation>({
    name: "London, United Kingdom",
    latitude: 51.5074,
    longitude: -0.1278,
  });

  // Coordinate form inputs
  const [latInput, setLatInput] = useState("51.5074");
  const [lngInput, setLngInput] = useState("-0.1278");
  const [nameInput, setNameInput] = useState("London, United Kingdom");
  const [coordError, setCoordError] = useState<string | null>(null);

  // NASA POWER analysis state
  const [analysisState, setAnalysisState] = useState<AnalysisState>({
    status: "idle",
  });

  // Debounced geocoding search
  const handleQueryChange = (val: string) => {
    setQuery(val);
    setSearchError(null);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (val.trim().length < 2) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      setIsSearching(true);
      const res = await searchLocations(val, 5);
      setIsSearching(false);

      if (res.ok) {
        setSearchResults(res.results);
        setShowDropdown(true);
        if (res.results.length === 0) {
          setSearchError(`No locations found matching &quot;${val}&quot;`);
        }
      } else {
        setSearchError(res.error);
        setShowDropdown(false);
      }
    }, 350);
  };

  // Select a location from search results
  const handleSelectSearchResult = (item: GeocodingResult) => {
    const loc: MapLocation = {
      name: item.displayName,
      latitude: parseFloat(item.latitude.toFixed(4)),
      longitude: parseFloat(item.longitude.toFixed(4)),
    };
    setSelectedLocation(loc);
    setNameInput(loc.name);
    setLatInput(String(loc.latitude));
    setLngInput(String(loc.longitude));
    setShowDropdown(false);
    setCoordError(null);
  };

  // Map click handler: sets coordinates from map
  const handleMapClick = useCallback((lat: number, lng: number) => {
    const defaultName = `Point (${lat > 0 ? lat + "°N" : Math.abs(lat) + "°S"}, ${
      lng > 0 ? lng + "°E" : Math.abs(lng) + "°W"
    })`;
    const loc: MapLocation = {
      name: defaultName,
      latitude: lat,
      longitude: lng,
    };
    setSelectedLocation(loc);
    setNameInput(defaultName);
    setLatInput(String(lat));
    setLngInput(String(lng));
    setCoordError(null);
  }, []);

  // Quick preset destinations
  const presets: MapLocation[] = [
    { name: "Tokyo, Japan", latitude: 35.6762, longitude: 139.6503 },
    { name: "Cairo, Egypt", latitude: 30.0444, longitude: 31.2357 },
    { name: "Nairobi, Kenya", latitude: -1.2921, longitude: 36.8219 },
    { name: "New York, USA", latitude: 40.7128, longitude: -74.006 },
    { name: "Sydney, Australia", latitude: -33.8688, longitude: 151.2093 },
  ];

  const handleApplyPreset = (p: MapLocation) => {
    setSelectedLocation(p);
    setNameInput(p.name);
    setLatInput(String(p.latitude));
    setLngInput(String(p.longitude));
    setCoordError(null);
  };

  // Execute NASA POWER analysis
  const runAnalysis = async () => {
    const lat = parseFloat(latInput);
    const lng = parseFloat(lngInput);

    if (!isValidCoordinate(lat, lng)) {
      setCoordError(
        "Invalid coordinates: Latitude must be between -90 and 90, Longitude between -180 and 180.",
      );
      return;
    }
    setCoordError(null);

    const targetLoc: MapLocation = {
      name: nameInput.trim() || `Target (${lat}°, ${lng}°)`,
      latitude: lat,
      longitude: lng,
    };

    setAnalysisState({ status: "loading", targetName: targetLoc.name });

    const result = await fetchLocationData(targetLoc, 1981, 2025);

    if (!result.ok) {
      setAnalysisState({
        status: "error",
        message: result.error.message,
      });
      return;
    }

    const analysis = analyseRegion(result.data);
    setAnalysisState({
      status: "success",
      analysis,
      location: targetLoc,
    });
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = () => setShowDropdown(false);
    window.addEventListener("click", handleClickOutside);
    return () => window.removeEventListener("click", handleClickOutside);
  }, []);

  return (
    <section className="space-y-6">
      {/* ── Title and Scientific Scope Notice ── */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-amber-400 text-lg">🌐</span>
            <h2 className="text-lg font-bold tracking-tight text-white uppercase tracking-wider">
              Global Explorer
            </h2>
            <span className="text-xs px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800/80 text-amber-300 font-mono">
              NASA POWER 1981–2025
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Historical near-surface air temperature analysis for any terrestrial or marine coordinate
          </p>
        </div>

        {/* Disclaimer banner */}
        <div className="mt-3 p-3 rounded bg-amber-950/20 border border-amber-900/40 text-[11px] text-amber-300/90 leading-relaxed space-y-1">
          <p>
            <strong>Scientific Instrument Notice:</strong> This tool performs long-term historical
            climate trend analysis (1981–2025) derived from NASA MERRA-2 assimilation data. This is{" "}
            <strong>not live weather forecasting</strong>.
          </p>
          <p className="text-slate-400">
            The world map displays selected coordinate point investigations. It is not an interpolated
            or complete continuous raster. Observations reflect the MERRA-2 spatial grid cell
            covering the chosen coordinates.
          </p>
        </div>
      </div>

      {/* ── Interactive Map & Control Panel ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Map (7 cols) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Map View · OpenStreetMap &amp; Leaflet · Click to inspect coordinates
            </span>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-sky-400" /> Lagos
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Kano
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Selected
              </span>
            </div>
          </div>

          <GlobalMap
            selectedLocation={selectedLocation}
            onSelectCoordinates={handleMapClick}
          />

          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span className="text-slate-500 font-medium">Quick presets:</span>
            {presets.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => handleApplyPreset(p)}
                className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] transition-colors"
              >
                {p.name.split(",")[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Search & Coordinate Controls (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900/50 border border-slate-800 rounded-lg p-5 space-y-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              1. Search City, Region, or Country
            </label>
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
                placeholder="e.g. London, Cairo, Tokyo, Lagos…"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-sans"
              />
              {isSearching && (
                <div className="absolute right-3 top-2.5">
                  <div className="w-4 h-4 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
                </div>
              )}

              {/* Dropdown Results */}
              {showDropdown && searchResults.length > 0 && (
                <div className="absolute z-50 left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-md shadow-xl max-h-60 overflow-y-auto">
                  <div className="p-1">
                    {searchResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectSearchResult(item)}
                        className="w-full text-left px-3 py-2 text-xs rounded hover:bg-slate-800/80 transition-colors flex flex-col gap-0.5 border-b border-slate-800/50 last:border-0"
                      >
                        <span className="font-semibold text-slate-100">
                          {item.displayName}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          Lat: {item.latitude.toFixed(4)}°, Lng: {item.longitude.toFixed(4)}°
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {searchError && (
              <p className="text-[11px] text-amber-400/90 mt-1 font-mono">
                {searchError}
              </p>
            )}
          </div>

          {/* Coordinate Form */}
          <div className="space-y-3 pt-3 border-t border-slate-800/80">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              2. Target Coordinates
            </label>

            <div>
              <span className="block text-[11px] text-slate-400 mb-1">Target Label</span>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[11px] text-slate-400 mb-1">Latitude (-90 to 90)</span>
                <input
                  type="number"
                  step="0.0001"
                  min="-90"
                  max="90"
                  value={latInput}
                  onChange={(e) => {
                    setLatInput(e.target.value);
                    const parsed = parseFloat(e.target.value);
                    if (!isNaN(parsed) && parsed >= -90 && parsed <= 90) {
                      setSelectedLocation((prev) =>
                        prev ? { ...prev, latitude: parsed } : null,
                      );
                    }
                  }}
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <span className="block text-[11px] text-slate-400 mb-1">Longitude (-180 to 180)</span>
                <input
                  type="number"
                  step="0.0001"
                  min="-180"
                  max="180"
                  value={lngInput}
                  onChange={(e) => {
                    setLngInput(e.target.value);
                    const parsed = parseFloat(e.target.value);
                    if (!isNaN(parsed) && parsed >= -180 && parsed <= 180) {
                      setSelectedLocation((prev) =>
                        prev ? { ...prev, longitude: parsed } : null,
                      );
                    }
                  }}
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {coordError && (
              <p className="text-[11px] text-red-400 font-mono">{coordError}</p>
            )}

            <button
              type="button"
              onClick={runAnalysis}
              disabled={analysisState.status === "loading"}
              className="w-full mt-2 py-2.5 px-4 rounded text-xs font-semibold uppercase tracking-wider bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-lg shadow-amber-950/50 border border-amber-500 transition-all flex items-center justify-center gap-2"
            >
              {analysisState.status === "loading" ? (
                <>
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>Fetching NASA Observations…</span>
                </>
              ) : (
                <>
                  <span>🔍</span>
                  <span>Analyze Location (NASA POWER)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── NASA POWER Analysis Results Section ── */}
      {analysisState.status === "loading" && (
        <div className="p-8 rounded-lg border border-slate-800 bg-slate-900/30 flex flex-col items-center justify-center space-y-3 text-center">
          <div className="w-10 h-10 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
          <h3 className="text-sm font-semibold text-white">
            Connecting to NASA POWER API for {analysisState.targetName}…
          </h3>
          <p className="text-xs text-slate-400 max-w-md">
            Querying monthly surface air temperature (T2M) from 1981 to 2025 (540 records)
            derived from NASA MERRA-2 assimilation data.
          </p>
        </div>
      )}

      {analysisState.status === "error" && (
        <div className="p-6 rounded-lg border border-red-800/80 bg-red-950/20 text-center space-y-3">
          <div className="text-3xl">⚠️</div>
          <h3 className="text-sm font-semibold text-red-300">NASA POWER Data Retrieval Failed</h3>
          <p className="text-xs font-mono text-slate-400 max-w-md mx-auto">
            {analysisState.message}
          </p>
          <p className="text-[11px] text-slate-500">
            Note: Data is not fabricated or substituted with mock numbers. Please verify coordinates and retry.
          </p>
          <button
            type="button"
            onClick={runAnalysis}
            className="px-4 py-2 rounded text-xs font-semibold bg-red-900/60 hover:bg-red-800 text-red-200 border border-red-700 transition-colors"
          >
            Retry Request
          </button>
        </div>
      )}

      {analysisState.status === "success" && (
        <div className="bg-slate-900/40 border border-amber-500/30 rounded-lg p-6 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 pb-4 gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-amber-400" />
                <h3 className="text-base font-bold text-white">
                  {analysisState.location.name}
                </h3>
                <span className="text-xs font-mono text-slate-400">
                  {analysisState.location.latitude.toFixed(4)}°,{" "}
                  {analysisState.location.longitude.toFixed(4)}°
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                NASA POWER monthly T2M (1981–2025) · Calculated from 12 monthly means · MERRA-2 assimilation
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Retrieved {new Date(analysisState.analysis.fetchedAt).toUTCString()}
            </span>
          </div>

          {/* Metric Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="bg-slate-900/60 border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                Period Mean
              </div>
              <div className="font-mono text-sm font-semibold text-amber-400">
                {fmt(analysisState.analysis.trend.overallMean, 2, " °C")}
              </div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                Theil–Sen Slope
              </div>
              <div className="font-mono text-sm font-semibold text-amber-400">
                {fmt(analysisState.analysis.trend.theilSenSlopePerDecade, 3, " °C/dec")}
              </div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                OLS Slope
              </div>
              <div className="font-mono text-sm font-semibold text-amber-400">
                {fmt(analysisState.analysis.trend.olsSlopePerDecade, 3, " °C/dec")}
              </div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                MK p-value†
              </div>
              <div className="font-mono text-sm font-semibold text-amber-400">
                {analysisState.analysis.trend.mannKendallResult
                  ? analysisState.analysis.trend.mannKendallResult.pValue < 0.001
                    ? "<0.001"
                    : analysisState.analysis.trend.mannKendallResult.pValue.toFixed(4)
                  : "—"}
              </div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                MK τ (Kendall)
              </div>
              <div className="font-mono text-sm font-semibold text-amber-400">
                {fmt(analysisState.analysis.trend.mannKendallResult?.tau, 4)}
              </div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                Valid Years (n)
              </div>
              <div className="font-mono text-sm font-semibold text-amber-400">
                {analysisState.analysis.trend.n}
              </div>
            </div>
          </div>

          {/* Mann-Kendall Trend Interpretation */}
          {analysisState.analysis.trend.mannKendallResult && (
            <div className="text-xs text-slate-400 bg-slate-950/40 p-3 rounded border border-slate-800/80 space-y-1">
              <p>
                <span className="text-amber-300 font-medium">
                  {analysisState.analysis.trend.mannKendallResult.pValue < 0.05
                    ? analysisState.analysis.trend.direction === "increasing"
                      ? "Statistically significant increasing trend"
                      : "Statistically significant decreasing trend"
                    : "No statistically significant trend"}
                </span>{" "}
                at α = 0.05 (two-sided, unadjusted Mann–Kendall).
              </p>
              <p className="text-slate-500">
                Note: p ≥ 0.05 is not proof that no trend exists. Annual temperature series commonly
                possess positive serial autocorrelation; this initial release reports the unadjusted
                test statistic without effective sample size correction.
              </p>
            </div>
          )}

          {/* Warnings */}
          {analysisState.analysis.warnings.length > 0 && (
            <div className="space-y-1">
              {analysisState.analysis.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="text-[11px] font-mono text-amber-300 bg-amber-950/30 border border-amber-800/50 rounded px-3 py-1"
                >
                  ⚠ {w}
                </div>
              ))}
            </div>
          )}

          {/* Charts: Time-Series & Seasonal Fingerprint */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-2">
            <div className="bg-slate-950/50 p-4 rounded-lg border border-slate-800">
              <TrendChart
                locationName={analysisState.location.name}
                trend={analysisState.analysis.trend}
                color="#f59e0b"
              />
            </div>
            <div className="bg-slate-950/50 p-4 rounded-lg border border-slate-800">
              <SeasonalFingerprint
                locationName={analysisState.location.name}
                slopes={analysisState.analysis.seasonalSlopes}
                color="#f59e0b"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
