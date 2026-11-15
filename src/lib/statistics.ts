/**
 * statistics.ts
 * Pure statistical functions for TrendLens.
 *
 * Implements:
 *  - Annual mean from 12 monthly values
 *  - Ordinary least squares (OLS) linear slope
 *  - Theil–Sen slope estimator
 *  - Mann–Kendall trend test with tie correction and continuity correction
 *  - Monthly seasonal fingerprint (Theil–Sen per calendar month)
 *
 * Notes on the Mann–Kendall implementation:
 *  - p-value is an *unadjusted* result. Serial autocorrelation in annual-mean
 *    temperature series can inflate the Type-I error rate; this version does
 *    not apply a modified effective-sample-size correction (e.g. Hamed &
 *    Rao 1998). Interpret significance cautiously.
 *  - p ≥ 0.05 is *not* proof that no trend exists. It means the data are
 *    consistent with the null hypothesis of no trend at the chosen threshold.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface OLSResult {
  /** Slope in units per time-step (e.g. °C/year) */
  slope: number;
  /** Intercept */
  intercept: number;
  /** Number of observations used */
  n: number;
}

export interface TheilSenResult {
  /** Median slope in units per time-step */
  slope: number;
  /** Number of pair-wise slopes computed */
  nPairs: number;
}

/** Mann–Kendall test result */
export interface MannKendallResult {
  /** Mann–Kendall S statistic */
  S: number;
  /** Variance of S with tie correction */
  varS: number;
  /** Standardised test statistic (with continuity correction) */
  Z: number;
  /** Two-sided p-value (unadjusted; see module docstring) */
  pValue: number;
  /** Kendall's tau */
  tau: number;
  /** Number of observations */
  n: number;
}

export type TrendDirection = "increasing" | "decreasing" | "no-significant-trend";

export interface SeasonalSlope {
  /** Calendar month 1–12 */
  month: number;
  /** Theil–Sen slope in °C/year for that month's time series */
  slope: number;
  /** Number of years with valid data for this month */
  n: number;
}

// ─── Normal distribution helper ───────────────────────────────────────────────

/**
 * Two-tailed p-value from the standard normal distribution via the
 * complementary error function (erfc).
 */
function normalSfTwoTailed(z: number): number {
  // erfc approximation (Abramowitz & Stegun 7.1.26)
  const absZ = Math.abs(z);
  const t = 1 / (1 + 0.3275911 * absZ);
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erfc = poly * Math.exp(-(absZ * absZ));
  // sf (survival function) = 0.5 * erfc(|z| / sqrt(2))
  return erfc; // already ~2 * one-sided p  for large |z|; correct two-sided
  // More precisely: p = erfc(|z| / sqrt(2))
}

/** Standard normal two-tailed p-value. */
function zTwoTailed(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  // erfc accurate approximation
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return poly * Math.exp(-(x * x));
}

// ─── Annual mean ──────────────────────────────────────────────────────────────

/**
 * Calculate the annual mean from exactly 12 monthly values.
 * Returns null if any value is missing or if fewer than 12 are provided.
 */
export function annualMean(monthlyValues: number[]): number | null {
  if (monthlyValues.length !== 12) return null;
  if (monthlyValues.some((v) => !isFinite(v))) return null;
  return monthlyValues.reduce((s, v) => s + v, 0) / 12;
}

// ─── OLS linear slope ─────────────────────────────────────────────────────────

/**
 * Ordinary least squares slope and intercept.
 * @param values Array of [x, y] pairs.
 */
export function olsSlope(values: [number, number][]): OLSResult | null {
  const n = values.length;
  if (n < 2) return null;

  let sumX = 0,
    sumY = 0,
    sumXX = 0,
    sumXY = 0;
  for (const [x, y] of values) {
    sumX += x;
    sumY += y;
    sumXX += x * x;
    sumXY += x * y;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return null;

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  return { slope, intercept, n };
}

// ─── Theil–Sen slope ──────────────────────────────────────────────────────────

/**
 * Theil–Sen slope estimator: the median of all pairwise slopes (yj−yi)/(xj−xi)
 * for all pairs i < j with xj ≠ xi.
 * @param values Array of [x, y] pairs sorted by x.
 */
export function theilSenSlope(values: [number, number][]): TheilSenResult | null {
  if (values.length < 2) return null;

  const slopes: number[] = [];
  for (let i = 0; i < values.length - 1; i++) {
    for (let j = i + 1; j < values.length; j++) {
      const dx = values[j][0] - values[i][0];
      if (dx === 0) continue;
      slopes.push((values[j][1] - values[i][1]) / dx);
    }
  }

  if (slopes.length === 0) return null;

  slopes.sort((a, b) => a - b);
  const mid = Math.floor(slopes.length / 2);
  const median =
    slopes.length % 2 === 1 ? slopes[mid] : (slopes[mid - 1] + slopes[mid]) / 2;

  return { slope: median, nPairs: slopes.length };
}

// ─── Mann–Kendall test ────────────────────────────────────────────────────────

/**
 * Mann–Kendall trend test.
 *
 * Uses the full tie-correction formula for Var(S):
 *   Var(S) = [n(n−1)(2n+5) − Σᵢtᵢ(tᵢ−1)(2tᵢ+5)] / 18
 * where tᵢ is the number of tied values in group i.
 *
 * The Z statistic uses the continuity correction:
 *   Z = (S − 1) / sqrt(Var(S))  if S > 0
 *   Z = 0                        if S = 0
 *   Z = (S + 1) / sqrt(Var(S))  if S < 0
 *
 * p-value: two-sided, unadjusted for serial correlation.
 *
 * @param ys Time-ordered array of values (no missing values; filter beforehand).
 */
export function mannKendall(ys: number[]): MannKendallResult | null {
  const n = ys.length;
  if (n < 4) return null;

  // Compute S
  let S = 0;
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      const diff = ys[j] - ys[i];
      if (diff > 0) S += 1;
      else if (diff < 0) S -= 1;
    }
  }

  // Tie groups: count how many times each unique value appears
  const counts = new Map<number, number>();
  for (const y of ys) {
    counts.set(y, (counts.get(y) ?? 0) + 1);
  }

  let tieSum = 0;
  for (const t of counts.values()) {
    if (t > 1) {
      tieSum += t * (t - 1) * (2 * t + 5);
    }
  }

  const varS = (n * (n - 1) * (2 * n + 5) - tieSum) / 18;

  if (varS <= 0) return null;

  // Continuity-corrected Z
  let Z: number;
  if (S > 0) Z = (S - 1) / Math.sqrt(varS);
  else if (S < 0) Z = (S + 1) / Math.sqrt(varS);
  else Z = 0;

  const pValue = zTwoTailed(Z);

  // Kendall's tau
  const nPairs = (n * (n - 1)) / 2;
  const tau = S / nPairs;

  return { S, varS, Z, pValue, tau, n };
}

// ─── Trend direction ──────────────────────────────────────────────────────────

/**
 * Determine trend direction from a Mann–Kendall result.
 * Does not claim significance at p ≥ 0.05.
 */
export function trendDirection(
  mk: MannKendallResult,
  alpha = 0.05,
): TrendDirection {
  if (mk.pValue >= alpha) return "no-significant-trend";
  return mk.S > 0 ? "increasing" : "decreasing";
}

// ─── Seasonal fingerprint ─────────────────────────────────────────────────────

/**
 * Compute a Theil–Sen slope for each calendar month separately.
 *
 * These are exploratory month-specific estimates. Do not interpret each as an
 * independent significance claim.
 *
 * @param monthlyRecords Array of { year, month (1–12), value } objects.
 */
export function seasonalFingerprint(
  monthlyRecords: Array<{ year: number; month: number; value: number }>,
): SeasonalSlope[] {
  const byMonth = new Map<number, [number, number][]>();

  for (const rec of monthlyRecords) {
    if (rec.month < 1 || rec.month > 12) continue;
    if (!byMonth.has(rec.month)) byMonth.set(rec.month, []);
    byMonth.get(rec.month)!.push([rec.year, rec.value]);
  }

  const result: SeasonalSlope[] = [];
  for (let m = 1; m <= 12; m++) {
    const pairs = byMonth.get(m) ?? [];
    pairs.sort((a, b) => a[0] - b[0]);
    const ts = theilSenSlope(pairs);
    result.push({
      month: m,
      slope: ts?.slope ?? 0,
      n: pairs.length,
    });
  }

  return result;
}

// ─── Utility ──────────────────────────────────────────────────────────────────

/** Convert °C/year slope to °C/decade. */
export function perDecade(slopePerYear: number): number {
  return slopePerYear * 10;
}

// suppress unused-import warning for normalSfTwoTailed if not called elsewhere
void normalSfTwoTailed;
