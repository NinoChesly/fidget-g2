// @vitest-environment happy-dom
// Two first names that read alike, as the sample inbox's Sophia and Sofia do: side by side on the phone page, each chip
// shows the whole name, so the two are never taken for one person or a slip of the pen.
import { describe, expect, it, vi } from 'vitest';
import { mountPhone, type PhoneState } from '../src/phone';
import type { Art } from '../src/types';
import { alike } from '../src/words';
import { SAMPLE_CHATS } from '../../server/src/inbox/sample-data';

describe('first names that read alike', () => {
  it('are the same name, in any case and with or without its accents, or one name spelled two ways', () => {
    const pairs = [['Anna', 'Anna'], ['anna', 'ANNA'], ['Zoë', 'Zoe'], ['Sophia', 'Sofia'], ['Jon', 'John'], ['Sara', 'Sarah'], ['Stefan', 'Stephan'], ['Katherine', 'Catherine']];
    for (const [a, b] of pairs) expect([alike(a, b), alike(b, a)], `${a} and ${b}`).toEqual([true, true]);
  });

  it('are not two names that only share some letters', () => {
    const pairs = [['Mia', 'Leo'], ['Mia', 'Lea'], ['Mia', 'Anna'], ['Anna', 'Jonas'], ['Leo', 'Jonas'], ['Emma', 'Ella'], ['Maria', 'Marko'], ['Sophia', 'Sonja']];
    for (const [a, b] of pairs) expect([alike(a, b), alike(b, a)], `${a} and ${b}`).toEqual([false, false]);
  });

  it('are at most a third of the longer name\'s letters apart, and no further', () => {
    expect(alike('Sofia', 'Sonia')).toBe(true);     // one letter of five
    expect(alike('Sophia', 'Sofia')).toBe(true);    // two of six
    expect(alike('Maria', 'Marko')).toBe(false);    // two of five
    expect(alike('Bo', 'Jo')).toBe(false);          // one of two
    expect(alike('', 'Mia')).toBe(false);
    expect(alike('', '')).toBe(true);
  });

  it('in the sample inbox are Sophia and Sofia, and no other two', () => {
    const first = SAMPLE_CHATS.map((c) => c.name.split(' ')[0]);
    const twins = first.flatMap((a, i) => first.slice(i + 1).filter((b) => alike(a, b)).map((b) => `${a} and ${b}`));
    expect(twins).toEqual(['Sophia and Sofia']);
  });
});

describe('the chips of who can reach the lens', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const art: Art = { frames: () => 1, pose: () => png, mark: () => png, meter: () => png, blank: () => png };
  const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };

  function chips(people: PhoneState['people']): string[] {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app') as HTMLElement;
    const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
    mountPhone(root, actions, art, 'UTC', () => new Date('2026-11-25T12:00:00Z')).update({ ...base, people });
    return [...root.querySelectorAll('[data-section="people"] .fp-chip')].map((chip) => [chip.querySelector('.fp-name')?.textContent, chip.querySelector('.fp-net')?.textContent].join(' / '));
  }

  it('name Sophia Lind and Sofia Marin whole on the sample inbox, and everyone else by first name', () => {
    const people = SAMPLE_CHATS.map((c) => ({ chat: c.chat, name: c.name, network: c.network, picked: false }));
    expect(chips(people).slice(0, 6)).toEqual(['Mia / Telegram', 'Anna / Telegram', 'Sophia Lind / Telegram', 'Jonas / Telegram', 'Leo / Discord', 'Sofia Marin / Telegram']);
  });

  it('name a person by first name again once the one who read alike is not among the chips', () => {
    const people = SAMPLE_CHATS.filter((c) => c.chat !== 's_sofia').map((c) => ({ chat: c.chat, name: c.name, network: c.network, picked: false }));
    expect(chips(people).slice(0, 5)).toEqual(['Mia / Telegram', 'Anna / Telegram', 'Sophia / Telegram', 'Jonas / Telegram', 'Leo / Discord']);
  });
});
