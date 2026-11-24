import { describe, expect, it } from 'vitest';
import { quoted } from '../src/quote';

describe('quoted', () => {
  it('turns the quote marks inside into plain ones', () => expect(quoted('a » b « c')).toBe('«a " b " c»'));
  it('collapses whitespace and trims', () => expect(quoted('  one\n\ttwo   three ')).toBe('«one two three»'));
  it('quotes an empty text', () => expect(quoted('   ')).toBe('«»'));
});
