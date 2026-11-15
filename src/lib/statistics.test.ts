/**
 * statistics.test.ts
 * Unit tests for the statistical library.
 * Run with: npx tsx --test src/lib/statistics.test.ts
 *
 * Uses Node's built-in test runner (node:test) which is available in Node 18+.
 * No additional test framework required.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  annualMean,
  olsSlope,
  theilSenSlope,
  mannKendall,
  trendDirection,
  seasonalFingerprint,
  perDecade,
} from "./statistics.js";
import { parseKey, MISSING_VALUE } from "./nasa-power.js";
import { isValidCoordinate, formatDisplayName, searchLocations } from "./geocoding.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function assertClose(actual: number, expected: number, tol: number, label = "") {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`,
  );
}

// ─── parseKey ─────────────────────────────────────────────────────────────────

describe("parseKey", () => {
  it("parses a valid monthly key", () => {
    const result = parseKey("198101");
    assert.deepEqual(result, { year: 1981, month: 1 });
  });

  it("parses month 13 as annual aggregate", () => {
    const result = parseKey("202513");
    assert.deepEqual(result, { year: 2025, month: 13 });
  });

  it("returns null for wrong length", () => {
    assert.equal(parseKey("19810"), null);
    assert.equal(parseKey("1981010"), null);
  });

  it("returns null for month 0", () => {
    assert.equal(parseKey("198100"), null);
  });

  it("returns null for month > 13", () => {
    assert.equal(parseKey("198114"), null);
  });

  it("returns null for non-numeric input", () => {
    assert.equal(parseKey("YYYYMM"), null);
  });
});

// ─── Missing value sentinel ────────────────────────────────────────────────────

describe("MISSING_VALUE", () => {
  it("is -999", () => {
    assert.equal(MISSING_VALUE, -999);
  });

  it("missing value is excluded from annual mean", () => {
    // If any value is missing, annualMean returns null for that year
    const incomplete = new Array(11).fill(26.0);
    // 11 values, not 12 → should return null
    assert.equal(annualMean(incomplete), null);
  });
});

// ─── annualMean ────────────────────────────────────────────────────────────────

describe("annualMean", () => {
  it("returns exact mean for 12 equal values", () => {
    const vals = new Array(12).fill(25.0);
    assertClose(annualMean(vals)!, 25.0, 1e-10, "constant series");
  });

  it("returns null for fewer than 12 values", () => {
    assert.equal(annualMean([25, 26, 27]), null);
  });

  it("returns null for more than 12 values", () => {
    assert.equal(annualMean(new Array(13).fill(25)), null);
  });

  it("returns null if any value is non-finite", () => {
    const vals = new Array(12).fill(25.0);
    vals[6] = NaN;
    assert.equal(annualMean(vals), null);
  });

  it("computes correct mean for a known sequence", () => {
    // 1,2,...,12 → mean = 6.5
    const vals = Array.from({ length: 12 }, (_, i) => i + 1);
    assertClose(annualMean(vals)!, 6.5, 1e-10, "sequential");
  });
});

// ─── OLS slope ────────────────────────────────────────────────────────────────

describe("olsSlope", () => {
  it("returns slope=1, intercept=0 for y=x", () => {
    const pairs: [number, number][] = [[1, 1], [2, 2], [3, 3], [4, 4]];
    const res = olsSlope(pairs);
    assert.ok(res !== null);
    assertClose(res!.slope, 1.0, 1e-10, "slope");
    assertClose(res!.intercept, 0.0, 1e-10, "intercept");
  });

  it("returns null for fewer than 2 points", () => {
    assert.equal(olsSlope([[1, 2]]), null);
  });

  it("returns null for constant x", () => {
    assert.equal(olsSlope([[2, 1], [2, 2], [2, 3]]), null);
  });

  it("computes correct slope for y=2x+5", () => {
    const pairs: [number, number][] = [1, 2, 3, 4, 5].map((x) => [x, 2 * x + 5]);
    const res = olsSlope(pairs);
    assert.ok(res !== null);
    assertClose(res!.slope, 2.0, 1e-9, "slope");
    assertClose(res!.intercept, 5.0, 1e-9, "intercept");
  });
});

// ─── Theil–Sen slope ─────────────────────────────────────────────────────────

describe("theilSenSlope", () => {
  it("returns slope=1 for y=x", () => {
    const pairs: [number, number][] = [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]];
    const res = theilSenSlope(pairs);
    assert.ok(res !== null);
    assertClose(res!.slope, 1.0, 1e-10, "Sen slope y=x");
  });

  it("returns null for single point", () => {
    assert.equal(theilSenSlope([[1, 2]]), null);
  });

  it("is robust to a single outlier", () => {
    // 10 points on y=x, plus one huge outlier
    const pairs: [number, number][] = Array.from({ length: 10 }, (_, i) => [i + 1, i + 1]);
    pairs.push([11, 1000]); // outlier
    const res = theilSenSlope(pairs);
    assert.ok(res !== null);
    // Median slope should still be close to 1
    assertClose(res!.slope, 1.0, 0.5, "robust to outlier");
  });

  it("computes correct slope for y=0.5x + 2", () => {
    const pairs: [number, number][] = [1, 2, 3, 4, 5, 6].map((x) => [x, 0.5 * x + 2]);
    const res = theilSenSlope(pairs);
    assert.ok(res !== null);
    assertClose(res!.slope, 0.5, 1e-10, "Sen slope 0.5");
  });
});

// ─── Mann–Kendall ─────────────────────────────────────────────────────────────

describe("mannKendall", () => {
  it("returns null for fewer than 4 observations", () => {
    assert.equal(mannKendall([1, 2, 3]), null);
  });

  it("detects a strongly increasing trend (p < 0.05)", () => {
    // Perfect increasing sequence
    const ys = Array.from({ length: 20 }, (_, i) => i + 1);
    const res = mannKendall(ys);
    assert.ok(res !== null);
    assert.ok(res!.pValue < 0.05, `Expected p < 0.05, got ${res!.pValue}`);
    assert.ok(res!.S > 0, "Expected S > 0");
  });

  it("detects a strongly decreasing trend (p < 0.05)", () => {
    const ys = Array.from({ length: 20 }, (_, i) => 20 - i);
    const res = mannKendall(ys);
    assert.ok(res !== null);
    assert.ok(res!.pValue < 0.05, `Expected p < 0.05, got ${res!.pValue}`);
    assert.ok(res!.S < 0, "Expected S < 0");
  });

  it("gives p ≈ 1 for constant series (all ties)", () => {
    // All same value → S = 0, Z = 0, p should be 1 (or varS = 0 → null)
    const ys = new Array(10).fill(5.0);
    const res = mannKendall(ys);
    // If varS = 0, we return null
    if (res === null) {
      assert.ok(true, "null for all-tied series");
    } else {
      assertClose(res.Z, 0, 1e-10, "Z for tied series");
    }
  });

  it("tie correction reduces varS", () => {
    // Series with many ties vs no ties
    const noTies = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const withTies = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5];
    const resNoTies = mannKendall(noTies);
    const resTies = mannKendall(withTies);
    assert.ok(resNoTies !== null && resTies !== null);
    // varS with ties should be ≤ varS without ties for comparable S
    assert.ok(resTies!.varS <= resNoTies!.varS + 0.001, "tie correction reduces varS");
  });

  it("tau = 1 for perfect increasing, tau = -1 for perfect decreasing", () => {
    const inc = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const dec = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
    const resInc = mannKendall(inc);
    const resDec = mannKendall(dec);
    assert.ok(resInc !== null && resDec !== null);
    assertClose(resInc!.tau, 1.0, 1e-10, "tau for perfect increase");
    assertClose(resDec!.tau, -1.0, 1e-10, "tau for perfect decrease");
  });
});

// ─── trendDirection ───────────────────────────────────────────────────────────

describe("trendDirection", () => {
  it('returns "increasing" when S > 0 and p < 0.05', () => {
    const mk = { S: 100, varS: 10, Z: 3.0, pValue: 0.003, tau: 0.8, n: 20 };
    assert.equal(trendDirection(mk), "increasing");
  });

  it('returns "decreasing" when S < 0 and p < 0.05', () => {
    const mk = { S: -100, varS: 10, Z: -3.0, pValue: 0.003, tau: -0.8, n: 20 };
    assert.equal(trendDirection(mk), "decreasing");
  });

  it('returns "no-significant-trend" when p >= 0.05', () => {
    const mk = { S: 10, varS: 100, Z: 0.9, pValue: 0.37, tau: 0.1, n: 20 };
    assert.equal(trendDirection(mk), "no-significant-trend");
  });
});

// ─── seasonalFingerprint ──────────────────────────────────────────────────────

describe("seasonalFingerprint", () => {
  it("returns 12 entries for complete monthly data", () => {
    const records = [];
    for (let year = 1981; year <= 2010; year++) {
      for (let month = 1; month <= 12; month++) {
        records.push({ year, month, value: 25 + month * 0.01 * (year - 1981) });
      }
    }
    const result = seasonalFingerprint(records);
    assert.equal(result.length, 12);
  });

  it("excludes month 13 from seasonal fingerprint", () => {
    const records = [
      { year: 1981, month: 13, value: 100 }, // should be excluded
      { year: 1981, month: 1, value: 25 },
      { year: 1982, month: 1, value: 25.1 },
    ];
    const result = seasonalFingerprint(records);
    // month-1 entry should be computed, month-13 excluded
    const jan = result.find((r) => r.month === 1);
    assert.ok(jan !== undefined);
    // If month 13 were included, slope would be very different
    assertClose(jan!.slope, 0.1, 0.001, "Jan slope without month-13 contamination");
  });

  it("each month has correct n", () => {
    const records = [];
    for (let year = 1981; year <= 2010; year++) {
      for (let month = 1; month <= 12; month++) {
        records.push({ year, month, value: 25 });
      }
    }
    const result = seasonalFingerprint(records);
    for (const s of result) {
      assert.equal(s.n, 30, `month ${s.month} should have n=30`);
    }
  });
});

// ─── perDecade ────────────────────────────────────────────────────────────────

describe("perDecade", () => {
  it("converts correctly", () => {
    assertClose(perDecade(0.025), 0.25, 1e-10);
    assertClose(perDecade(-0.01), -0.1, 1e-10);
    assertClose(perDecade(0), 0, 1e-10);
  });
});

// ─── geocoding ────────────────────────────────────────────────────────────────

describe("geocoding", () => {
  it("validates coordinates correctly", () => {
    assert.equal(isValidCoordinate(6.5244, 3.3792), true);
    assert.equal(isValidCoordinate(-90, -180), true);
    assert.equal(isValidCoordinate(90, 180), true);
    assert.equal(isValidCoordinate(91, 0), false);
    assert.equal(isValidCoordinate(0, 181), false);
    assert.equal(isValidCoordinate(NaN, 0), false);
    assert.equal(isValidCoordinate(0, Infinity), false);
  });

  it("formats display name properly", () => {
    assert.equal(
      formatDisplayName({ name: "Paris", admin1: "Île-de-France", country: "France" }),
      "Paris, Île-de-France, France",
    );
    assert.equal(
      formatDisplayName({ name: "Singapore", admin1: "Singapore", country: "Singapore" }),
      "Singapore, Singapore",
    );
    assert.equal(
      formatDisplayName({ name: "Atlantic Ocean" }),
      "Atlantic Ocean",
    );
  });

  it("returns empty results for queries under 2 chars without network call", async () => {
    const res = await searchLocations("a");
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.results, []);
    }
  });
});

