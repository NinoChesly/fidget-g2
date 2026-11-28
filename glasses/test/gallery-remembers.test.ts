// The gallery's answers from a note: the line under each is counted back from the clock, so the answer itself names no day
// by the clock (no "tomorrow", no "today"), and the birthday it tells is the one the other cards tell.
import { describe, expect, it } from 'vitest';
import { GALLERY_PARTS } from '../src/script';

const answers = (part: string) => GALLERY_PARTS[part]().flatMap((x) => ('show' in x && x.show.k === 'answer' ? [x.show] : []));

describe("the gallery's answers from a note", () => {
  it('never name a day by the clock, which their heard line moves with', () => {
    const all = [...answers('remembers'), ...answers('knows')];
    expect(all.length).toBeGreaterThan(0);
    for (const a of all) {
      expect(a.heard).toBeDefined();
      expect(a.text).not.toMatch(/\b(?:tomorrow|today|yesterday|tonight)\b/iu);
    }
  });

  it("tell Leo's birthday as the other cards do", () => {
    expect(answers('remembers')[0].text).toBe('Monday, 14 December.');
    expect(answers('knows')[0].text).toBe('Monday, 14 December.');
  });
});
