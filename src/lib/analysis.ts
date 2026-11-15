/**
 * analysis.ts
 * Orchestrates NASA POWER data into a fully-computed AnalysisResult.
 * Keeps computation outside React components.
 */

import type { LocationData, AnnualRecord } from "./nasa-power";
import {
    theilSenSlope,
    olsSlope,
    mannKendall,
    trendDirection,
    seasonalFingerprint,
    perDecade,
    type OLSResult,
    type TheilSenResult,
    type MannKendallResult,
    type TrendDirection,
    type SeasonalSlope,
} from "./statistics";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TrendAnalysis {
    /** Number of annual observations used */
    n: number;
    /** Year range */
    startYear: number;
    endYear: number;
    /** Mean of annual means */
    overallMean: number;
    /** OLS linear slope, °C/year */
    olsResult: OLSResult | null;
    /** OLS slope in °C/decade */
    olsSlopePerDecade: number | null;
    /** Theil–Sen slope, °C/year */
    theilSenResult: TheilSenResult | null;
    /** Theil–Sen slope in °C/decade */
    theilSenSlopePerDecade: number | null;
    /** Mann–Kendall test result */
    mannKendallResult: MannKendallResult | null;
    /** Trend direction (at α = 0.05) */
    direction: TrendDirection;
    /** Annual-mean time series for charting */
    annualSeries: AnnualRecord[];
}

export interface RegionAnalysis {
    locationName: string;
    trend: TrendAnalysis;
    seasonalSlopes: SeasonalSlope[];
    missingCount: number;
    warnings: string[];
    fetchedAt: string;
}

export interface DashboardAnalysis {
    lagos: RegionAnalysis;
    kano: RegionAnalysis;
    computedAt: string;
}

// ─── Core analysis ────────────────────────────────────────────────────────────

export function analyseRegion(data: LocationData): RegionAnalysis {
    const annual = data.annual.slice().sort((a, b) => a.year - b.year);

    // Pairs for regression: [year, calculatedMean]
    const pairs: [number, number][] = annual.map((r) => [r.year, r.calculatedMean]);
    const ys = annual.map((r) => r.calculatedMean);

    const n = annual.length;
    const startYear = annual[0]?.year ?? NaN;
    const endYear = annual[annual.length - 1]?.year ?? NaN;
    const overallMean = n > 0 ? ys.reduce((s, v) => s + v, 0) / n : NaN;

    const olsResult = olsSlope(pairs);
    const theilSenResult = theilSenSlope(pairs);
    const mannKendallResult = mannKendall(ys);

    const direction: TrendDirection = mannKendallResult
        ? trendDirection(mannKendallResult)
        : "no-significant-trend";

    const trend: TrendAnalysis = {
        n,
        startYear,
        endYear,
        overallMean,
        olsResult,
        olsSlopePerDecade: olsResult ? perDecade(olsResult.slope) : null,
        theilSenResult,
        theilSenSlopePerDecade: theilSenResult ? perDecade(theilSenResult.slope) : null,
        mannKendallResult,
        direction,
        annualSeries: annual,
    };

    const seasonalSlopes = seasonalFingerprint(data.monthly);

    return {
        locationName: data.location.name,
        trend,
        seasonalSlopes,
        missingCount: data.missingCount,
        warnings: data.warnings,
        fetchedAt: data.fetchedAt,
    };
}

/** Compute full analysis for two regions. */
export function computeDashboardAnalysis(
    lagosData: LocationData,
    kanoData: LocationData,
): DashboardAnalysis {
    return {
        lagos: analyseRegion(lagosData),
        kano: analyseRegion(kanoData),
        computedAt: new Date().toISOString(),
    };
}
