/**
 * nasa-power.ts
 * Client for NASA POWER monthly T2M data.
 * Docs: https://power.larc.nasa.gov/docs/services/api/
 * Data is derived from MERRA-2 atmospheric reanalysis.
 */

export const NASA_POWER_BASE_URL = "https://power.larc.nasa.gov/api/temporal/monthly/point";
export const MISSING_VALUE = -999;
export const MONTHS_PER_YEAR = 12;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Location {
  name: string;
  latitude: number;
  longitude: number;
}

/** A single validated monthly observation */
export interface MonthlyRecord {
  year: number;
  month: number; // 1–12
  /** Temperature in °C */
  value: number;
}

/** A single validated annual aggregate (month-13) from NASA */
export interface AnnualRecord {
  year: number;
  /** Annual mean temperature in °C as reported by NASA */
  nasaAnnualMean: number;
  /** Annual mean calculated from 12 monthly values in °C */
  calculatedMean: number;
  /** Absolute difference between NASA and calculated annual means */
  discrepancy: number;
}

export interface PowerApiResponse {
  properties: {
    parameter: {
      T2M: Record<string, number>;
    };
  };
}

export interface LocationData {
  location: Location;
  monthly: MonthlyRecord[];
  annual: AnnualRecord[];
  /** ISO timestamp of a successful fetch */
  fetchedAt: string;
  /** Number of missing monthly values skipped */
  missingCount: number;
  /** Validation warnings */
  warnings: string[];
}

export interface FetchError {
  kind: "http" | "timeout" | "parse" | "incomplete" | "api";
  message: string;
  statusCode?: number;
}

export type FetchResult = { ok: true; data: LocationData } | { ok: false; error: FetchError };

// ─── Locations ────────────────────────────────────────────────────────────────

export const LOCATIONS: Location[] = [
  { name: "Lagos", latitude: 6.5244, longitude: 3.3792 },
  { name: "Kano", latitude: 12.0022, longitude: 8.592 },
];

// ─── Parsing ──────────────────────────────────────────────────────────────────

/**
 * Parse a YYYYMM key from NASA POWER.
 * Returns { year, month } where month is 1–13.
 * Month 13 is NASA's annual aggregate; never treat it as a calendar month.
 */
export function parseKey(key: string): { year: number; month: number } | null {
  if (key.length !== 6) return null;
  const year = parseInt(key.slice(0, 4), 10);
  const month = parseInt(key.slice(4, 6), 10);
  if (isNaN(year) || isNaN(month)) return null;
  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 13) return null;
  return { year, month };
}

/** Numerical tolerance for comparing calculated vs NASA annual means (°C) */
export const ANNUAL_MEAN_TOLERANCE = 0.05;

function buildUrl(location: Location, start: number, end: number): string {
  const params = new URLSearchParams({
    parameters: "T2M",
    community: "SB",
    longitude: String(location.longitude),
    latitude: String(location.latitude),
    start: String(start),
    end: String(end),
    format: "JSON",
  });
  return `${NASA_POWER_BASE_URL}?${params.toString()}`;
}

function parseAndValidate(
  raw: PowerApiResponse,
  location: Location,
): Omit<LocationData, "fetchedAt"> {
  const t2m = raw.properties?.parameter?.T2M;
  if (!t2m || typeof t2m !== "object") {
    throw { kind: "parse", message: "T2M parameter missing in API response" } as FetchError;
  }

  const monthlyByYear = new Map<number, (number | null)[]>();
  const nasaAnnualByYear = new Map<number, number>();
  let missingCount = 0;

  for (const [key, rawValue] of Object.entries(t2m)) {
    const parsed = parseKey(key);
    if (!parsed) continue;
    const { year, month } = parsed;
    const value = Number(rawValue);

    if (value === MISSING_VALUE || isNaN(value)) {
      missingCount++;
      if (month <= MONTHS_PER_YEAR) {
        if (!monthlyByYear.has(year)) monthlyByYear.set(year, new Array(12).fill(null));
        monthlyByYear.get(year)![month - 1] = null;
      }
      continue;
    }

    if (month === 13) {
      nasaAnnualByYear.set(year, value);
    } else {
      if (!monthlyByYear.has(year)) monthlyByYear.set(year, new Array(12).fill(null));
      monthlyByYear.get(year)![month - 1] = value;
    }
  }

  const monthly: MonthlyRecord[] = [];
  const annual: AnnualRecord[] = [];
  const warnings: string[] = [];

  const years = Array.from(monthlyByYear.keys()).sort((a, b) => a - b);

  for (const year of years) {
    const monthVals = monthlyByYear.get(year)!;
    const validMonthly = monthVals.filter((v): v is number => v !== null);

    // Emit individual monthly records
    for (let m = 0; m < 12; m++) {
      if (monthVals[m] !== null) {
        monthly.push({ year, month: m + 1, value: monthVals[m]! });
      }
    }

    // Compute annual record if we have all 12 months
    if (validMonthly.length === 12) {
      const calculatedMean = validMonthly.reduce((s, v) => s + v, 0) / 12;
      const nasaAnnualMean = nasaAnnualByYear.get(year);

      if (nasaAnnualMean !== undefined) {
        const discrepancy = Math.abs(calculatedMean - nasaAnnualMean);
        if (discrepancy > ANNUAL_MEAN_TOLERANCE) {
          warnings.push(
            `${location.name} ${year}: calculated annual mean ${calculatedMean.toFixed(3)} °C vs NASA ${nasaAnnualMean.toFixed(3)} °C (Δ=${discrepancy.toFixed(3)} °C, tolerance=${ANNUAL_MEAN_TOLERANCE} °C)`,
          );
        }
        annual.push({ year, calculatedMean, nasaAnnualMean, discrepancy });
      } else {
        annual.push({ year, calculatedMean, nasaAnnualMean: calculatedMean, discrepancy: 0 });
      }
    } else if (validMonthly.length > 0) {
      warnings.push(
        `${location.name} ${year}: only ${validMonthly.length}/12 months available; year excluded from annual analysis.`,
      );
    }
  }

  return { location, monthly, annual, missingCount, warnings };
}

// ─── Fetch ────────────────────────────────────────────────────────────────────

const FETCH_TIMEOUT_MS = 30_000;

export async function fetchLocationData(
  location: Location,
  start = 1981,
  end = 2025,
): Promise<FetchResult> {
  const url = buildUrl(location, start, end);

  let response: Response;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      response = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      error: {
        kind: isTimeout ? "timeout" : "http",
        message: isTimeout
          ? `Request timed out after ${FETCH_TIMEOUT_MS / 1000}s`
          : `Network error: ${String(err)}`,
      },
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      error: {
        kind: "http",
        message: `HTTP ${response.status} ${response.statusText}`,
        statusCode: response.status,
      },
    };
  }

  let raw: PowerApiResponse;
  try {
    raw = (await response.json()) as PowerApiResponse;
  } catch {
    return {
      ok: false,
      error: { kind: "parse", message: "Invalid JSON in API response" },
    };
  }

  try {
    const validated = parseAndValidate(raw, location);
    return {
      ok: true,
      data: { ...validated, fetchedAt: new Date().toISOString() },
    };
  } catch (err) {
    const fe = err as FetchError;
    return {
      ok: false,
      error: { kind: fe.kind ?? "parse", message: fe.message ?? String(err) },
    };
  }
}

export async function fetchAllLocations(
  start = 1981,
  end = 2025,
): Promise<Map<string, FetchResult>> {
  const results = await Promise.all(LOCATIONS.map((loc) => fetchLocationData(loc, start, end)));
  return new Map(LOCATIONS.map((loc, i) => [loc.name, results[i]]));
}
