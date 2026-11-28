// @vitest-environment happy-dom
// The demo page's one line under the buttons: why the lens is dark and what a click on it does, and in its place, in the
// same room, what the page has to say just now: a press of Hold to talk with the microphone off, the microphone's refusal,
// a script that did not play through, a new message that a typed line answers, a line from the address that waits.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bubble, Person } from '@fidget/shared';
import { screenFor } from '../src/screens';
import { COPY, asksAnswer, mountDemo } from '../src/web/page';

const css = readFileSync(fileURLToPath(import.meta.url).replace(/test\/web-under-line\.test\.ts$/, 'src/web/web.css'), 'utf8');
const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const ASKS: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };

function demo() {
  const root = document.createElement('div');
  const page = mountDemo(root);
  const note = root.querySelector<HTMLElement>('.w-note')!;
  return { root, page, note, says: () => (note.hidden ? null : note.textContent) };
}

afterEach(() => vi.useRealTimers());

describe('the line under the buttons', () => {
  it('says why the lens is dark and what a click on it does, with the keys on a wide screen and without them on a phone', () => {
    const { root } = demo();
    expect(root.querySelector('.w-keys-wide')?.textContent).toBe('He stays dark until he has something for you. Click the lens to see who is waiting. Space or enter taps too, and the arrows swipe.');
    expect(root.querySelector('.w-keys-small')?.textContent).toBe('He stays dark until he has something for you. Tap the lens to see who is waiting.');
  });

  it('gives its place to a note, in one room with it, so nothing moves', () => {
    const { root, note } = demo();
    const under = root.querySelector('.w-under');
    expect(under?.children.length).toBe(2);
    expect(note.parentElement).toBe(under);
    expect(note.nextElementSibling?.classList.contains('w-keys')).toBe(true);
    expect(css).toMatch(/\.w-note,\s*\.w-keys \{\s*grid-area: 1 \/ 1;/);
    expect(css).toMatch(/\.w-note:not\(\[hidden\]\) \+ \.w-keys \{\s*visibility: hidden;/);
  });

  it('after a press of Hold to talk with the microphone off says how he can hear, for a while', () => {
    vi.useFakeTimers();
    const { page, says } = demo();
    expect(page.hears()).toBe(false);
    page.holdFirst();
    expect(says()).toBe('Click Talk to him first, so he can hear you.');
    vi.advanceTimersByTime(4999);
    expect(says()).toBe(COPY.holdFirst);
    vi.advanceTimersByTime(1);
    expect(says()).toBeNull();
  });

  it('drops that line once the microphone is on', () => {
    const { page, says } = demo();
    page.holdFirst();
    page.mic('on');
    expect(page.hears()).toBe(true);
    expect(says()).toBeNull();
  });

  it('says a typed line answers a new message on the lens, only while the microphone is off', () => {
    const { page, says } = demo();
    page.answering(true);
    expect(says()).toBe('Type your answer in Try it while the message is up.');
    page.mic('on');
    expect(says()).toBeNull();
    page.mic('off');
    expect(says()).toBe(COPY.answer);
    page.answering(false);
    expect(says()).toBeNull();
  });

  it('says a line from the address is ready, under anything more pressing', () => {
    const { page, says } = demo();
    page.ready(true);
    expect(says()).toBe('Your line is ready. Press Say it.');
    page.mic('refused');
    expect(says()).toBe(COPY.refused);
    page.mic('off');
    page.ready(false);
    expect(says()).toBeNull();
  });

  it('says a script did not play through, in one sentence, and keeps the captions as they were', () => {
    const { root, page, says } = demo();
    page.caption({ failed: true });
    expect(says()).toBe('That scene did not play through, so reload the page to play it again.');
    expect(COPY.failed.match(/[.!?]/g)).toEqual(['.']);
    expect(root.querySelector<HTMLElement>('.w-captions')?.hidden).toBe(true);
  });

  it('has no em dash, never names the model and never says AI', () => {
    for (const text of Object.values(COPY)) {
      expect(text).not.toContain('\u2014');
      expect(text).not.toMatch(/\bAI\b|Claude/);
    }
  });
});

describe('the lens asking for an answer by voice', () => {
  const at = { now: new Date('2026-11-24T14:21:00Z'), zone: 'UTC', record: false };

  it('is read off a new message\'s own last line, however he listens', () => {
    for (const listen of ['always', 'hold'] as const) {
      expect(asksAnswer(screenFor({ k: 'incoming', person: mia, message: ASKS, gist: null }, { ...at, listen }).hint)).toBe(true);
    }
  });

  it('is over once the card is leaving, and is never read off a dark lens', () => {
    expect(asksAnswer(screenFor({ k: 'incoming', person: mia, message: ASKS, gist: null, leaving: true }, { ...at, listen: 'always' }).hint)).toBe(false);
    expect(asksAnswer(screenFor({ k: 'dark' }, { ...at, listen: 'always' }).hint)).toBe(false);
    expect(asksAnswer('')).toBe(false);
  });
});

describe('the phone frame', () => {
  it('keeps a control the keyboard reaches clear of the tab bar, in the frame and where the page itself scrolls', () => {
    expect(css).toMatch(/\.w-phone \{[^}]*scroll-padding-bottom: 72px;/);
    expect(css).toMatch(/@media \(max-width: 900px\) \{[^}]*html \{\s*scroll-padding-bottom: 72px;/);
  });

  it('wraps the things to try, so none is cut at the edge', () => {
    expect(css).toMatch(/\.w-phone \.fp-examples \{[^}]*overflow: visible;/);
    expect(css).toMatch(/\.w-phone \.fp-chip-rows \{[^}]*width: auto !important;/);
  });
});
