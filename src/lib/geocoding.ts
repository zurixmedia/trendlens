/**
 * geocoding.ts
 * Client for Open-Meteo Geocoding API.
 * Docs: https://open-meteo.com/en/docs/geocoding-api
 */

export interface GeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  countryCode?: string;
  admin1?: string;
  displayName: string;
}

interface OpenMeteoItem {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
}

interface OpenMeteoResponse {
  results?: OpenMeteoItem[];
}

export type GeocodingResponse =
  | { ok: true; results: GeocodingResult[] }
  | { ok: false; error: string };

const GEOCODING_BASE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const TIMEOUT_MS = 10_000;

export function formatDisplayName(item: {
  name: string;
  admin1?: string;
  country?: string;
}): string {
  const parts = [item.name];
  if (item.admin1 && item.admin1 !== item.name) {
    parts.push(item.admin1);
  }
  if (item.country) {
    parts.push(item.country);
  }
  return parts.join(", ");
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export async function searchLocations(
  query: string,
  count = 5,
  signal?: AbortSignal,
): Promise<GeocodingResponse> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { ok: true, results: [] };
  }

  const url = `${GEOCODING_BASE_URL}?name=${encodeURIComponent(trimmed)}&count=${count}&language=en&format=json`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    // Chain with caller's signal if passed
    if (signal) {
      signal.addEventListener("abort", () => controller.abort(), { once: true });
    }

    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      return {
        ok: false,
        error: `Geocoding service returned HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as OpenMeteoResponse;

    if (!data.results || !Array.isArray(data.results)) {
      return { ok: true, results: [] };
    }

    const validated: GeocodingResult[] = [];

    for (const item of data.results) {
      if (
        typeof item.name === "string" &&
        isValidCoordinate(item.latitude, item.longitude)
      ) {
        validated.push({
          id: item.id,
          name: item.name,
          latitude: item.latitude,
          longitude: item.longitude,
          country: item.country,
          countryCode: item.country_code,
          admin1: item.admin1,
          displayName: formatDisplayName(item),
        });
      }
    }

    return { ok: true, results: validated.slice(0, count) };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, error: "Search request timed out" };
    }
    return {
      ok: false,
      error: `Network error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

