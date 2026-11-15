export interface TrendAnalysisResult {
  trend: "warming" | "cooling" | "stable";
  ratePerDecade: number;
  confidence?: number;
}

export function analyzeTrend(data: { date: string; value: number }[]): TrendAnalysisResult {
  // Placeholder implementation for trend analysis
  return {
    trend: "stable",
    ratePerDecade: 0,
  };
}
