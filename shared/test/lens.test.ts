import { describe, expect, it } from 'vitest';
import { readMs } from '../src/lens';

describe('readMs', () => {
  it('is 6 s and 60 ms a character, from 8 to 25 s, counting runs of space as one', () => {
    expect(readMs([])).toBe(8000);
    expect(readMs(['x'.repeat(50)])).toBe(9000);
    expect(readMs(['  a   b  ', 'x'.repeat(47)])).toBe(9000);
    expect(readMs(['x'.repeat(400)])).toBe(25_000);
  });
});
