import { describe, expect, it } from 'vitest';
import { readMs, whisperMs } from '../src/lens';

describe('readMs', () => {
  it('is 6 s and 60 ms a character, from 8 to 25 s, counting runs of space as one', () => {
    expect(readMs([])).toBe(8000);
    expect(readMs(['x'.repeat(50)])).toBe(9000);
    expect(readMs(['  a   b  ', 'x'.repeat(47)])).toBe(9000);
    expect(readMs(['x'.repeat(400)])).toBe(25_000);
  });
});

describe('whisperMs', () => {
  it('is 4 s and 50 ms a character of the answer, from 6 to 14 s, counting runs of space as one', () => {
    expect(whisperMs('1989.')).toBe(6000);
    expect(whisperMs('x'.repeat(40))).toBe(6000);
    expect(whisperMs('x'.repeat(60))).toBe(7000);
    expect(whisperMs(`  ${'x'.repeat(30)}   ${'x'.repeat(29)}  `)).toBe(7000);
    expect(whisperMs('x'.repeat(200))).toBe(14_000);
  });
});
