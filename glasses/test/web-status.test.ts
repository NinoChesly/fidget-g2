// @vitest-environment happy-dom
// The phone card's status in a browser: before the page's microphone is on nothing is heard, so it never says "Listening"
// there; once the microphone is on, it says what the glasses say. And the line under "Try it" in hold mode speaks of the
// page's Hold to talk, never of a temple. The glasses keep their own words for both.

import { describe, expect, it, vi } from 'vitest';
import { mountPhone, type PhoneState, type StatusNote, type TryNote } from '../src/phone';
import type { Art } from '../src/types';
import { COPY, TRY_NOTE, micStatus } from '../src/web/page';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };

function phone(tryNote?: TryNote, statusNote?: StatusNote): { status: () => string; note: () => string; update: (s: PhoneState) => void } {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date('2026-11-25T12:00:00+02:00'), tryNote, statusNote);
  return {
    status: () => root.querySelector('[data-status]')?.textContent ?? '',
    note: () => root.querySelector('[data-section="try"] .fp-note')?.textContent ?? '',
    update: page.update,
  };
}

describe('the phone card\'s status in a browser', () => {
  it('says how to reach him until the microphone is on, then what the glasses say, and again once it is off', () => {
    const status = micStatus();
    const page = phone(TRY_NOTE, status.note);
    page.update(base);
    expect(page.status()).toBe('Type a line, or click Talk to him.');
    expect(page.status()).not.toMatch(/listening/i);
    status.mic('starting');
    expect(page.status()).toBe('Type a line, or click Talk to him.');
    status.mic('on');
    expect(page.status()).toBe('Listening');
    status.mic('off');
    expect(page.status()).toBe('Type a line, or click Talk to him.');
    status.mic('refused');
    expect(page.status()).toBe('Type a line, or click Talk to him.');
  });

  it('keeps the phone\'s words for every other status', () => {
    const page = phone(TRY_NOTE, micStatus().note);
    for (const [s, words] of [['hold', 'Hold to talk'], ['offline', 'No connection'], ['offrecord', 'Off the record'], ['nomic', 'No microphone. Type below.']] as const) {
      page.update({ ...base, status: s });
      expect(page.status()).toBe(words);
    }
  });

  it('is the glasses\' own where the host words nothing', () => {
    const page = phone();
    page.update(base);
    expect(page.status()).toBe('Listening');
  });
});

describe('the line under Try it in a browser', () => {
  it('speaks of Talk to him, and in hold mode of Hold to talk, never of a temple', () => {
    const page = phone(TRY_NOTE, micStatus().note);
    page.update(base);
    expect(page.note()).toBe('Or click Talk to him and say it.');
    page.update({ ...base, listen: 'hold', status: 'hold' });
    expect(page.note()).toBe('Or press Hold to talk and say it.');
    expect(page.note()).not.toMatch(/temple/);
  });

  it('is the glasses\' own on the glasses', () => {
    const page = phone();
    page.update({ ...base, listen: 'hold', status: 'hold' });
    expect(page.note()).toBe('Or hold your temple and say it.');
  });

  it('names only the page\'s own buttons, with no em dash', () => {
    expect(COPY.hold).toBe('Hold to talk');
    expect(COPY.talk).toBe('Talk to him');
    for (const line of [COPY.tryNoteHold, COPY.notHearing]) expect(line).not.toMatch(/\u2014/);
  });
});
