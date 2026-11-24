import { describe, expect, it } from 'vitest';
import { restAfter } from '../src/engine/stretch';

describe('the rest of a stretch of speech', () => {
  const taken = ['What', 'did', 'Sophia', 'say', 'about', 'the', 'venue?'];

  it('is the words after those taken', () => {
    expect(restAfter('What did Sophia say about the venue? Anyway, I was', taken)).toBe('Anyway, I was');
    expect(restAfter('What did Sophia say about the venue?', taken)).toBe('');
  });

  it('reads the taken words without case, marks or accents', () => {
    expect(restAfter('what did sophia say about the venue, anyway', taken)).toBe('anyway');
    expect(restAfter('What did Sóphia say about the venue anyway', taken)).toBe('anyway');
  });

  it('is null when speech to text has changed the taken words since', () => {
    expect(restAfter('What did Sophia say about the van? Anyway', taken)).toBeNull();
    expect(restAfter('What did Sophia say about', taken)).toBeNull();
  });
});
