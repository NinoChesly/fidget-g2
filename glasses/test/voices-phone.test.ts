// @vitest-environment happy-dom
// "Voices he knows" on the phone page: on until the wearer turns it off, each voice he knows with Forget, a quiet "New voice", the
// voices he heard unnamed with a field to name each, and Forget all voices.
import { describe, expect, it, vi } from 'vitest';
import type { HeardVoice, KnownVoice } from '@fidget/shared';
import { mountPhone, VOICES_CONSENT, VOICES_HOW, VOICES_NONE, VOICES_OFF, VOICES_ON } from '../src/phone';
import type { Art } from '../src/types';
import { keepsOpen, onItsTab } from './phone-tabs-rig';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const NOW = new Date('2026-12-04T12:30:00+02:00');
const BANNED = /claude|anthropic|elevenlabs|cloudflare|\bA\.?I\b|\u2014|\bthe first\b|model/i;
const LEO: KnownVoice = { id: 'v1', name: 'Leo', about: 'Leo Salminen', at: '2026-11-30T17:06:00.000Z' };
const PEKKA: KnownVoice = { id: 'v2', name: 'Pekka', about: null, at: '2026-11-30T17:07:00.000Z' };
const TABLE: HeardVoice = { id: 'v3', line: 'This smells amazing, what are we having?', at: '2026-11-30T17:05:40.000Z' };

function mount(withVoices = true) {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const block = { forget: vi.fn(), remember: vi.fn(), name: vi.fn(), ...(withVoices ? { voices: vi.fn(), unvoice: vi.fn(), whois: vi.fn() } : {}) };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => NOW, {}, {}, undefined, block);
  return { root, page, block };
}

const shown = (el: Element): boolean => !el.closest('[hidden]');
const texts = (scope: Element, sel = 'h3, p, li p, button') => [...scope.querySelectorAll<HTMLElement>(sel)].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
const section = (root: HTMLElement) => onItsTab(root.querySelector('[data-section="voices"]') as HTMLElement);
const button = (root: HTMLElement, text: string) => [...section(root).querySelectorAll('button')].find((b) => b.textContent === text && shown(b))!;

describe('Voices he knows', () => {
  it('stands after What he remembers, and is on until the wearer turns it off: what it does, none yet, what is kept, the people around, and Stop learning voices', () => {
    const { root, block } = mount();
    const titles = [...root.querySelectorAll('h2')].map((h) => h.textContent);
    expect(titles.indexOf('Voices he knows')).toBe(titles.indexOf('What he remembers') + 1);
    expect(texts(section(root), 'p')).toEqual([VOICES_ON, VOICES_NONE, VOICES_HOW, VOICES_CONSENT]);
    // a voice is kept as numbers, never as sound, and the page says so
    expect(VOICES_HOW).toContain('never the sound itself');
    expect(VOICES_HOW).not.toMatch(/recording/);
    expect(VOICES_CONSENT).toContain('Turn it off where the people around you are not fine with it.');
    button(root, 'Stop learning voices').click();
    expect(block.voices).toHaveBeenCalledWith(false);
    for (const t of texts(section(root))) expect(t).not.toMatch(BANNED);
  });

  it('off: what it would do, what is kept, the people around, and Learn voices', () => {
    const { root, page, block } = mount();
    page.memory({ notes: [], on: true, name: '', voices: { on: false, known: [], heard: [], learned: null } });
    expect(texts(section(root), 'p')).toEqual([VOICES_OFF, VOICES_HOW, VOICES_CONSENT]);
    button(root, 'Learn voices').click();
    expect(block.voices).toHaveBeenCalledWith(true);
  });

  it('on: each voice he knows, with the person in the chats it is linked to, and Forget this voice; a voice he just learned, quietly', () => {
    const { root, page, block } = mount();
    page.memory({ notes: [], on: true, name: '', voices: { on: true, known: [LEO, PEKKA], heard: [], learned: 'Leo' } });
    expect(texts(section(root), 'p').slice(0, 2)).toEqual([VOICES_ON, 'New voice: Leo']);
    expect(texts(section(root), 'li p')).toEqual(['Leo', 'Leo Salminen', 'Pekka', 'Not in your chats']);
    [...section(root).querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Forget the voice of Leo')!.click();
    expect(block.unvoice).toHaveBeenCalledWith('v1');
    button(root, 'Forget all voices').click();
    expect(block.unvoice).toHaveBeenLastCalledWith();
    button(root, 'Stop learning voices').click();
    expect(block.voices).toHaveBeenCalledWith(false);
  });

  it('a voice he heard but cannot name: one line it said, and a field to name it; and that they go after three days', () => {
    const { root, page, block } = mount();
    page.memory({ notes: [], on: true, name: '', voices: { on: true, known: [], heard: [TABLE], learned: null } });
    expect(texts(section(root))).toContain('Who said it?');
    expect(texts(section(root))).toContain('"This smells amazing, what are we having?"');
    expect(texts(section(root))).toContain('Voices he heard but cannot name are held for three days, then forgotten.');
    const field = section(root).querySelector('input') as HTMLInputElement;
    field.value = 'Sofia';
    button(root, 'Save').click();
    expect(block.whois).toHaveBeenCalledWith('v3', 'Sofia');
  });

  it('with none yet, says how he learns one; with no voices at the host, the section is not there', () => {
    const { root, page } = mount();
    page.memory({ notes: [], on: true, name: '', voices: { on: true, known: [], heard: [], learned: null } });
    expect(texts(section(root), 'p')).toContain('None yet. When someone says who they are, he learns their voice.');
    expect(button(root, 'Forget all voices')).toBeUndefined();
    expect(section(mount(false).root)).toBeNull();
  });
});
