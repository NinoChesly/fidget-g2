// @vitest-environment happy-dom
/// <reference types="node" />
// The phone page as an app of four tabs: the bar and its roles, what each tab holds, the dot for something new, Home's
// small cards, the row that opens What Fidget hears and keeps, and off the record on Fidget's card.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { Note, Pledge } from '@fidget/shared';
import { isPhoneTab, mountPhone, type PhoneState } from '../src/phone';
import type { Art, TrailEntry } from '../src/types';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const here = fileURLToPath(import.meta.url);
const phoneCss = readFileSync(here.replace(/test\/phone-tabs\.test\.ts$/, 'src/phone.css'), 'utf8');

const ZONE = 'Europe/Helsinki';
const NOW = new Date('2026-11-25T12:00:00+02:00');
const later = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();
const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
const turn = (at: string, said: string, text: string): TrailEntry => ({ at, said, who: null, net: null, text, kind: 'answer' });
const pledge = (id: string, text: string, rest: Partial<Pledge> = {}): Pledge => ({ id, text, mine: true, name: null, person: null, due: null, at: later(1), from: 'talk', ...rest });
const note = (id: string, at: string, text: string): Note => ({ id, at, about: null, mine: false, text });

function mount(full = true) {
  document.head.innerHTML = `<style>${phoneCss}</style>`;
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const voice = { teach: vi.fn(), stop: vi.fn(), forget: vi.fn() };
  const memory = { forget: vi.fn(), remember: vi.fn(), name: vi.fn(), voices: vi.fn(), unvoice: vi.fn(), whois: vi.fn() };
  const page = mountPhone(root, actions, art, ZONE, () => NOW, {}, {}, full ? voice : undefined, full ? memory : undefined);
  return { root, actions, page, voice, memory };
}

const tabs = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const tab = (root: HTMLElement, label: string) => tabs(root).find((t) => t.querySelector('.fp-tab-label')?.textContent === label) as HTMLButtonElement;
const panel = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[role="tabpanel"][data-tab="${id}"]`) as HTMLElement;
const openPanel = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((p) => !p.hidden).map((p) => p.dataset.tab);
const dotOn = (root: HTMLElement, label: string) => !(tab(root, label).querySelector('.fp-dot') as HTMLElement).hidden;
const sections = (root: HTMLElement, id: string) => [...panel(root, id).querySelectorAll('[data-section]')].map((s) => s.getAttribute('data-section'));
const shown = (el: Element): boolean => !el.closest('[hidden]');
const texts = (scope: Element) => [...scope.querySelectorAll<HTMLElement>('p, li, button')].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
const button = (scope: Element, text: string) => [...scope.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text) as HTMLButtonElement;

describe('the tab bar', () => {
  it('has four tabs, each an icon and its name always shown, Home open first', () => {
    const { root, page } = mount();
    const bar = root.querySelector('[role="tablist"]') as HTMLElement;
    expect(bar.closest('nav')?.classList.contains('fp-tabbar')).toBe(true);
    expect(tabs(root).map((t) => t.querySelector('.fp-tab-label')?.textContent)).toEqual(['Home', 'Today', 'Memory', 'Settings']);
    for (const t of tabs(root)) {
      expect(t.querySelector('.fp-tab-icon svg')).not.toBeNull();
      expect(t.querySelector('.fp-tab-icon')?.getAttribute('aria-hidden')).toBe('true');
      const p = document.getElementById(t.getAttribute('aria-controls') as string) as HTMLElement;
      expect(p.getAttribute('role')).toBe('tabpanel');
      expect(p.getAttribute('aria-labelledby')).toBe(t.id);
    }
    expect(page.tab()).toBe('home');
    expect(openPanel(root)).toEqual(['home']);
    expect(tabs(root).map((t) => [t.getAttribute('aria-selected'), t.tabIndex])).toEqual([['true', 0], ['false', -1], ['false', -1], ['false', -1]]);
  });

  it('opens a tab on a tap, and the page keeps it across what the app sends', () => {
    const { root, page } = mount();
    tab(root, 'Memory').click();
    expect(openPanel(root)).toEqual(['memory']);
    expect(tab(root, 'Memory').getAttribute('aria-selected')).toBe('true');
    expect(tab(root, 'Home').getAttribute('aria-selected')).toBe('false');
    page.update({ ...base, trail: [turn(later(1), 'Hi', 'Hello.')] });
    page.memory({ notes: [], on: true, name: '' });
    page.voice({ state: 'none', heard: 0 });
    expect(page.tab()).toBe('memory');
    expect(openPanel(root)).toEqual(['memory']);
  });

  it('opens a tab from a script or a test with tab(), and Home for a tab the page does not have', () => {
    const { root, page } = mount();
    expect(page.tab('settings')).toBe('settings');
    expect(openPanel(root)).toEqual(['settings']);
    const bare = mount(false);
    expect(tabs(bare.root).map((t) => t.querySelector('.fp-tab-label')?.textContent)).toEqual(['Home', 'Today', 'Settings']);
    expect(bare.page.tab('memory')).toBe('home');
    expect(isPhoneTab('today')).toBe(true);
    expect(isPhoneTab('Today')).toBe(false);
    expect(isPhoneTab(null)).toBe(false);
  });

  it('moves along the bar with the arrow keys, Home and End, opening the tab it lands on', () => {
    const { root, page } = mount();
    const bar = root.querySelector('[role="tablist"]') as HTMLElement;
    const key = (k: string) => bar.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowRight');
    expect(page.tab()).toBe('today');
    expect(document.activeElement).toBe(tab(root, 'Today'));
    key('ArrowLeft');
    key('ArrowLeft');
    expect(page.tab()).toBe('settings');
    key('Home');
    expect(page.tab()).toBe('home');
    key('End');
    expect(page.tab()).toBe('settings');
  });

  it('marks the open tab plainly: ink on the yellow mark, the others quiet', () => {
    const { root } = mount();
    const color = (el: Element) => getComputedStyle(el).color.replace(/\s/g, '').toLowerCase();
    const bg = (el: Element) => getComputedStyle(el).backgroundColor.replace(/\s/g, '').toLowerCase();
    expect(['#232323', 'rgb(35,35,35)']).toContain(color(tab(root, 'Home')));
    expect(['#7b7b7b', 'rgb(123,123,123)']).toContain(color(tab(root, 'Today')));
    expect(['#fef991', 'rgb(254,249,145)']).toContain(bg(tab(root, 'Home').querySelector('.fp-tab-icon') as Element));
    expect(['#fef991', 'rgb(254,249,145)']).not.toContain(bg(tab(root, 'Today').querySelector('.fp-tab-icon') as Element));
  });

  it('gives each tab a target of 44 px or more, and keeps the bar at the foot over the safe area', () => {
    const { root } = mount();
    for (const t of tabs(root)) expect(Number.parseFloat(getComputedStyle(t).height)).toBeGreaterThanOrEqual(44);
    expect(phoneCss).toMatch(/\.fp-tabbar\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*0;/);
    expect(phoneCss).toMatch(/\.fp-tabbar\s*\{[^}]*env\(safe-area-inset-bottom\)/);
    expect(phoneCss).toMatch(/\.fp-app\s*\{[^}]*min-height:\s*100dvh;/);
  });

  it('moves nothing under reduced motion', () => {
    const reduced = phoneCss.slice(phoneCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.fp-panel\s*\{\s*animation:\s*none;/);
    expect(reduced).toContain('.fp-tab-icon');
  });
});

describe('what each tab holds', () => {
  it('Home: Fidget, Try it and the two small cards; Today: the trail over the promises; Memory: notes and voices; Settings: the groups', () => {
    const { root } = mount();
    expect(sections(root, 'home')).toEqual(['fidget', 'try', 'latest', 'next']);
    expect(sections(root, 'today')).toEqual(['today', 'promises']);
    expect(sections(root, 'memory')).toEqual(['notes', 'voices']);
    expect(sections(root, 'settings')).toEqual(['messages', 'people', 'listening', 'voice', 'keeps']);
    expect([...panel(root, 'settings').querySelectorAll('.fp-group-name')].map((g) => g.textContent)).toEqual(['You', 'Messages', 'Listening', 'Privacy', 'Help']);
    for (const id of ['today', 'memory', 'settings']) expect(panel(root, id).querySelector('h1.fp-title')?.textContent).toBe({ today: 'Today', memory: 'Memory', settings: 'Settings' }[id]);
    expect(panel(root, 'home').querySelectorAll('h1')).toHaveLength(1);
    expect(panel(root, 'home').querySelector('h1')?.textContent).toBe('Fidget');
  });

  it('keeps every control of the page, each on its tab', () => {
    const { root } = mount();
    const on = (id: string) => [...panel(root, id).querySelectorAll('button, input')].map((b) => (b as HTMLInputElement).placeholder || b.textContent);
    expect(on('home')).toEqual(expect.arrayContaining(['Go off the record', "Type what you'd say", 'Say it', "Tell Mia I'm ten minutes late.", 'Play a conversation']));
    expect(on('today')).toEqual(expect.arrayContaining(['Clear today']));
    // voices are on until the wearer turns them off, so the switch offers to stop
    expect(on('memory')).toEqual(expect.arrayContaining(['Forget everything', 'Stop remembering', 'Forget all voices', 'Stop learning voices']));
    expect(on('settings')).toEqual(expect.arrayContaining([
      'What he calls you', 'Save', 'Paste a Chesly API key', 'Use my messages', 'Back to the sample inbox', 'Everyone',
      'Always listen', 'Hold to talk only', 'The whole conversation', 'Only my voice', 'Teach him my voice', 'Stop', 'Forget my voice',
      'What Fidget hears and keeps', 'Show me around again',
    ]));
  });

  it('shows the things to try as pills in one row that scrolls sideways', () => {
    expect(phoneCss).toMatch(/\.fp-examples\s*\{[^}]*display:\s*flex;[^}]*overflow-x:\s*auto;/);
    expect(phoneCss).toMatch(/\.fp-examples \.fp-chip\s*\{[^}]*flex:\s*none;[^}]*min-height:\s*44px;[^}]*white-space:\s*nowrap;/);
  });

  it('opens What Fidget hears and keeps from its row, and closes it again', () => {
    const { root, page } = mount();
    page.tab('settings');
    const keeps = root.querySelector('[data-section="keeps"]') as HTMLElement;
    const row = button(keeps, 'What Fidget hears and keeps');
    expect(row.closest('h2')).not.toBeNull();
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(row.getAttribute('aria-controls') as string)?.hidden).toBe(true);
    row.click();
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(texts(keeps)).toContain('Promises stay on this phone until you tick them off.');
    row.click();
    expect(texts(keeps)).toEqual(['What Fidget hears and keeps']);
  });
});

describe('the dot on a tab', () => {
  it('comes on Today for a new exchange or promise while another tab is open, and clears when Today opens', () => {
    const { root, page } = mount();
    page.update(base);
    expect(dotOn(root, 'Today')).toBe(false);
    page.update({ ...base, trail: [turn(later(1), 'When is it?', 'Friday.')] });
    expect(dotOn(root, 'Today')).toBe(true);
    expect(tab(root, 'Today').textContent).toContain('New');
    tab(root, 'Today').click();
    expect(dotOn(root, 'Today')).toBe(false);
    tab(root, 'Home').click();
    page.update({ ...base, trail: [turn(later(1), 'When is it?', 'Friday.')], pledges: [pledge('p1', 'Send Leo the deck.')] });
    expect(dotOn(root, 'Today')).toBe(true);
  });

  it('never comes on the tab that is open, nor for what was there when the page opened', () => {
    const { root, page } = mount();
    const stored = { ...base, trail: [turn('2026-11-25T08:00:00.000Z', 'Hi', 'Hello.')], pledges: [pledge('old', 'Call mum back.', { at: '2026-11-24T08:00:00.000Z' })] };
    page.update(stored);
    expect(dotOn(root, 'Today')).toBe(false);
    page.memory({ notes: [note('n0', '2026-11-20T08:00:00.000Z', 'Anna is allergic to nuts.')], on: true, name: '' });
    expect(dotOn(root, 'Memory')).toBe(false);
    // Stored before the page opened, but sent only after a first empty state: still not new.
    const late = mount();
    late.page.update(base);
    late.page.update(stored);
    expect(dotOn(late.root, 'Today')).toBe(false);
    page.tab('today');
    page.update({ ...stored, trail: [turn(later(2), 'Where?', 'At the cafe.'), ...stored.trail] });
    expect(dotOn(root, 'Today')).toBe(false);
  });

  it('comes on Memory for a new note or a new voice, and clears when Memory opens', () => {
    const { root, page } = mount();
    page.memory({ notes: [], on: true, name: '', voices: { on: true, known: [], heard: [], learned: null } });
    expect(dotOn(root, 'Memory')).toBe(false);
    page.memory({ notes: [note('n1', later(1), 'Anna moved to Tampere.')], on: true, name: '', voices: { on: true, known: [], heard: [], learned: null } });
    expect(dotOn(root, 'Memory')).toBe(true);
    tab(root, 'Memory').click();
    expect(dotOn(root, 'Memory')).toBe(false);
    tab(root, 'Settings').click();
    page.memory({ notes: [note('n1', later(1), 'Anna moved to Tampere.')], on: true, name: '', voices: { on: true, known: [{ id: 'v1', name: 'Leo', about: null, at: later(3) }], heard: [], learned: 'Leo' } });
    expect(dotOn(root, 'Memory')).toBe(true);
    expect(dotOn(root, 'Today')).toBe(false);
  });
});

describe("Home's small cards", () => {
  it('say one quiet line each with nothing yet, with no way to a list that is empty', () => {
    const { root, page } = mount();
    page.update(base);
    const latest = root.querySelector('[data-section="latest"]') as HTMLElement;
    const next = root.querySelector('[data-section="next"]') as HTMLElement;
    expect(texts(latest)).toEqual(['Nothing yet today.']);
    expect(texts(next)).toEqual(['No promises yet.']);
  });

  it('Latest shows the newest exchange of today, and See today opens Today', () => {
    const { root, page } = mount();
    page.update({ ...base, trail: [turn(later(5), 'Where did Jonas say to meet?', 'At the north gate.'), turn(later(1), 'Hi', 'Hello.')] });
    const latest = root.querySelector('[data-section="latest"]') as HTMLElement;
    expect(latest.querySelector('h2')?.textContent).toBe('Latest');
    expect(texts(latest)).toEqual(['12:05', '\u201cWhere did Jonas say to meet?\u201d', 'At the north gate.', 'See today']);
    button(latest, 'See today').click();
    expect(page.tab()).toBe('today');
  });

  it('Next promise shows the soonest open promise with its tick, which ticks it off as the list does; See all opens Today', async () => {
    vi.useFakeTimers();
    try {
      const { root, page, actions } = mount();
      const pledges = [pledge('late', 'Return the book.', { due: later(600) }), pledge('soon', 'Call Anna back.', { due: later(60), name: 'Anna' })];
      page.update({ ...base, pledges });
      const next = root.querySelector('[data-section="next"]') as HTMLElement;
      expect(next.querySelector('h2')?.textContent).toBe('Next promise');
      expect(next.querySelector('.fp-pledge-what')?.textContent).toBe('Call Anna back.');
      const tick = next.querySelector('.fp-tick') as HTMLButtonElement;
      expect(tick.getAttribute('aria-label')).toBe('Done: Call Anna back.');
      tick.click();
      expect(actions.donePledge).toHaveBeenCalledWith('soon');
      expect((next.querySelector('.fp-tick') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
      await vi.advanceTimersByTimeAsync(500);
      expect(next.querySelector('.fp-pledge-what')?.textContent).toBe('Return the book.');
      button(next, 'See all').click();
      expect(page.tab()).toBe('today');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Fidget\u2019s card', () => {
  it('puts the off the record pill on Fidget\u2019s card on Home, with the same words as before', () => {
    const { root, page } = mount();
    const card = panel(root, 'home').querySelector('[data-section="fidget"]') as HTMLElement;
    expect(button(card, 'Go off the record').classList.contains('fp-pill')).toBe(true);
    page.update({ ...base, record: true, status: 'offrecord' });
    expect(button(card, 'Listen again')).toBeDefined();
  });

});
