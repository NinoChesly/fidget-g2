// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Mirror } from '../src/mirror';
import type { Measure } from '../src/renderer';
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
    expect(sampleCard('P2', NOW, 'always')).toMatchObject({ k: 'answer', person: { name: 'Sophia Lind', network: 'slack' }, text: 'They loved it. Stage on the east wall.' });
    expect(sampleCard('P3', NOW, 'always')).toEqual({ k: 'whisper', asked: 'How far away is the moon?', text: 'About 384,000 km.', state: 'whole' });
    expect(sampleCard('P4', NOW, 'always')).toMatchObject({ k: 'tour', title: 'Fidget', lead: 'Listening.', hint: 'up: today  ·  tap: close' });
    expect(sampleCard('P4', NOW, 'hold')).toMatchObject({ lead: 'Hold to talk.' });
  });

  it('dates Sophia\'s message yesterday at 23:43', () => {
    const c = sampleCard('P2', NOW, 'always');
    if (c.k !== 'answer' || c.source === null) throw new Error('no source');
    const at = new Date(c.source.at);
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([24, 23, 43]);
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
    expect(sample.texts.get(7)?.text).toBe('tap: send  ·  swipe: drop it');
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
