// @vitest-environment happy-dom
// The line typed under "Try it": it stays when the link could not take it, comes back when the link goes before anything
// came back for it, and on a touch screen the field lets go of the keyboard once it is said.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountPhone, type PhoneState } from '../src/phone';
import type { Art, TrailEntry } from '../src/types';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const START = new Date('2026-11-25T12:00:00+02:00').getTime();
const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
const turn = (said: string, text: string): TrailEntry => ({ at: new Date(START).toISOString(), said, who: null, net: null, text, kind: 'answer' });
const LINE = 'What did Sophia say about the venue?';

function mount(takes = true) {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  let at = START;
  const actions = { say: vi.fn(() => takes), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date(at));
  page.update(base);
  const field = root.querySelector<HTMLInputElement>('[data-section="try"] input') as HTMLInputElement;
  const say = (text: string): void => {
    field.value = text;
    [...root.querySelectorAll<HTMLButtonElement>('[data-section="try"] button')].find((b) => b.textContent === 'Say it')?.click();
  };
  return { root, page, actions, field, say, wait: (ms: number) => { at += ms; } };
}

afterEach(() => vi.unstubAllGlobals());

describe('a line typed under Try it', () => {
  it('leaves the field once it is said', () => {
    const { actions, field, say } = mount();
    say(LINE);
    expect(actions.say).toHaveBeenCalledWith(LINE);
    expect(field.value).toBe('');
  });

  it('stays in the field when the link could not take it', () => {
    const { actions, field, say } = mount(false);
    say(LINE);
    expect(actions.say).toHaveBeenCalledWith(LINE);
    expect(field.value).toBe(LINE);
  });

  it('comes back to the empty field when the link goes before anything came back for it, once', () => {
    const { page, field, say } = mount();
    say(LINE);
    page.update({ ...base, status: 'starting' });
    expect(field.value).toBe('');
    page.update({ ...base, status: 'offline' });
    expect(field.value).toBe(LINE);
    field.value = '';
    page.update({ ...base, status: 'offline' });
    expect(field.value).toBe('');
  });

  it('does not come back once something came back for it', () => {
    const { page, field, say } = mount();
    say(LINE);
    page.update({ ...base, trail: [turn(LINE, 'The old sawmill, at seven.')] });
    page.update({ ...base, status: 'offline', trail: [turn(LINE, 'The old sawmill, at seven.')] });
    expect(field.value).toBe('');
  });

  it('never takes the place of what was typed since, and is let go after a minute and a half', () => {
    const typed = mount();
    typed.say(LINE);
    typed.field.value = 'Reply to Jonas.';
    typed.page.update({ ...base, status: 'offline' });
    expect(typed.field.value).toBe('Reply to Jonas.');
    const late = mount();
    late.say(LINE);
    late.wait(91_000);
    late.page.update({ ...base, status: 'offline' });
    expect(late.field.value).toBe('');
  });

  it('a line of the examples is not typed, so it is never put in the field', () => {
    const { root, page, field } = mount();
    [...root.querySelectorAll<HTMLButtonElement>('[data-section="try"] .fp-chip')].find((b) => b.textContent === "When is Leo's birthday?")?.click();
    page.update({ ...base, status: 'offline' });
    expect(field.value).toBe('');
  });
});

describe('the keyboard on a touch screen', () => {
  const pointer = (coarse: boolean): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }));
  };

  it('drops once a line is said: the field lets go of the focus', () => {
    pointer(true);
    const { field, say } = mount();
    field.focus();
    say(LINE);
    expect(document.activeElement).not.toBe(field);
  });

  it('with a mouse the field keeps the focus, for the next line', () => {
    pointer(false);
    const { field, say } = mount();
    field.focus();
    say(LINE);
    expect(document.activeElement).toBe(field);
  });

  it('a line the link could not take keeps the focus too, to be said again', () => {
    pointer(true);
    const { field, say } = mount(false);
    field.focus();
    say(LINE);
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe(LINE);
  });
});
