// The reading for his voice on the lens: the text dim, the words read so far bright in a box laid exactly over it, each word read
// one text write; then that it was heard, or not. Its card through the stage and the renderer, as the app shows it.
import { describe, expect, it } from 'vitest';
import { READ_TEXT, READ_WORDS } from '@fidget/shared';
import type { Writer } from '../src/lane';
import { createRenderer, pretextMeasure, wordsShown } from '../src/renderer';
import { READING, motionFor, readChars, screenFor } from '../src/screens';
import { createStage } from '../src/stage';
import type { Art, Card, Level, Page } from '../src/types';
import { fakeClock } from './fake-clock';

const bytes = (s: string) => new TextEncoder().encode(s);
const art: Art = { frames: () => 3, pose: (p, f) => bytes(`pose ${p} ${f}`), mark: (m) => bytes(`mark ${m}`), meter: () => bytes('meter'), blank: () => bytes('blank') };
const AT = { now: new Date('2026-11-28T12:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
const reading = (read: number, more: Partial<Extract<Card, { k: 'reading' }>> = {}): Card => ({ k: 'reading', read, state: 'reading', ...more });

function lens() {
  const pages: Page[] = [];
  const texts: { id: number; name: string; text: string; level: Level }[] = [];
  const pageTexts = new Map<Page, number>();   // how many text writes had gone when each page went
  const writer: Writer = {
    page: async (p) => { const copy = structuredClone(p); pages.push(copy); pageTexts.set(copy, texts.length); },
    text: async (id, name, text, level) => void texts.push({ id, name, text, level }),
    picture: async () => undefined,
  };
  const clock = fakeClock();
  // The stage and the renderer as the app puts them together.
  const renderer = createRenderer(writer, art, pretextMeasure, { clock, freeze: (on) => stage.freeze(on), landed: () => stage.landed() });
  const stage = createStage({
    show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, AT), motion: motionFor, frames: () => 3,
    visible: (full) => wordsShown(pretextMeasure, full), caughtUp: renderer.caughtUp,
  });
  const settle = async (ms: number) => {
    for (let t = 0; t < ms; t += 10) {
      clock.advance(10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };
  const set = async (card: Card) => {
    stage.set(card);
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  /** What the glass shows of each text box, by name: the page's boxes, then every text write after it. */
  const glass = () => {
    const page = pages.at(-1)!;
    const on = new Map(page.texts.map((t) => [t.id, { name: t.name, text: t.text, level: t.level }]));
    const since = texts.length - (pageTexts.get(page) ?? 0);
    for (const t of texts.slice(texts.length - since)) on.set(t.id, { name: t.name, text: t.text, level: t.level });
    return new Map([...on.values()].map((t) => [t.name, t]));
  };
  return { pages, texts, set, settle, glass, page: () => pages.at(-1)! };
}

describe('the reading on the lens', () => {
  it('says what to do, shows the whole text dim and its hint, and Fidget listens', async () => {
    const l = lens();
    await l.set(reading(0));
    await l.settle(2000);
    const g = l.glass();
    expect(g.get('title')).toMatchObject({ text: READING.title, level: 2 });
    expect(g.get('words')?.text.replace(/\n/g, ' ')).toBe(READ_TEXT);
    expect(g.get('words')?.level).toBe(2);
    expect(g.get('read')?.text ?? '').toBe('');
    expect(g.get('hint')?.text).toBe('swipe: stop');
    expect(motionFor(reading(0))?.pose).toBe('hears');
  });

  it('lights each word read in place: the words read stand bright in their own box over the text, broken where its lines break', async () => {
    const l = lens();
    await l.set({ k: 'dark' });
    await l.settle(500);
    await l.set(reading(0));
    await l.settle(2000);
    const page = l.page();
    const words = page.texts.find((t) => t.name === 'words')!;
    const read = page.texts.find((t) => t.name === 'read')!;
    expect({ x: read.x, y: read.y, w: read.w, h: read.h }).toEqual({ x: words.x, y: words.y, w: words.w, h: words.h });
    expect(read.z).toBeGreaterThan(words.z);
    const pages = l.pages.length;
    for (const n of [3, 9, 16]) {
      await l.set(reading(n));
      await l.settle(600);
      const lit = l.glass().get('read')!;
      expect(lit.level).toBe(4);
      expect(lit.text.replace(/\n/g, ' ')).toBe(READ_TEXT.slice(0, readChars(n)));
      // each line of the bright words is the start of the same line of the text
      const shown = l.glass().get('words')!.text.split('\n');
      lit.text.split('\n').forEach((line, i) => expect(shown[i].startsWith(line)).toBe(true));
    }
    expect(l.pages.length).toBe(pages);   // a word read is a text write, never a page
  });

  it('then says it was heard, with Fidget pleased, on a page of its own: no bright words left over it', async () => {
    const l = lens();
    await l.set({ k: 'dark' });
    await l.settle(500);
    await l.set(reading(16));
    await l.settle(1500);
    await l.set({ k: 'reading', read: READ_WORDS.length, state: 'done' });
    await l.settle(1500);
    expect(l.page().texts.some((t) => t.name === 'read')).toBe(false);
    expect(l.glass().get('words')).toMatchObject({ text: READING.done, level: 4 });
    expect(motionFor({ k: 'reading', read: READ_WORDS.length, state: 'done' })?.pose).toBe('done');
  });

  it('missed: it says so, with a tap for once more where there is one, and Fidget lost', async () => {
    const l = lens();
    await l.set({ k: 'reading', read: 0, state: 'missed', again: true });
    await l.settle(1500);
    expect(l.glass().get('words')).toMatchObject({ text: READING.missed, level: 4 });
    expect(l.glass().get('hint')?.text).toBe('tap: once more  ·  swipe: close');
    expect(screenFor({ k: 'reading', read: 0, state: 'missed', again: true, skip: true }, AT).hint).toBe('tap: once more  ·  swipe: skip');
    expect(screenFor({ k: 'reading', read: 0, state: 'missed', skip: true }, AT).hint).toBe('swipe: skip');
    expect(screenFor({ k: 'reading', read: 0, state: 'missed' }, AT).hint).toBe('');
    expect(motionFor({ k: 'reading', read: 0, state: 'missed' })?.pose).toBe('lost');
  });

  it('missed with no try left: a tap does nothing there, so it asks nothing and says where to try again, on one line', async () => {
    for (const card of [{ k: 'reading', read: 0, state: 'missed' }, { k: 'reading', read: 0, state: 'missed', skip: true }] as const) {
      const s = screenFor(card, AT);
      expect(s.words.text).toBe('I missed that. Try again later, on the phone.');
      expect(s.words.text).not.toContain('?');
      expect(s.hint).not.toContain('tap');
    }
    // with a try left it asks, and its hint says how to answer
    const again = screenFor({ k: 'reading', read: 0, state: 'missed', again: true }, AT);
    expect([again.words.text, again.hint]).toEqual(['I missed that. Once more?', 'tap: once more  ·  swipe: close']);
    expect(pretextMeasure.width(READING.missedLast)).toBeLessThanOrEqual(560);
    const l = lens();
    await l.set({ k: 'reading', read: 0, state: 'missed' });
    await l.settle(1500);
    expect(l.glass().get('words')).toMatchObject({ text: READING.missedLast, level: 4 });
  });

  it('in the tour a swipe skips it, and the hint says so', () => {
    expect(screenFor(reading(0, { skip: true }), AT).hint).toBe('swipe: skip');
  });

  it('counts the characters of the text up to each word, and every word of it is one the follower counts', () => {
    expect(READ_TEXT.split(' ')).toHaveLength(READ_WORDS.length);
    expect(readChars(0)).toBe(0);
    expect(READ_TEXT.slice(0, readChars(3))).toBe('The north wind');
    expect(readChars(READ_WORDS.length)).toBe(READ_TEXT.length);
  });

  it('fits every hint in the hint\'s box by the lens\'s measure (356 px)', () => {
    for (const hint of [READING.skip, READING.stop, READING.again, READING.againTour]) expect(pretextMeasure.width(hint), hint).toBeLessThanOrEqual(356);
  });

  it('keeps to the lens\'s copy rules', () => {
    for (const line of [READING.title, READING.done, READING.missed, READING.skip, READING.stop, READING.again, READING.againTour]) {
      expect(line).not.toMatch(/\u2014|\bA\.?I\b|claude|model|the first/i);
    }
  });
});
