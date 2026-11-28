// @vitest-environment happy-dom
// The phone page's look, read from its stylesheet: the quiet grey can be read on both grounds, the privacy list keeps its
// card's padding, Home's small cards keep their height when something comes, and a promise runs to two lines.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { mountPhone, type PhoneState } from '../src/phone';
import type { Art, TrailEntry } from '../src/types';

const css = readFileSync(fileURLToPath(import.meta.url).replace(/test\/phone-look\.test\.ts$/, 'src/phone.css'), 'utf8');
const token = (name: string): string => (new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`, 'i').exec(css)?.[1] ?? '').toLowerCase();
/** The declarations of every rule whose selector list is exactly `selector`. */
const rules = (selector: string): string[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim() === selector).map((m) => m[2]);

function luminance(hex: string): number {
  const part = (i: number): number => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}
const contrast = (a: string, b: string): number => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

describe('the quiet grey', () => {
  it('meets 4.5 to 1 on the white of a card and on the page under the cards', () => {
    expect(token('quiet')).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrast(token('quiet'), token('ground'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('quiet'), token('page'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('What Fidget hears and keeps', () => {
  it('keeps the padding of its card: no later rule takes it away', () => {
    const all = rules('.fp-keeps');
    expect(all.some((body) => /padding:\s*0 16px 16px;/.test(body))).toBe(true);
    expect(all.filter((body) => /padding:/.test(body))).toHaveLength(1);
  });
});

describe("Home's small cards", () => {
  const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
  const NOW = new Date('2026-11-25T12:00:00+02:00');
  const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
  const turn: TrailEntry = { at: NOW.toISOString(), said: "When is Leo's birthday?", who: null, net: null, text: 'Monday, 14 December.', kind: 'answer' };

  it('make See today and See all the whole card, laid over it, so a card has no row for them and is no taller; the tick stays above', () => {
    const [see] = rules('.fp-see');
    expect(see).toMatch(/position:\s*absolute;/);
    expect(see).toMatch(/inset:\s*0;/);
    expect(see).toMatch(/color:\s*transparent;/);
    expect(see).not.toMatch(/border-top/);
    expect(rules('.fp-tile').some((body) => /position:\s*relative;/.test(body))).toBe(true);
    expect(rules('.fp-tile-tick')[0]).toMatch(/z-index:\s*1;/);
  });

  it('keep the way to Today for the keyboard and a screen reader, and open it from anywhere on the card', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app') as HTMLElement;
    const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
    const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => NOW);
    page.update({ ...base, trail: [turn] });
    const latest = root.querySelector('[data-section="latest"]') as HTMLElement;
    const see = [...latest.querySelectorAll('button')].find((b) => b.textContent === 'See today') as HTMLButtonElement;
    expect(see.hidden).toBe(false);
    expect(see.tabIndex).toBe(0);
    (latest.querySelector('.fp-turn-back') as HTMLElement).click();
    expect(page.tab()).toBe('today');
    page.tab('home');
    see.click();
    expect(page.tab()).toBe('today');
  });

  it('let the promise and what came back run to two lines before they are cut, and hold every other line to one', () => {
    for (const sel of ['.fp-tile .fp-pledge-what', '.fp-tile .fp-turn-back']) {
      const [two] = rules(sel).filter((r) => /line-clamp/.test(r));
      expect(two, sel).toMatch(/-webkit-line-clamp:\s*2;/);
      expect(two, sel).toMatch(/overflow:\s*hidden;/);
      expect(two, sel).not.toMatch(/nowrap/);
    }
    const one = [...css.matchAll(/([^{}]+)\{([^{}]*white-space:\s*nowrap;[^{}]*)\}/g)].map((m) => m[1]).find((s) => s.includes('.fp-tile .fp-turn-said')) ?? '';
    expect(one).toContain('.fp-tile .fp-turn-said');
    expect(one).toContain('.fp-tile .fp-pledge-when');
    expect(one).not.toContain('.fp-tile .fp-pledge-what');
    expect(one).not.toContain('.fp-tile .fp-turn-back');
  });
});
