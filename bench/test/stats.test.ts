import { describe, expect, it } from 'vitest';
import { percentile, summarize } from '../stats.ts';

describe('stats', () => {
  it('finds percentiles by interpolation', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([1, 2, 3, 4], 0.9)).toBeCloseTo(3.7);
    expect(Number.isNaN(percentile([], 0.5))).toBe(true);
  });
  it('summarizes', () => expect(summarize([10, 20, 30])).toEqual({ n: 3, p50: 20, p90: 28, max: 30 }));
});
