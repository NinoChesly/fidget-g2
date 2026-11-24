import { describe, expect, it } from 'vitest';
import { worldHonoured } from '../src/engine/world';

const named = (p: number) => ({ named: { noul: p } });

describe('whether a line about the world is honoured', () => {
  it('is, for a line that was held or typed, whatever the judge says of his name', () => {
    expect(worldHonoured({ answers: {}, held: true })).toBe(true);
    expect(worldHonoured({ answers: named(0), held: true })).toBe(true);
  });

  it('is, for an overheard line that speaks to Fidget by name at 0.6 or more', () => {
    expect(worldHonoured({ answers: named(0.6), held: false })).toBe(true);
    expect(worldHonoured({ answers: named(0.95), held: false })).toBe(true);
  });

  it('is not, for an overheard line that does not, or when the judge gave no answer for his name', () => {
    expect(worldHonoured({ answers: named(0.59), held: false })).toBe(false);
    expect(worldHonoured({ answers: {}, held: false })).toBe(false);
    expect(worldHonoured({ answers: { named: 'yes' }, held: false })).toBe(false);
  });
});
