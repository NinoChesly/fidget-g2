// @vitest-environment happy-dom
// "What he remembers" on the phone page: newest first, by day, forget one or all, the switch, and what he calls you.
import { describe, expect, it, vi } from 'vitest';
import type { Note } from '@fidget/shared';
import { mountPhone } from '../src/phone';
import type { Art } from '../src/types';
import { keepsOpen, onItsTab } from './phone-tabs-rig';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const NOW = new Date('2026-11-25T12:00:00+02:00');
const BANNED = /claude|anthropic|elevenlabs|cloudflare|\bA\.?I\b|\u2014|\bthe first\b|model/i;
const note = (id: string, at: string, text: string, about: string | null = null, mine = false): Note => ({ id, at, about, mine, text });
const NOTES = [
  note('a', '2026-11-25T09:30:00.000Z', 'You will get Leo a board game.', null, true),
  note('b', '2026-11-24T12:05:00.000Z', "Leo's birthday is on Saturday.", 'Leo Salminen'),
  note('c', '2026-11-20T17:00:00.000Z', 'Anna is allergic to nuts.', 'Anna Virtanen'),
];

function mount(withMemory = true) {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const block = { forget: vi.fn(), remember: vi.fn(), name: vi.fn() };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => NOW, {}, {}, undefined, withMemory ? block : undefined);
  return { root, page, block };
}

const shown = (el: Element): boolean => !el.closest('[hidden]');
const texts = (scope: Element, sel = 'h3, p, li p, button') => [...scope.querySelectorAll<HTMLElement>(sel)].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
const section = (root: HTMLElement) => onItsTab(root.querySelector('[data-section="notes"]') as HTMLElement);

describe('What he remembers', () => {
  it('stands first on the Memory tab, under its title, and before the notes come says only what he does', () => {
    const { root } = mount();
    const panel = section(root).closest('[role="tabpanel"]') as HTMLElement;
    expect(panel.getAttribute('data-tab')).toBe('memory');
    expect([...panel.children].map((c) => c.getAttribute('data-section') ?? c.textContent)).toEqual(['Memory', 'notes']);
    expect(texts(section(root), 'p')).toEqual(['He writes down what is worth keeping from the conversations you are in, and uses it when it helps.']);
  });

  it('the notes newest first, under their day, each with whom it is about and when, and Forget', () => {
    const { root, page, block } = mount();
    page.memory({ notes: NOTES, on: true, name: 'Robin' });
    expect(texts(section(root), 'h3')).toEqual(['Today', 'Yesterday', 'Friday 20 November']);
    expect(texts(section(root), 'li p')).toEqual([
      'You will get Leo a board game.', 'You · 11:30',
      "Leo's birthday is on Saturday.", 'Leo · 14:05',
      'Anna is allergic to nuts.', 'Anna · 19:00',
    ]);
    const forget = [...section(root).querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === "Forget: Leo's birthday is on Saturday.")!;
    forget.click();
    expect(block.forget).toHaveBeenCalledWith('b');
    // Forget everything asks once, in its own words, and forgets on the second tap
    const all = [...section(root).querySelectorAll('button')].find((b) => b.textContent === 'Forget everything')!;
    all.click();
    expect(block.forget).toHaveBeenCalledTimes(1);
    all.click();
    expect(block.forget).toHaveBeenCalledTimes(2);
    expect(block.forget).toHaveBeenLastCalledWith();
  });

  it('with none yet, says so; the switch turns writing notes off and on, and says so', () => {
    const { root, page, block } = mount();
    page.memory({ notes: [], on: true, name: '' });
    expect(texts(section(root), 'p')).toContain('Nothing yet. Talk as you do, and he writes down what is worth keeping.');
    const stop = [...section(root).querySelectorAll('button')].find((b) => b.textContent === 'Stop remembering')!;
    stop.click();
    expect(block.remember).toHaveBeenCalledWith(false);
    page.memory({ notes: [], on: false, name: '' });
    expect(texts(section(root), 'p')[0]).toBe('He is not writing anything down. What he kept stays until you forget it.');
    [...section(root).querySelectorAll('button')].find((b) => b.textContent === 'Start remembering')!.click();
    expect(block.remember).toHaveBeenLastCalledWith(true);
  });

  it('a long list folds after eight', () => {
    const { root, page } = mount();
    const many = Array.from({ length: 11 }, (_, i) => note(`n${i}`, '2026-11-25T09:00:00.000Z', `Note number ${i}.`));
    page.memory({ notes: many, on: true, name: '' });
    expect(section(root).querySelectorAll('li').length).toBe(8);
    const more = [...section(root).querySelectorAll('button')].find((b) => b.textContent === 'Show all 11')!;
    more.click();
    expect(section(root).querySelectorAll('li').length).toBe(11);
  });

  it('what he calls you: shown as kept, saved with Save', () => {
    const { root, page, block } = mount();
    page.memory({ notes: [], on: true, name: 'Robin' });
    // The field is in Settings, under You.
    const field = onItsTab(root.querySelector<HTMLInputElement>('input[placeholder="What he calls you"]')!);
    expect(field.closest('[role="tabpanel"]')?.getAttribute('data-tab')).toBe('settings');
    expect(field.closest('.fp-group')?.querySelector('.fp-group-name')?.textContent).toBe('You');
    expect(section(root).querySelector('input')).toBeNull();
    expect(field.value).toBe('Robin');
    field.value = 'Robin K';
    [...(field.parentElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent === 'Save')!.click();
    expect(block.name).toHaveBeenCalledWith('Robin K');
  });

  it('on your own messages the line on sample notes goes', () => {
    const { root, page } = mount();
    page.update({ status: 'listening', mode: 'account', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] });
    expect(texts(section(root), 'p')).not.toContain('With the sample inbox he starts with a few sample notes from this week.');
  });

  it('without a host that keeps notes, the page has no such part', () => {
    expect(section(mount(false).root)).toBeNull();
  });

  it('names no provider or model, never says AI, has no em dash', () => {
    const { root, page } = mount();
    for (const view of [{ notes: null, on: true, name: '' }, { notes: [], on: true, name: '' }, { notes: [], on: false, name: '' }, { notes: NOTES, on: true, name: 'Robin' }]) {
      page.memory(view);
      for (const t of texts(section(root))) expect(t.match(BANNED)?.[0] ?? null, t).toBeNull();
    }
  });
});
