// Small statistics for the bench: percentiles by linear interpolation between ranks.

/** The p-th percentile (p from 0 to 1) of the values, interpolating linearly. NaN for no values. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(Math.max(p, 0), 1) * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

export function summarize(values: number[]): { n: number; p50: number; p90: number; max: number } {
  return {
    n: values.length,
    p50: percentile(values, 0.5),
    p90: percentile(values, 0.9),
    max: values.length === 0 ? Number.NaN : Math.max(...values),
  };
}
