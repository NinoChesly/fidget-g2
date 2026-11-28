// @vitest-environment happy-dom
// The lens copy keeps words apart where the lens's measure tightens a space: after an r the lens gives the space 2 px
// less, since its own r leaves room at its right, and the phone face's r fills its width. Fakes only.
import { describe, expect, it } from 'vitest';
import { createMirror } from '../src/mirror';
import { pretextMeasure, type Measure } from '../src/renderer';
import type { Page, TextBox } from '../src/types';

// 8 px a letter and 5 a space; a space after an r is 2 px tighter, and one after a t is 1 px tighter
const width = (text: string): number => {
  let w = 0;
  const all = [...text];
  all.forEach((ch, i) => {
    w += ch === ' ' ? 5 : 8;
    if (ch === ' ' && all[i - 1] === 'r') w -= 2;
    if (ch === ' ' && all[i - 1] === 't') w -= 1;
  });
  return w;
};
const tight: Measure = { width, lines: (text, w) => Math.max(1, Math.ceil(width(text) / w)) };

const box = (text: string): TextBox => ({ id: 3, name: 'words', x: 8, y: 44, w: 560, h: 111, text, level: 4, z: 0 });
const page = (text: string): Page => ({ texts: [box(text)], pictures: [], menu: [] });
const num = (el: Element, name: string) => Number(el.getAttribute(name));

/** Each word of the box as drawn: its text, where it starts, how long it is set, and the room to the next word's start. */
function drawn(measure: Measure, text: string) {
  const m = createMirror(measure);
  m.page(page(text));
  const words = [...m.el.querySelectorAll('[data-id="3"] text')].map((w) => ({ text: w.textContent, x: num(w, 'x'), length: num(w, 'textLength'), y: num(w, 'y') }));
  return words.map((w, i) => {
    const next = words[i + 1];
    return { ...w, gap: next !== undefined && next.y === w.y ? next.x - (w.x + w.length) : null };
  });
}

describe('the lens copy, where the lens tightens a space', () => {
  it('a word gives up the pixels its gap is short of 6, from its own length: no word moves', () => {
    const words = drawn(tight, 'Order for me at ten');
    // every word starts where the lens's measure puts it
    expect(words.map((w) => w.x)).toEqual([8, 8 + 43, 8 + 43 + 27, 8 + 43 + 27 + 21, 8 + 43 + 27 + 21 + 20]);
    // "Order" and "for" end in an r: 8 a letter less 2 inside would leave 3 + 2 = 5 px, so each is set 1 px shorter
    expect(words.map((w) => [w.text, w.length, w.gap])).toEqual([
      ['Order', 37, 6], ['for', 21, 6], ['me', 14, 7], ['at', 14, 6], ['ten', 22, null],
    ]);
  });

  it('leaves a word alone where the gap is already 6 or more, and the last word of a line always', () => {
    expect(drawn(tight, 'in the hall').map((w) => [w.length, w.gap])).toEqual([[14, 7], [22, 7], [30, null]]);
    expect(drawn(tight, 'for').map((w) => w.length)).toEqual([22]);
  });

  it("by the lens's own measure, no two words of a line stand closer than 6 px", () => {
    const lines = [
      'Stuck in traffic, twenty minutes at least. Order for me?', 'How far away is the moon, actually?', 'Are you on your way?',
      'Six works for me. I can pick up the cake after lunch, first thing, for the florist.', 'tap or tell me to send  ·  swipe: drop it',
    ];
    for (const line of lines) {
      const words = drawn(pretextMeasure, line);
      expect(words.map((w) => w.text).join(' ').replace(/\s+/gu, ' ')).toBe(line.replace(/\s+/gu, ' '));
      for (const w of words) {
        if (w.gap !== null) expect(w.gap, `${w.text} in ${line}`).toBeGreaterThanOrEqual(6);
        // a word is never set more than 3 px shorter than the lens's 2 px inside its advance
        expect(w.length).toBeGreaterThanOrEqual(pretextMeasure.width(w.text ?? '') - 2 - 3);
      }
    }
  });
});
