// @vitest-environment happy-dom
/// <reference types="node" />
// The phone page's finer parts: the things to try in two rows that a wheel, a drag and the arrows move sideways; today's
// trail first, with Clear today beside the tab's title; settings as rows that open; Home's small cards kept to two lines
// and opening their tab; the tab bar stepping aside while a field is typed in on a phone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { Pledge } from '@fidget/shared';
import { mountPhone, twoRows, type PhoneState } from '../src/phone';
import type { Art, TrailEntry } from '../src/types';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const phoneCss = readFileSync(fileURLToPath(import.meta.url).replace(/test\/phone-rows\.test\.ts$/, 'src/phone.css'), 'utf8');
const NOW = new Date('2026-11-25T12:00:00+02:00');
const later = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();
const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
const turn = (at: string, said: string, text: string): TrailEntry => ({ at, said, who: null, net: null, text, kind: 'answer' });
const pledge = (id: string, text: string, rest: Partial<Pledge> = {}): Pledge => ({ id, text, mine: true, name: null, person: null, due: null, at: later(1), from: 'talk', ...rest });

function mount() {
  document.head.innerHTML = `<style>${phoneCss}</style>`;
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const voice = { teach: vi.fn(), stop: vi.fn(), forget: vi.fn() };
  const memory = { forget: vi.fn(), remember: vi.fn(), name: vi.fn(), voices: vi.fn(), unvoice: vi.fn(), whois: vi.fn() };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => NOW, {}, {}, voice, memory);
  return { root, actions, page };
}

const shown = (el: Element): boolean => !el.closest('[hidden]');
const texts = (scope: Element) => [...scope.querySelectorAll<HTMLElement>('p, li, button')].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
const button = (scope: Element, text: string) => [...scope.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text) as HTMLButtonElement;
const part = (root: HTMLElement, name: string) => root.querySelector<HTMLElement>(`[data-section="${name}"]`) as HTMLElement;
// A scroller of a given width over content of another, as a browser would lay it out.
function sized(el: HTMLElement, client: number, scroll: number): void {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: client });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scroll });
}

describe('the things to try', () => {
  it('stand in two rows that scroll sideways together, in their order', () => {
    const { root } = mount();
    const scroller = part(root, 'try').querySelector('.fp-examples') as HTMLElement;
    const rows = scroller.querySelector('.fp-chip-rows') as HTMLElement;
    expect([...rows.children].map((c) => c.textContent).slice(0, 3)).toEqual(["Tell Mia I'm ten minutes late.", "When is Leo's birthday?", 'Reply to Jonas.']);
    expect(phoneCss).toMatch(/\.fp-chip-rows\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;/);
    expect(phoneCss).toMatch(/\.fp-examples\s*\{[^}]*overflow-x:\s*auto;/);
  });

  it('split evenly: the narrowest width that holds them in two rows, in order', () => {
    // 100 + 8 + 100 on one row, 200 on the other.
    expect(twoRows([100, 100, 200], 8)).toBe(209);
    expect(twoRows([120, 80, 60, 140], 8)).toBe(209);
    expect(twoRows([300], 8)).toBe(301);
  });

  it('move sideways under a mouse wheel, until they can go no further, then leave the wheel to the page', () => {
    const { root } = mount();
    const scroller = part(root, 'try').querySelector('.fp-examples') as HTMLElement;
    sized(scroller, 300, 700);
    scroller.scrollLeft = 0;
    const wheel = (deltaY: number, deltaX = 0) => {
      const e = new WheelEvent('wheel', { deltaY, deltaX, bubbles: true, cancelable: true });
      scroller.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(wheel(-50)).toBe(false);
    expect(wheel(120)).toBe(true);
    expect(scroller.scrollLeft).toBe(120);
    expect(wheel(0, 40)).toBe(false);   // a sideways wheel scrolls them by itself
    scroller.scrollLeft = 400;
    expect(wheel(50)).toBe(false);
  });

  it('fade the edge that cuts them, on the side where there is more', () => {
    const { root } = mount();
    const scroller = part(root, 'try').querySelector('.fp-examples') as HTMLElement;
    sized(scroller, 300, 700);
    scroller.scrollLeft = 0;
    scroller.dispatchEvent(new Event('scroll'));
    expect([scroller.hasAttribute('data-left'), scroller.hasAttribute('data-right')]).toEqual([false, true]);
    scroller.scrollLeft = 200;
    scroller.dispatchEvent(new Event('scroll'));
    expect([scroller.hasAttribute('data-left'), scroller.hasAttribute('data-right')]).toEqual([true, true]);
    scroller.scrollLeft = 400;
    scroller.dispatchEvent(new Event('scroll'));
    expect([scroller.hasAttribute('data-left'), scroller.hasAttribute('data-right')]).toEqual([true, false]);
    expect(phoneCss).toMatch(/\.fp-examples\[data-right\]\s*\{[^}]*mask-image:\s*linear-gradient/);
  });

  it('follow a mouse drag, and a drag says no line', async () => {
    const { root, actions } = mount();
    const scroller = part(root, 'try').querySelector('.fp-examples') as HTMLElement;
    const chip = scroller.querySelector('.fp-chip') as HTMLButtonElement;
    sized(scroller, 300, 700);
    scroller.scrollLeft = 100;
    const pointer = (type: string, clientX: number) => chip.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', button: 0, pointerId: 1, clientX, bubbles: true }));
    pointer('pointerdown', 200);
    pointer('pointermove', 150);
    expect(scroller.scrollLeft).toBe(150);
    pointer('pointerup', 150);
    chip.click();
    expect(actions.say).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 0));
    chip.click();
    expect(actions.say).toHaveBeenCalledWith("Tell Mia I'm ten minutes late.");
  });

  it('go from pill to pill with the left and right arrows', () => {
    const { root } = mount();
    const chips = [...part(root, 'try').querySelectorAll<HTMLButtonElement>('.fp-chip')].filter(shown);
    chips[0].focus();
    chips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(chips[1]);
    chips[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(chips[0]);
    chips[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(chips[0]);
  });
});

describe('the Today tab', () => {
  it('puts the trail first, its heading for a screen reader, and Clear today beside the title only when there is a trail', () => {
    const { root, page, actions } = mount();
    page.tab('today');
    const today = part(root, 'today');
    const panel = today.closest('[role="tabpanel"]') as HTMLElement;
    expect([...panel.children].map((c) => c.getAttribute('data-section') ?? c.textContent)).toEqual(['Today', 'today', 'promises']);
    const head = today.querySelector('.fp-today-head') as HTMLElement;
    expect(head.querySelector('h2')?.classList.contains('fp-sr')).toBe(true);
    expect(head.querySelector('h2')?.textContent).toBe('Today');
    page.update(base);
    expect(shown(button(head, 'Clear today'))).toBe(false);
    page.update({ ...base, trail: [turn(later(1), 'Hi', 'Hello.')] });
    expect(shown(button(head, 'Clear today'))).toBe(true);
    button(head, 'Clear today').click();
    expect(actions.clearTrail).toHaveBeenCalledTimes(1);
    expect(phoneCss).toMatch(/\.fp-today-head\s*\{[^}]*position:\s*absolute;[^}]*top:\s*4px;[^}]*right:\s*0;/);
  });
});

describe('Settings as rows', () => {
  it('leaves to a screen reader the titles the group names already say', () => {
    const { root } = mount();
    expect(part(root, 'messages').querySelector('h2')?.classList.contains('fp-sr')).toBe(true);
    expect(part(root, 'listening').querySelector('h2')?.classList.contains('fp-sr')).toBe(true);
    expect(part(root, 'people').querySelector('h2')?.classList.contains('fp-sr')).toBe(false);
  });

  it('opens the Chesly key from a row under the sample inbox\u2019s first lines; a wrong key opens it to say so', () => {
    const { root, page } = mount();
    page.tab('settings');
    const messages = part(root, 'messages');
    const row = button(messages, 'Paste a Chesly API key');
    expect(row.classList.contains('fp-disclose')).toBe(true);
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(texts(messages)).toEqual(['Fidget is using a sample inbox. Nothing you send here goes anywhere.', 'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.', 'Paste a Chesly API key']);
    row.click();
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(texts(messages)).toContain('Use my messages');
    row.click();
    const input = messages.querySelector<HTMLInputElement>('input[placeholder="Paste a Chesly API key"]') as HTMLInputElement;
    input.value = 'not a key';
    button(messages, 'Use my messages').click();
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(texts(messages)).toContain("That doesn't look like a Chesly key.");
  });

  it('opens Your voice from its row, and stands open while he learns', () => {
    const { root, page } = mount();
    page.tab('settings');
    const voice = part(root, 'voice');
    const row = button(voice, 'Your voice');
    expect(row.closest('h2')).not.toBeNull();
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(texts(voice)).toEqual(['Your voice']);
    page.voice({ state: 'learning', heard: 0 });
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(texts(voice)).toContain('Read this out loud:');
  });

  it('makes each row 44 px or more, with a chevron that turns when it opens', () => {
    const { root, page } = mount();
    page.tab('settings');
    const rows = [...root.querySelectorAll<HTMLButtonElement>('.fp-disclose')];
    expect(rows.map((r) => r.textContent)).toEqual(['Paste a Chesly API key', 'Your voice', 'What Fidget hears and keeps']);
    for (const r of rows) expect(Number.parseFloat(getComputedStyle(r).minHeight)).toBeGreaterThanOrEqual(44);
    expect(phoneCss).toMatch(/\.fp-disclose::after\s*\{[^}]*transform:\s*rotate\(45deg\);/);
    expect(phoneCss).toMatch(/\.fp-disclose\[aria-expanded='true'\]::after\s*\{[^}]*transform:\s*rotate\(-135deg\);/);
  });
});

describe("Home's small cards", () => {
  it('stay two lines, cut with an ellipsis, however long the words', () => {
    for (const sel of ['.fp-tile .fp-turn-said', '.fp-tile .fp-turn-back', '.fp-tile .fp-pledge-what', '.fp-tile .fp-pledge-when']) expect(phoneCss).toContain(sel);
    expect(phoneCss).toMatch(/\.fp-tile \.fp-pledge-when,\s*\.fp-tile \.fp-empty\s*\{[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/);
  });

  it('open Today on a tap anywhere on them; the promise\u2019s tick only ticks', () => {
    const { root, page, actions } = mount();
    page.update({ ...base, trail: [turn(later(1), 'Hi', 'Hello.')], pledges: [pledge('p1', 'Call Anna back.')] });
    const latest = part(root, 'latest');
    (latest.querySelector('.fp-turn-back') as HTMLElement).click();
    expect(page.tab()).toBe('today');
    page.tab('home');
    const next = part(root, 'next');
    (next.querySelector('.fp-tick') as HTMLElement).click();
    expect(actions.donePledge).toHaveBeenCalledWith('p1');
    expect(page.tab()).toBe('home');
    (next.querySelector('h2') as HTMLElement).click();
    expect(page.tab()).toBe('today');
  });

  it('with nothing in them, a tap opens nothing', () => {
    const { root, page } = mount();
    page.update(base);
    (part(root, 'latest').querySelector('.fp-empty') as HTMLElement).click();
    expect(page.tab()).toBe('home');
  });
});

describe('typing on a phone', () => {
  it('takes the tab bar away while a field has the focus, on a phone-wide screen only', () => {
    expect(phoneCss).toMatch(/@media \(max-width: 600px\)\s*\{\s*\.fp-app:has\(input:focus\) \.fp-tabbar\s*\{\s*display:\s*none;/);
  });
});

describe('the notes', () => {
  it('stand apart from the lines over them', () => {
    expect(phoneCss).toMatch(/\.fp-notes\s*\{\s*margin-top:\s*20px;/);
  });
});
