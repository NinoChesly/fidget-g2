// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Mirror } from '../src/mirror';
import type { Measure } from '../src/renderer';
import { screenFor } from '../src/screens';
import { createLensCard, sampleCard } from '../src/tour-lens';
import type { Art, Level, Page } from '../src/types';

const measure: Measure = { width: (t) => [...t].length * 8, lines: (t, w) => Math.max(1, Math.ceil(([...t].length * 8) / w)) };
const bytes = (s: string) => new TextEncoder().encode(s);
const art: Art = { frames: () => 2, pose: (p, f) => bytes(`pose ${p} ${f}`), mark: (m) => bytes(`mark ${m}`), meter: () => bytes('meter'), blank: () => bytes('blank') };
const NOW = new Date('2026-11-25T12:00:00').getTime();
const MENU = [{ id: 1, name: 'Off the record' }];

function mirror() {
  const calls: string[] = [];
  const pages: Page[] = [];
  const texts = new Map<number, { text: string; level: Level }>();
  const m: Mirror = {
    el: document.createElement('div'),
    page(p) {
      calls.push('page');
      pages.push(p);
      for (const t of p.texts) texts.set(t.id, { text: t.text, level: t.level });
    },
    text(id, text, level) {
      calls.push(`text ${id}`);
      texts.set(id, { text, level });
    },
    picture(id) {
      calls.push(`picture ${id}`);
    },
    dark() {
      calls.push('dark');
    },
  };
  return { m, calls, pages, texts };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the lens card on the phone', () => {
  it('has the sample inbox\'s people in its sample cards, as the design draws them', () => {
    expect(sampleCard('P1', NOW, 'always')).toEqual({ k: 'draft', id: 'sample', person: { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 }, text: 'Running ten minutes late, sorry!', state: 'waiting' });
    expect(sampleCard('P2', NOW, 'always')).toMatchObject({ k: 'answer', person: { name: 'Sophia Lind', network: 'telegram' }, text: 'The old boathouse on Rantatie, doors at seven.' });
    expect(sampleCard('P3', NOW, 'always')).toEqual({ k: 'whisper', asked: 'How far away is the moon?', text: 'About 384,000 km.', state: 'whole' });
    expect(sampleCard('P4', NOW, 'always')).toMatchObject({ k: 'tour', title: 'Fidget', lead: 'Listening.', hint: 'tap: close  ·  up: today' });
    expect(sampleCard('P4', NOW, 'hold')).toMatchObject({ lead: 'Hold to talk.' });
  });

  it('has a promise as he caught it on P3b: not asked for, whole, Mia\'s photos, due an hour from now', () => {
    expect(sampleCard('P3b', NOW, 'always')).toEqual({
      k: 'pledge', id: 'sample', said: "I'll send you the photos in an hour.", text: 'Send Mia the photos.', due: new Date(NOW + 3_600_000).toISOString(), asked: false, state: 'whole',
    });
    expect(sampleCard('P3b', NOW, 'hold')).toEqual(sampleCard('P3b', NOW, 'always'));
  });

  it('says the promise comes back in an hour at any hour of the day, with its hint and Fidget writing it down', () => {
    for (const zone of ['UTC', 'Europe/Helsinki', 'America/Los_Angeles'])
      for (let h = 0; h < 24; h++) {
        const now = new Date('2026-11-25T00:30:00Z').getTime() + h * 3_600_000;
        const s = screenFor(sampleCard('P3b', now, 'always'), { now: new Date(now), zone, listen: 'always', record: false });
        expect(s.under.text, `${zone} ${h}`).toBe("└  I'll remind you in an hour");
        expect(s.hint).toBe('swipe: not a promise');
        expect([s.title.text, s.title.level, s.title.mark, s.words.text, s.words.level]).toEqual(['Fidget', 1, null, 'Send Mia the photos.', 4]);
        expect(s.fidget?.pose).toBe('todo');
      }
  });

  it('draws the promise on its own copy of the lens, never on the live one', async () => {
    const live = mirror();
    const sample = mirror();
    const card = createLensCard({ live: live.m, sample: sample.m, art, measure, now: () => NOW, zone: 'UTC', menu: () => MENU });
    card.show('P3b', 'always');
    await settle();
    expect(live.calls).toEqual([]);
    expect(sample.texts.get(1)).toEqual({ text: 'Fidget', level: 1 });
    expect(sample.texts.get(3)).toEqual({ text: 'Send Mia the photos.', level: 4 });
    expect(sample.texts.get(4)?.text.split('\n').at(-1)).toBe("└  I'll remind you in an hour");
    expect(sample.texts.get(7)?.text).toBe('swipe: not a promise');
    expect(sample.m.el.hidden).toBe(false);
  });

  it('dates Sophia\'s message two days ago at 12:05, as the sample inbox sends it', () => {
    const c = sampleCard('P2', NOW, 'always');
    if (c.k !== 'answer' || c.source === null) throw new Error('no source');
    const at = new Date(c.source.at);
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([23, 12, 5]);
  });

  it('draws a screen\'s sample card on its own copy of the lens, never on the live one', async () => {
    const live = mirror();
    const sample = mirror();
    const card = createLensCard({ live: live.m, sample: sample.m, art, measure, now: () => NOW, zone: 'UTC', menu: () => MENU });
    card.show('P1', 'always');
    await settle();
    expect(live.calls).toEqual([]);
    expect(sample.calls[0]).toBe('page');
    expect(sample.texts.get(1)?.text).toContain('To Mia');
    expect(sample.texts.get(3)?.text).toBe('Running ten minutes late, sorry!');
    expect(sample.texts.get(7)?.text).toBe('tap or tell me to send  ·  swipe: drop it');
    expect(sample.m.el.hidden).toBe(false);
    expect(live.m.el.hidden).toBe(true);
  });

  it('draws the splash, its pictures and its line, on the copy', () => {
    const live = mirror();
    const sample = mirror();
    const card = createLensCard({ live: live.m, sample: sample.m, art, measure, now: () => NOW, zone: 'UTC', menu: () => MENU });
    card.show('splash', 'always');
    expect(sample.calls).toEqual(['page', 'picture 24', 'picture 25', 'text 1']);
    expect(sample.texts.get(1)).toEqual({ text: "Say it. I'll handle it.", level: 2 });
  });

  it('shows the live lens for P5 and the glasses part', () => {
    const live = mirror();
    const sample = mirror();
    const card = createLensCard({ live: live.m, sample: sample.m, art, measure, now: () => NOW, zone: 'UTC', menu: () => MENU });
    card.show('P3', 'always');
    card.show('live', 'always');
    expect(live.m.el.hidden).toBe(false);
    expect(sample.m.el.hidden).toBe(true);
    expect(card.el.contains(live.m.el) && card.el.contains(sample.m.el)).toBe(true);
  });
});
