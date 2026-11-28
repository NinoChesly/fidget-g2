// @vitest-environment happy-dom
// Forgetting on the Memory tab: Forget everything takes two taps, the line on sample notes stands only over notes, and a
// focused Forget keeps the focus when its note leaves.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Note } from '@fidget/shared';
import { mountPhone } from '../src/phone';
import type { Art } from '../src/types';
import { onItsTab } from './phone-tabs-rig';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const NOW = new Date('2026-11-25T12:00:00+02:00');
const note = (id: string, text: string): Note => ({ id, at: '2026-11-25T09:30:00.000Z', about: null, mine: false, text });
const NOTES = [note('a', 'Leo likes board games.'), note('b', "Leo's birthday is on 14 December."), note('c', 'Anna is allergic to nuts.')];
const SAMPLE = 'With the sample inbox he starts with a few sample notes from this week.';
const NONE = 'Nothing yet. Talk as you do, and he writes down what is worth keeping.';

function mount() {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const block = { forget: vi.fn(), remember: vi.fn(), name: vi.fn() };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => NOW, {}, {}, undefined, block);
  const section = onItsTab(root.querySelector('[data-section="notes"]') as HTMLElement);
  return { root, page, block, section };
}

const shown = (el: Element): boolean => !el.closest('[hidden]');
const lines = (scope: Element) => [...scope.querySelectorAll<HTMLElement>('p')].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
const all = (scope: Element) => scope.querySelector<HTMLButtonElement>('.fp-clear') as HTMLButtonElement;
const forgets = (scope: Element) => [...scope.querySelectorAll<HTMLButtonElement>('button[aria-label^="Forget: "]')];

afterEach(() => vi.useRealTimers());

describe('Forget everything', () => {
  it('asks on one tap, in its own words, and forgets on the second', () => {
    const { page, block, section } = mount();
    page.memory({ notes: NOTES, on: true, name: '' });
    expect(all(section).textContent).toBe('Forget everything');
    all(section).click();
    expect(all(section).textContent).toBe('Forget everything? Tap again');
    expect(block.forget).not.toHaveBeenCalled();
    all(section).click();
    expect(block.forget).toHaveBeenCalledTimes(1);
    expect(block.forget).toHaveBeenCalledWith();
    expect(all(section).textContent).toBe('Forget everything');
  });

  it('stops asking after four seconds, and a tap then asks again', () => {
    vi.useFakeTimers();
    const { page, block, section } = mount();
    page.memory({ notes: NOTES, on: true, name: '' });
    all(section).click();
    vi.advanceTimersByTime(3900);
    expect(all(section).textContent).toBe('Forget everything? Tap again');
    vi.advanceTimersByTime(200);
    expect(all(section).textContent).toBe('Forget everything');
    all(section).click();
    expect(block.forget).not.toHaveBeenCalled();
    expect(all(section).textContent).toBe('Forget everything? Tap again');
  });

  it('keeps asking while a new note comes, and has no dash or banned word', () => {
    const { page, section } = mount();
    page.memory({ notes: NOTES, on: true, name: '' });
    all(section).click();
    page.memory({ notes: [note('d', 'Mia got the table by the window.'), ...NOTES], on: true, name: '' });
    expect(all(section).textContent).toBe('Forget everything? Tap again');
    expect(all(section).textContent).not.toMatch(/\u2014|\bA\.?I\b|\bthe first\b/i);
  });
});

describe('the line on sample notes', () => {
  it('stands over the notes, and goes with them, so the card never says both that he starts with notes and that there are none', () => {
    const { page, section } = mount();
    page.memory({ notes: NOTES, on: true, name: '' });
    expect(lines(section)).toContain(SAMPLE);
    expect(lines(section)).not.toContain(NONE);
    page.memory({ notes: [], on: true, name: '' });
    expect(lines(section)).not.toContain(SAMPLE);
    expect(lines(section)).toContain(NONE);
    expect(all(section).closest('[hidden]')).not.toBeNull();
  });
});

describe('a focused Forget', () => {
  it('goes on to the note that takes its place, then the one before, then the title', () => {
    const { page, block, section } = mount();
    page.memory({ notes: NOTES, on: true, name: '' });
    forgets(section)[1].focus();
    forgets(section)[1].click();
    expect(block.forget).toHaveBeenCalledWith('b');
    page.memory({ notes: [NOTES[0], NOTES[2]], on: true, name: '' });
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Forget: Anna is allergic to nuts.');
    page.memory({ notes: [NOTES[0]], on: true, name: '' });
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Forget: Leo likes board games.');
    page.memory({ notes: [], on: true, name: '' });
    expect(document.activeElement).toBe(section.querySelector('h2'));
  });

  it('stays on its own note when another leaves or a new one comes, and takes no focus when none was there', () => {
    const { page, section } = mount();
    page.memory({ notes: NOTES, on: true, name: '' });
    page.memory({ notes: NOTES.slice(1), on: true, name: '' });
    expect(section.contains(document.activeElement)).toBe(false);
    forgets(section)[1].focus();
    page.memory({ notes: [note('d', 'Mia got the table by the window.'), ...NOTES.slice(1)], on: true, name: '' });
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Forget: Anna is allergic to nuts.');
  });
});
