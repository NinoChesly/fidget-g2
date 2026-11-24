// @vitest-environment happy-dom
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keyLooksRight, mountPhone, type PhoneState, type PhoneStatus } from '../src/phone';
import type { Art } from '../src/types';

const fakeArt: Art = {
  frames: () => 2,
  pose: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  mark: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
};

// Vitest leaves CSS imports empty, so the sheet is read from disk for the one test that needs the cascade.
const css = readFileSync(fileURLToPath(import.meta.url).replace(/test\/phone\.test\.ts$/, 'src/phone.css'), 'utf8');

const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', record: false, keyProblem: 'none' };

function mount() {
  document.head.innerHTML = '';
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setRecord: vi.fn() };
  const page = mountPhone(root, actions, fakeArt);
  return { root, actions, page };
}

function section(root: HTMLElement, name: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(`[data-section="${name}"]`);
  if (!el) throw new Error(`no section ${name}`);
  return el;
}

function button(scope: HTMLElement, text: string): HTMLButtonElement {
  const found = [...scope.querySelectorAll('button')].find((b) => b.textContent === text);
  if (!found) throw new Error(`no button ${text}`);
  return found;
}

function field(scope: HTMLElement, placeholder: string): HTMLInputElement {
  const el = scope.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`);
  if (!el) throw new Error(`no field ${placeholder}`);
  return el;
}

function shown(el: HTMLElement): boolean {
  for (let at: HTMLElement | null = el; at; at = at.parentElement) if (at.hidden) return false;
  return true;
}

function visibleText(scope: HTMLElement): string[] {
  return [...scope.querySelectorAll<HTMLElement>('p, li, button')].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
}

const KEY = 'ck_live_abcdefghijklmnop';

describe('keyLooksRight', () => {
  it('takes a live key of 16 characters or more after the prefix', () => {
    expect(keyLooksRight(KEY)).toBe(true);
    expect(keyLooksRight(`  ${KEY}x\n`)).toBe(true);
  });

  it('refuses anything else', () => {
    expect(keyLooksRight('ck_live_abcdefghijklmno')).toBe(false);
    expect(keyLooksRight('ck_test_abcdefghijklmnop')).toBe(false);
    expect(keyLooksRight('ck_live_abcdefgh ijklmnop')).toBe(false);
    expect(keyLooksRight('')).toBe(false);
  });
});

describe('mountPhone', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('builds the five parts in order', () => {
    const { root } = mount();
    const titles = [...root.querySelectorAll('h1, h2')].map((h) => h.textContent);
    expect(titles).toEqual(['Fidget', 'Try it', 'Your messages', 'Listening', 'What Fidget hears and keeps']);
    expect(visibleText(section(root, 'keeps'))).toEqual([
      'Only your own voice leaves the phone.',
      'Your words go to a speech service and are not stored.',
      'A few messages go to an AI to write one line, and are not stored.',
      'Nothing is sent until you tap, and you get two seconds to stop it.',
    ]);
    expect(visibleText(section(root, 'try'))).toContain('Or just say it with your glasses on.');
  });

  it('says the trimmed text with Say it and clears the field', () => {
    const { root, actions } = mount();
    const input = field(root, "Type what you'd say");
    input.value = '  Tell Mia I am late.  ';
    button(section(root, 'try'), 'Say it').click();
    expect(actions.say).toHaveBeenCalledWith('Tell Mia I am late.');
    expect(input.value).toBe('');
  });

  it('says the text with the Return key', () => {
    const { root, actions } = mount();
    const input = field(root, "Type what you'd say");
    input.value = 'Where did Jonas say to meet?';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(actions.say).toHaveBeenCalledTimes(1);
    expect(actions.say).toHaveBeenCalledWith('Where did Jonas say to meet?');
    expect(input.value).toBe('');
  });

  it('does nothing for an empty field', () => {
    const { root, actions } = mount();
    const input = field(root, "Type what you'd say");
    input.value = '   ';
    button(section(root, 'try'), 'Say it').click();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(actions.say).not.toHaveBeenCalled();
  });

  it('offers five things to try on the sample inbox and two on your own messages, in order, after the note', () => {
    const { root, page } = mount();
    const tryIt = section(root, 'try');
    const chips = () => [...tryIt.querySelectorAll<HTMLButtonElement>('.fp-chip')].filter(shown).map((b) => b.textContent);
    const sample = [
      "Tell Mia I'm ten minutes late.",
      'What did Sophia say about the venue?',
      'Where did Jonas say to meet?',
      'Who did I talk to last?',
      "What's new with Anna?",
    ];
    expect(chips()).toEqual(sample);
    page.update(base);
    expect(chips()).toEqual(sample);
    page.update({ ...base, mode: 'account' });
    expect(chips()).toEqual(['Who did I talk to last?', 'What did I miss?']);
    page.update(base);
    expect(chips()).toEqual(sample);
    expect(visibleText(tryIt)).toEqual(['Say it', 'Or just say it with your glasses on.', ...sample]);
    for (const chip of tryIt.querySelectorAll('.fp-chip')) expect(chip.getAttribute('type')).toBe('button');
  });

  it('never paints a chip yellow', () => {
    const { root, page } = mount();
    for (const mode of ['sample', 'account'] as const) {
      page.update({ ...base, mode });
      const chips = [...root.querySelectorAll<HTMLElement>('.fp-chip')].filter(shown);
      expect(chips.length).toBeGreaterThan(0);
      for (const chip of chips) {
        const bg = getComputedStyle(chip).backgroundColor.replace(/\s/g, '').toLowerCase();
        expect(bg).not.toBe('#fef991');
        expect(bg).not.toBe('rgb(254,249,145)');
        expect(chip.classList.contains('fp-primary')).toBe(false);
      }
    }
  });

  it('says a chip at once and leaves the field alone', () => {
    const { root, actions, page } = mount();
    const tryIt = section(root, 'try');
    const input = field(root, "Type what you'd say");
    input.value = 'half a thought';
    button(tryIt, 'Where did Jonas say to meet?').click();
    expect(actions.say).toHaveBeenCalledTimes(1);
    expect(actions.say).toHaveBeenCalledWith('Where did Jonas say to meet?');
    expect(input.value).toBe('half a thought');
    page.update({ ...base, mode: 'account' });
    button(tryIt, 'What did I miss?').click();
    expect(actions.say).toHaveBeenLastCalledWith('What did I miss?');
    expect(input.value).toBe('half a thought');
  });

  it('says who is in the sample inbox only on the sample inbox', () => {
    const { root, page } = mount();
    const messages = section(root, 'messages');
    const line = 'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.';
    page.update(base);
    expect(visibleText(messages)).toContain(line);
    page.update({ ...base, mode: 'account' });
    expect(visibleText(messages)).not.toContain(line);
    page.update({ ...base, mode: 'account', keyProblem: 'plan' });
    expect(visibleText(messages)).not.toContain(line);
  });

  it('refuses a key that does not look right, and does not save it', () => {
    const { root, actions } = mount();
    const messages = section(root, 'messages');
    const input = field(messages, 'Paste a Chesly API key');
    input.value = 'sk-not-a-chesly-key';
    button(messages, 'Use my messages').click();
    expect(actions.setKey).not.toHaveBeenCalled();
    expect(visibleText(messages)).toContain("That doesn't look like a Chesly key.");
  });

  it('saves a good key trimmed, empties the field and never writes the key into the page', () => {
    const { root, actions } = mount();
    const messages = section(root, 'messages');
    const input = field(messages, 'Paste a Chesly API key');
    input.value = 'sk-wrong';
    button(messages, 'Use my messages').click();
    input.value = `  ${KEY}  `;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(actions.setKey).toHaveBeenCalledWith(KEY);
    expect(input.value).toBe('');
    expect(visibleText(messages)).not.toContain("That doesn't look like a Chesly key.");
    expect(input.type).toBe('password');
    expect(root.innerHTML).not.toContain(KEY);
  });

  it('shows the status line for each status', () => {
    const { root, page } = mount();
    const lines: Record<PhoneStatus, string> = {
      starting: 'Starting…',
      listening: 'Listening',
      hold: 'Hold to talk',
      offrecord: 'Off the record',
      offline: 'No connection',
      notsetup: 'Not set up. See below.',
      paused: 'The sample inbox is resting. Use your own key below.',
      nomic: 'No microphone. Type below.',
      nohear: 'Hearing is down for a moment. Type below.',
    };
    const status = root.querySelector('[data-status]') as HTMLElement;
    expect(status.textContent).toBe('Starting…');
    for (const [s, line] of Object.entries(lines)) {
      page.update({ ...base, status: s as PhoneStatus });
      expect(status.textContent).toBe(line);
    }
  });

  it('switches the messages section between the sample inbox and an account', () => {
    const { root, actions, page } = mount();
    const messages = section(root, 'messages');
    page.update(base);
    expect(visibleText(messages)).toEqual([
      'Fidget is using a sample inbox. Nothing you send here goes anywhere.',
      'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.',
      'Use my messages',
      'Make a key at web.chesly.app/api/keys. It needs a Chesly API plan.',
    ]);
    page.update({ ...base, mode: 'account' });
    expect(visibleText(messages)).toEqual(['Fidget is reading your own messages.', 'Back to the sample inbox']);
    button(messages, 'Back to the sample inbox').click();
    expect(actions.setKey).toHaveBeenCalledWith(null);
  });

  it('shows a refused key and a missing plan', () => {
    const { root, page } = mount();
    const messages = section(root, 'messages');
    page.update({ ...base, status: 'notsetup', keyProblem: 'refused' });
    expect(visibleText(messages)).toContain('That key was refused.');
    page.update({ ...base, status: 'notsetup', mode: 'account', keyProblem: 'plan' });
    expect(visibleText(messages)).toContain('That account has no API plan yet.');
    expect(visibleText(messages)).not.toContain('Fidget is reading your own messages.');
    page.update({ ...base, mode: 'account' });
    expect(visibleText(messages)).not.toContain('That account has no API plan yet.');
  });

  it('shows the listening mode and the record button, and acts on them', () => {
    const { root, actions, page } = mount();
    const listening = section(root, 'listening');
    page.update({ ...base, listen: 'hold' });
    expect(button(listening, 'Hold to talk only').getAttribute('aria-checked')).toBe('true');
    expect(button(listening, 'Always listen').getAttribute('aria-checked')).toBe('false');
    button(listening, 'Always listen').click();
    expect(actions.setListen).toHaveBeenCalledWith('always');
    button(listening, 'Go off the record').click();
    expect(actions.setRecord).toHaveBeenCalledWith(true);
    page.update({ ...base, record: true, status: 'offrecord' });
    button(listening, 'Listen again').click();
    expect(actions.setRecord).toHaveBeenCalledWith(false);
  });

  it('does not throw when there is no canvas to draw Fidget on', () => {
    const { page } = mount();
    expect(() => page.fidget('read', 1)).not.toThrow();
    expect(() => page.fidget('read', 1)).not.toThrow();
  });

  it('keeps the card of Fidget one height for every status, with him at twice his size in hard pixels', () => {
    const { root, page } = mount();
    const card = section(root, 'fidget');
    const canvas = card.querySelector('canvas') as HTMLCanvasElement;
    expect(getComputedStyle(card).height).toBe('168px');
    page.update({ ...base, status: 'paused' });
    expect(getComputedStyle(card).height).toBe('168px');
    expect([canvas.width, canvas.height]).toEqual([192, 64]);
    const style = getComputedStyle(canvas);
    expect([style.width, style.height, style.right, style.bottom]).toEqual(['384px', '128px', '12px', '12px']);
    expect(style.imageRendering).toBe('pixelated');
  });

  it('paints exactly one button yellow in Try it and in Your messages, and nothing else', () => {
    const { root, page } = mount();
    for (const mode of ['sample', 'account'] as const) {
      page.update({ ...base, mode });
      const yellow = [...root.querySelectorAll<HTMLElement>('*')].filter((el) => {
        const bg = getComputedStyle(el).backgroundColor.replace(/\s/g, '').toLowerCase();
        return bg === '#fef991' || bg === 'rgb(254,249,145)';
      });
      expect(yellow.map((el) => el.textContent)).toEqual(['Say it', 'Use my messages']);
      expect(yellow.every((el) => el.tagName === 'BUTTON')).toBe(true);
      expect(yellow[0].closest('[data-section]')?.getAttribute('data-section')).toBe('try');
      expect(yellow[1].closest('[data-section]')?.getAttribute('data-section')).toBe('messages');
    }
  });
});
