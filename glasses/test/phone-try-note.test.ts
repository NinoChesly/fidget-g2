// @vitest-environment happy-dom
// The line under "Try it" is the host's to word: in a browser it speaks of the page's own microphone button, on the
// glasses of the glasses. A host that words only one way of listening keeps the glasses' line for the other.

import { describe, expect, it, vi } from 'vitest';
import { mountPhone, type PhoneState } from '../src/phone';
import type { Art } from '../src/types';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };

function note(tryNote?: { always?: string; hold?: string }): { text: () => string; update: (s: PhoneState) => void } {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date('2026-11-25T12:00:00+02:00'), tryNote);
  return { text: () => root.querySelector('[data-section="try"] .fp-note')?.textContent ?? '', update: page.update };
}

describe('the line under Try it', () => {
  it('speaks of the glasses when the host words nothing', () => {
    const page = note();
    expect(page.text()).toBe('Or just say it with your glasses on.');
    page.update(base);
    expect(page.text()).toBe('Or just say it with your glasses on.');
  });

  it('is the host\'s own where it gives one, from the start and after every update, and the glasses\' where it does not', () => {
    const page = note({ always: 'Or click Talk to him and say it.' });
    expect(page.text()).toBe('Or click Talk to him and say it.');
    page.update(base);
    expect(page.text()).toBe('Or click Talk to him and say it.');
    page.update({ ...base, listen: 'hold' });
    expect(page.text()).toBe('Or hold your temple and say it.');
    page.update(base);
    expect(page.text()).toBe('Or click Talk to him and say it.');
  });
});
