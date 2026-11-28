// @vitest-environment happy-dom
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pledge } from '@fidget/shared';
import { keyLooksRight, mountPhone, type PhoneState, type PhoneStatus } from '../src/phone';
import type { Art, TrailEntry } from '../src/types';
import { clock } from '../src/words';
import { keepsOpen, onItsTab } from './phone-tabs-rig';

const fakeArt: Art = {
  frames: () => 2,
  pose: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  mark: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  meter: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  blank: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
};

// Vitest leaves CSS imports empty, so the sheet is read from disk for the one test that needs the cascade.
const css = readFileSync(fileURLToPath(import.meta.url).replace(/test\/phone\.test\.ts$/, 'src/phone.css'), 'utf8');

const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };

const PEOPLE: PhoneState['people'] = [
  { chat: 's_mia', name: 'Mia Korhonen', network: 'telegram', picked: true },
  { chat: 's_anna', name: 'Anna Virtanen', network: 'telegram', picked: true },
  { chat: 's_jonas', name: 'Jonas Berg', network: 'telegram', picked: false },
  { chat: 's_leo', name: 'Leo Salminen', network: 'discord', picked: false },
];

const ZONE = 'Europe/Helsinki';
// Wednesday 25 November 2026, noon in Helsinki.
const NOW = new Date('2026-11-25T12:00:00+02:00');

function mount() {
  document.head.innerHTML = '';
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const page = mountPhone(root, actions, fakeArt, ZONE, () => NOW);
  return { root, actions, page };
}

function section(root: HTMLElement, name: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(`[data-section="${name}"]`);
  if (!el) throw new Error(`no section ${name}`);
  return name === 'keeps' ? keepsOpen(root) : onItsTab(el);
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

const KEEPS_ALL = [
  'He listens to the conversation you are in, to catch what he can answer.',
  "Words go to a speech service, and to the services that read them and write his answers. Fidget's server keeps no sound and no transcript; the voices he knows are kept as prints, numbers made from their sound, until you forget them under Voices he knows.",
  'The last minute and a half stays in memory so he can follow, then it is gone.',
  'He writes down short notes of what is worth keeping, and keeps them until you forget them under What he remembers.',
  "For the time, the weather and where you are, he uses your phone's clock, your connection's rough city and MET Norway's forecast, only to answer, and keeps none of it.",
  'Only your voice can write a message, and nothing is sent until you tap or tell him to send it.',
  'Promises stay on this phone until you tick them off.',
  "Today's trail stays on this phone and is gone tomorrow.",
];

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

  it('ends Settings with Help: a quiet "Show me around again", which starts the tour again', () => {
    const { root, actions } = mount();
    const settings = root.querySelector('[role="tabpanel"][data-tab="settings"]') as HTMLElement;
    const last = settings.querySelector('.fp-settings')?.lastElementChild as HTMLElement;
    expect(last.querySelector('.fp-group-name')?.textContent).toBe('Help');
    const again = button(last, 'Show me around again');
    expect(again.classList.contains('fp-text-button')).toBe(true);
    expect(again.className).not.toContain('fp-primary');
    again.click();
    expect(actions.again).toHaveBeenCalledTimes(1);
  });

  it('puts the parts on their tabs: what he does on Home and Today, what is set once in Settings, in named groups', () => {
    const { root } = mount();
    const titles = (tab: string) => [...root.querySelectorAll(`[data-tab="${tab}"][role="tabpanel"] :is(h1, h2)`)].map((h) => h.textContent);
    expect(titles('home')).toEqual(['Fidget', 'Try it', 'Latest', 'Next promise']);
    expect(titles('today')).toEqual(['Today', 'Today', 'Promises']);
    expect(titles('settings')).toEqual(['Settings', 'Messages', 'Your messages', 'Who can reach your lens', 'Listening', 'Listening', 'Privacy', 'What Fidget hears and keeps', 'Help']);
    const settings = root.querySelector('.fp-settings') as HTMLElement;
    expect([...settings.querySelectorAll('[data-section]')].map((el) => el.getAttribute('data-section'))).toEqual(['messages', 'people', 'listening', 'keeps']);
    expect(visibleText(section(root, 'keeps'))).toEqual(['What Fidget hears and keeps', ...KEEPS_ALL]);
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

  it('offers seven things to try on the sample inbox and three on your own messages, in order, after the note, the last one a question about the world with no name in front', () => {
    const { root, page } = mount();
    const tryIt = section(root, 'try');
    const chips = () => [...tryIt.querySelectorAll<HTMLButtonElement>('.fp-chip')].filter(shown).map((b) => b.textContent);
    const sample = [
      "Tell Mia I'm ten minutes late.",
      "When is Leo's birthday?",
      'Reply to Jonas.',
      "Tell Mia when Sophia's train gets in.",
      'What did Sophia say about the venue?',
      'Where did Jonas say to meet?',
      'Do I need a jacket?',
      'How far away is the moon?',
    ];
    expect(chips()).toEqual(sample);
    page.update(base);
    expect(chips()).toEqual(sample);
    page.update({ ...base, mode: 'account' });
    expect(chips()).toEqual(['Who did I talk to last?', 'What did I miss?', 'How far away is the moon?']);
    page.update(base);
    expect(chips()).toEqual(sample);
    expect(visibleText(tryIt)).toEqual(['Say it', 'Or just say it with your glasses on.', ...sample, 'Play a conversation', 'You and a friend talk. Fidget whispers what he knows and catches a promise, just to show you.']);
    for (const chip of tryIt.querySelectorAll('.fp-chip')) expect(chip.getAttribute('type')).toBe('button');
  });

  it('offers Play a conversation only while he hears the whole conversation, and says how to speak in hold to talk', () => {
    const { root, page } = mount();
    const tryIt = section(root, 'try');
    page.update({ ...base, voices: 'mine' });
    expect(visibleText(tryIt)).not.toContain('Play a conversation');
    expect(visibleText(tryIt)).not.toContain('You and a friend talk. Fidget whispers what he knows and catches a promise, just to show you.');
    expect(visibleText(tryIt)).toContain('Or just say it with your glasses on.');
    page.update({ ...base, listen: 'hold' });
    expect(visibleText(tryIt)).not.toContain('Play a conversation');
    expect(visibleText(tryIt)).toContain('Or hold your temple and say it.');
    expect(visibleText(tryIt)).not.toContain('Or just say it with your glasses on.');
    page.update(base);
    expect(visibleText(tryIt)).toContain('Play a conversation');
    expect(visibleText(tryIt)).toContain('Or just say it with your glasses on.');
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
      notsetup: 'Not set up. See Your messages.',
      paused: 'The sample inbox is resting. Put your own key in Settings.',
      busy: 'Too many people here are trying Fidget. It tries again by itself.',
      resting: 'Fidget is resting. It tries again in a few minutes.',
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
    // The key and its button open from a row under the first lines.
    expect(visibleText(messages)).toEqual([
      'Fidget is using a sample inbox. Nothing you send here goes anywhere.',
      'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.',
      'Use your own messages',
    ]);
    button(messages, 'Use your own messages').click();
    expect(visibleText(messages)).toEqual([
      'Fidget is using a sample inbox. Nothing you send here goes anywhere.',
      'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.',
      'Use your own messages',
      'Use my messages',
      'Make a key at web.chesly.app/api/keys. It needs a Chesly API plan.',
    ]);
    page.update({ ...base, mode: 'account' });
    expect(visibleText(messages)).toEqual(['Fidget is reading your own messages.', 'Back to the sample inbox']);
    button(messages, 'Back to the sample inbox').click();
    expect(actions.setKey).toHaveBeenCalledWith(null);
  });

  it('says in the status line what went wrong with the key, and where to fix it', () => {
    const { root, page } = mount();
    const status = root.querySelector('[data-status]') as HTMLElement;
    page.update({ ...base, status: 'notsetup', mode: 'account', keyProblem: 'refused' });
    expect(status.textContent).toBe('Key refused. See Your messages.');
    page.update({ ...base, status: 'notsetup', mode: 'account', keyProblem: 'plan' });
    expect(status.textContent).toBe('No API plan yet. See Your messages.');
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

  it('shows the listening mode, and off the record on Fidget’s card, and acts on them', () => {
    const { root, actions, page } = mount();
    const listening = section(root, 'listening');
    page.update({ ...base, listen: 'hold' });
    expect(button(listening, 'Hold to talk only').getAttribute('aria-checked')).toBe('true');
    expect(button(listening, 'Always listen').getAttribute('aria-checked')).toBe('false');
    button(listening, 'Always listen').click();
    expect(actions.setListen).toHaveBeenCalledWith('always');
    const card = section(root, 'fidget');
    button(card, 'Go off the record').click();
    expect(actions.setRecord).toHaveBeenCalledWith(true);
    page.update({ ...base, record: true, status: 'offrecord' });
    button(card, 'Listen again').click();
    expect(actions.setRecord).toHaveBeenCalledWith(false);
    expect([...listening.querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Go off the record');
  });

  it('fills Listen again on the black card while off the record, so the way back is the first thing seen there', () => {
    const { root, page } = mount();
    const card = section(root, 'fidget');
    const bg = (el: HTMLElement) => getComputedStyle(el).backgroundColor.replace(/\s/g, '').toLowerCase();
    const white = ['#ffffff', 'rgb(255,255,255)'];
    page.update(base);
    expect(white).not.toContain(bg(button(card, 'Go off the record')));
    page.update({ ...base, record: true, status: 'offrecord' });
    expect(white).toContain(bg(button(card, 'Listen again')));
  });

  it('says under the listening choices what Fidget hears, following the choices', () => {
    const { root, page } = mount();
    const listening = section(root, 'listening');
    const CHOICES = ['Always listen', 'Hold to talk only', 'The whole conversation', 'Only my voice'];
    const note = () => visibleText(listening).filter((t) => !CHOICES.includes(t));
    page.update(base);
    expect(note()).toEqual(['Fidget answers what he knows, whoever asks. Only your voice can write a message.']);
    page.update({ ...base, voices: 'mine' });
    expect(note()).toEqual(['Fidget listens to you only. What the glasses hear as another voice never leaves the phone.']);
    page.update({ ...base, listen: 'hold' });
    expect(note()).toEqual(['Hold your temple and say anything.']);
    button(listening, 'Always listen').click();
    expect(note()).toEqual(['Fidget answers what he knows, whoever asks. Only your voice can write a message.']);
    expect(visibleText(listening).join(' ')).not.toContain('say Fidget first');
  });

  it('offers whose voices to hear under the two listening choices, only while always listening', () => {
    const { root, page } = mount();
    const listening = section(root, 'listening');
    const groups = [...listening.querySelectorAll<HTMLElement>('[role="radiogroup"]')];
    expect(groups.map((g) => [...g.querySelectorAll('button')].map((b) => b.textContent))).toEqual([
      ['Always listen', 'Hold to talk only'],
      ['The whole conversation', 'Only my voice'],
    ]);
    expect(groups[1].getAttribute('aria-label')).toBeTruthy();
    page.update(base);
    expect(shown(groups[1])).toBe(true);
    page.update({ ...base, listen: 'hold' });
    expect(shown(groups[1])).toBe(false);
    button(listening, 'Always listen').click();
    expect(shown(groups[1])).toBe(true);
    const order = [...listening.querySelectorAll<HTMLElement>('h2, [role="radiogroup"], p, button:not([role])')].map((c) => c.getAttribute('role') ?? c.tagName.toLowerCase());
    expect(order).toEqual(['h2', 'radiogroup', 'radiogroup', 'p']);
  });

  it('shows the choice of voices and acts on it at once, and leaves a chosen one alone', () => {
    const { root, actions, page } = mount();
    const listening = section(root, 'listening');
    const whole = button(listening, 'The whole conversation');
    const mine = button(listening, 'Only my voice');
    page.update(base);
    expect([whole.getAttribute('aria-checked'), mine.getAttribute('aria-checked')]).toEqual(['true', 'false']);
    page.update({ ...base, voices: 'mine' });
    expect([whole.getAttribute('aria-checked'), mine.getAttribute('aria-checked')]).toEqual(['false', 'true']);
    mine.click();
    expect(actions.setVoices).not.toHaveBeenCalled();
    whole.click();
    expect(actions.setVoices).toHaveBeenCalledWith('all');
    expect([whole.getAttribute('aria-checked'), mine.getAttribute('aria-checked')]).toEqual(['true', 'false']);
    expect(visibleText(section(root, 'keeps'))[1]).toBe('He listens to the conversation you are in, to catch what he can answer.');
    mine.click();
    expect(actions.setVoices).toHaveBeenLastCalledWith('mine');
    expect(actions.setVoices).toHaveBeenCalledTimes(2);
    for (const b of [whole, mine]) expect([b.getAttribute('type'), b.getAttribute('role')]).toEqual(['button', 'radio']);
  });

  it('says what Fidget hears and keeps for each choice of voices', () => {
    const { root, page } = mount();
    const keeps = section(root, 'keeps');
    const lines = () => visibleText(keeps).slice(1);
    page.update(base);
    expect(lines()).toEqual(KEEPS_ALL);
    page.update({ ...base, voices: 'mine' });
    expect(lines()).toEqual(['He listens to your voice only. What the glasses hear as another voice never leaves the phone.', ...KEEPS_ALL.slice(1)]);
    page.update(base);
    expect(lines()).toEqual(KEEPS_ALL);
    // Hold to talk only: he hears nothing until the temple is held, whichever voices were chosen.
    for (const voices of ['all', 'mine'] as const) {
      page.update({ ...base, listen: 'hold', voices });
      expect(lines()).toEqual(['He listens only while you hold your temple.', ...KEEPS_ALL.slice(1)]);
    }
    // The line about promises comes before the last, whatever the choice.
    for (const choice of [{ listen: 'always', voices: 'all' }, { listen: 'always', voices: 'mine' }, { listen: 'hold', voices: 'all' }] as const) {
      page.update({ ...base, ...choice });
      const lines = visibleText(keeps).slice(1);
      expect(lines.at(-2)).toBe('Promises stay on this phone until you tick them off.');
      expect(lines).toHaveLength(KEEPS_ALL.length);
    }
  });

  it('plays a conversation of the wearer and a friend on the live session, so the lens can be seen to whisper', () => {
    vi.useFakeTimers();
    try {
      const { root, actions, page } = mount();
      page.update(base);
      const tryIt = section(root, 'try');
      const play = button(tryIt, 'Play a conversation');
      expect(play.getAttribute('type')).toBe('button');
      expect(visibleText(tryIt)).toContain('You and a friend talk. Fidget whispers what he knows and catches a promise, just to show you.');
      play.click();
      // Every line goes out marked as played: what comes of it is shown, and kept nowhere.
      expect(actions.say).toHaveBeenLastCalledWith('Are you coming to the match with Jonas later?', 'self', true);
      expect(play.disabled).toBe(true);
      expect(play.textContent).toBe('Playing…');
      vi.advanceTimersByTime(30_000);
      expect(actions.say.mock.calls.every(([, , played]) => played === true)).toBe(true);
      const said = actions.say.mock.calls.map(([text, who]) => [text, who]);
      expect(said).toEqual([
        ['Are you coming to the match with Jonas later?', 'self'],
        ['Yes! Where did Jonas say to meet before the match?', 'other'],
        ['I read that octopuses can open jars.', 'self'],
        ['How many hearts does an octopus have?', 'other'],
        ["I'll send you the photos tonight.", 'self'],
      ]);
      expect(play.disabled).toBe(false);
      expect(play.textContent).toBe('Play a conversation');
      // On the wearer's own messages, the friend asks only what Fidget knows.
      actions.say.mockClear();
      page.update({ ...base, mode: 'account' });
      play.click();
      vi.advanceTimersByTime(30_000);
      expect(actions.say.mock.calls.map(([, who]) => who)).toEqual(['self', 'other', 'self', 'other', 'self']);
      expect(actions.say.mock.calls.at(-1)).toEqual(["I'll send you the photos tonight.", 'self', true]);
      expect(actions.say.mock.calls.flat().join(' ')).not.toContain('Jonas');
    } finally {
      vi.useRealTimers();
    }
  });

  it('says the sample inbox is used while a script plays, whatever key is saved', () => {
    const { root, page } = mount();
    const messages = section(root, 'messages');
    const SCRIPT = 'A script is playing, so Fidget uses the sample inbox, whatever key is saved.';
    page.update(base);
    expect(visibleText(messages)).not.toContain(SCRIPT);
    page.update({ ...base, scripted: true });
    expect(visibleText(messages)).toContain(SCRIPT);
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
    expect(getComputedStyle(card).minHeight).toBe('188px');
    page.update({ ...base, status: 'paused' });
    expect(getComputedStyle(card).minHeight).toBe('188px');
    expect([canvas.width, canvas.height]).toEqual([192, 64]);
    const style = getComputedStyle(canvas);
    expect([style.width, style.height, style.right, style.bottom]).toEqual(['384px', '128px', '12px', '12px']);
    expect(style.imageRendering).toBe('pixelated');
  });

  it('paints exactly one button yellow in Try it and in Your messages, and nothing else but the open tab’s mark', () => {
    const { root, page } = mount();
    for (const mode of ['sample', 'account'] as const) {
      page.update({ ...base, mode, people: PEOPLE, trail: TRAIL });
      const mark = root.querySelector('[role="tab"][aria-selected="true"] .fp-tab-icon') as HTMLElement;
      expect(getComputedStyle(mark).backgroundColor.replace(/\s/g, '').toLowerCase()).toMatch(/^(#fef991|rgb\(254,249,145\))$/);
      const yellow = [...root.querySelectorAll<HTMLElement>('*')].filter((el) => !el.closest('.fp-tabbar')).filter((el) => {
        const bg = getComputedStyle(el).backgroundColor.replace(/\s/g, '').toLowerCase();
        return bg === '#fef991' || bg === 'rgb(254,249,145)';
      });
      expect(yellow.map((el) => el.textContent)).toEqual(['Say it', 'Use my messages']);
      expect(yellow.every((el) => el.tagName === 'BUTTON')).toBe(true);
      expect(yellow[0].closest('[data-section]')?.getAttribute('data-section')).toBe('try');
      expect(yellow[1].closest('[data-section]')?.getAttribute('data-section')).toBe('messages');
    }
  });

  it('shows the recent people as chips that toggle, Everyone last, and the line under them', () => {
    const { root, page } = mount();
    const people = section(root, 'people');
    page.update({ ...base, people: PEOPLE });
    expect(visibleText(people)).toEqual([
      'MiaTelegram',
      'AnnaTelegram',
      'JonasTelegram',
      'LeoDiscord',
      'Everyone',
      'Only their new messages light the lens. Messages from anyone else wait until you ask.',
    ]);
    const pressed = () => [...people.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['true', 'true', 'false', 'false', 'false']);
    page.update({ ...base, people: PEOPLE, everyone: true });
    expect(pressed()).toEqual(['false', 'false', 'false', 'false', 'true']);
    // with Everyone picked the line under the chips says so, and goes back once people are picked
    expect(visibleText(people).at(-1)).toBe('Every new message lights the lens.');
    page.update({ ...base, people: PEOPLE });
    expect(visibleText(people).at(-1)).toBe('Only their new messages light the lens. Messages from anyone else wait until you ask.');
    for (const b of people.querySelectorAll('button')) expect(b.getAttribute('type')).toBe('button');
  });

  it('keeps a person chip on one line: a long name ends in …, its network stays whole', () => {
    const { root, page } = mount();
    const people = section(root, 'people');
    page.update({ ...base, people: [{ chat: 's_max', name: 'Maximilianus-Konstantinopoulos Abernathy', network: 'googlechat', picked: false }] });
    const chip = button(people, 'Maximilianus-KonstantinopoulosGoogle Chat');
    expect(getComputedStyle(chip).whiteSpace).toBe('nowrap');
    const name = chip.querySelector<HTMLElement>('.fp-name')!;
    expect(name.textContent).toBe('Maximilianus-Konstantinopoulos');
    expect([getComputedStyle(name).overflow, getComputedStyle(name).textOverflow]).toEqual(['hidden', 'ellipsis']);
    expect(getComputedStyle(chip.querySelector('.fp-net')!).flexShrink).toBe('0');
  });

  it('names a chip by the whole name when another chat has the same first name, as the lens does', () => {
    const { root, page } = mount();
    const people = section(root, 'people');
    page.update({
      ...base,
      people: [
        { chat: 's_a1', name: 'Anna  Lee', network: 'whatsapp', picked: false },
        { chat: 's_a2', name: 'Anna Berg', network: 'whatsapp', picked: false },
        { chat: 's_leo', name: 'Leo Salminen', network: 'discord', picked: false },
      ],
    });
    expect(visibleText(people).slice(0, 3)).toEqual(['Anna LeeWhatsApp', 'Anna BergWhatsApp', 'LeoDiscord']);
  });

  it('shows Everyone alone before any chats arrive', () => {
    const { root } = mount();
    const people = section(root, 'people');
    expect(visibleText(people)).toEqual(['Everyone', 'Only their new messages light the lens. Messages from anyone else wait until you ask.']);
  });

  it('picks and unpicks a person, in the order of the chips, and shows it at once', () => {
    const { root, actions, page } = mount();
    const people = section(root, 'people');
    page.update({ ...base, people: PEOPLE });
    const jonas = button(people, 'JonasTelegram');
    jonas.click();
    expect(actions.setPicked).toHaveBeenLastCalledWith(['s_mia', 's_anna', 's_jonas']);
    expect(jonas.getAttribute('aria-pressed')).toBe('true');
    button(people, 'MiaTelegram').click();
    expect(actions.setPicked).toHaveBeenLastCalledWith(['s_anna', 's_jonas']);
    expect(button(people, 'MiaTelegram').getAttribute('aria-pressed')).toBe('false');
  });

  it('picks Everyone, and from Everyone a person tap picks only that person and a second tap on Everyone picks nobody', () => {
    const { root, actions, page } = mount();
    const people = section(root, 'people');
    page.update({ ...base, people: PEOPLE });
    button(people, 'Everyone').click();
    expect(actions.setPicked).toHaveBeenLastCalledWith('all');
    expect(button(people, 'Everyone').getAttribute('aria-pressed')).toBe('true');
    expect(button(people, 'MiaTelegram').getAttribute('aria-pressed')).toBe('false');
    button(people, 'LeoDiscord').click();
    expect(actions.setPicked).toHaveBeenLastCalledWith(['s_leo']);
    expect(button(people, 'Everyone').getAttribute('aria-pressed')).toBe('false');
    page.update({ ...base, people: PEOPLE, everyone: true });
    button(people, 'Everyone').click();
    expect(actions.setPicked).toHaveBeenLastCalledWith([]);
  });

  it('keeps the same chips across updates of the same people, so focus stays', () => {
    const { root, page } = mount();
    const people = section(root, 'people');
    page.update({ ...base, people: PEOPLE });
    const mia = button(people, 'MiaTelegram');
    page.update({ ...base, people: PEOPLE.map((p) => ({ ...p, picked: false })) });
    expect(button(people, 'MiaTelegram')).toBe(mia);
    expect(mia.getAttribute('aria-pressed')).toBe('false');
  });

  it('fills a picked chip with ink, as the chosen listening mode is, and leaves the others white', () => {
    const { root, page } = mount();
    const people = section(root, 'people');
    page.update({ ...base, people: PEOPLE });
    const bg = (el: HTMLElement) => getComputedStyle(el).backgroundColor.replace(/\s/g, '').toLowerCase();
    const ink = bg(button(section(root, 'listening'), 'Always listen'));
    expect(bg(button(people, 'MiaTelegram'))).toBe(ink);
    expect(bg(button(people, 'JonasTelegram'))).not.toBe(ink);
    expect(bg(button(people, 'Everyone'))).not.toBe(ink);
  });

  it('says Nothing yet today with nothing to clear', () => {
    const { root, page } = mount();
    const today = section(root, 'today');
    expect(visibleText(today)).toEqual(['Nothing yet today.']);
    page.update(base);
    expect(visibleText(today)).toEqual(['Nothing yet today.']);
  });

  it("shows today's exchanges newest first, each with its time, what was said and what came back", () => {
    const { root, page } = mount();
    const today = section(root, 'today');
    page.update({ ...base, trail: TRAIL });
    button(today, 'Show all 6').click();
    const turns = [...today.querySelectorAll<HTMLElement>('li')];
    expect(turns.map((li) => visibleText(li))).toEqual([
      [clock(TRAIL[0].at, ZONE), "“What's new with Anna?”", 'She is in for six and asks if you can bring the cake.'],
      [clock(TRAIL[1].at, ZONE), 'Mia: I got us the table by the window.'],
      [clock(TRAIL[2].at, ZONE), "“Tell Mia I'm ten minutes late.”", "Sent to Mia: I'm ten minutes late."],
      [clock(TRAIL[3].at, ZONE), '“Tell Leo the game is off.”', 'Not sent to Leo: The game is off.'],
      [clock(TRAIL[4].at, ZONE), '“What did Sofia say about the boat?”', 'Nothing about that from Sofia.'],
      [clock(TRAIL[5].at, ZONE), '“Who did I talk to last?”', 'Jonas, about where to meet.'],
    ]);
    expect(clock(TRAIL[0].at, ZONE)).toBe('18:42');
    expect(turns[0].querySelector('time')?.getAttribute('datetime')).toBe(TRAIL[0].at);
  });

  it('folds today after the newest three, so the settings stay near, and unfolds it on a tap', () => {
    const { root, page } = mount();
    const today = section(root, 'today');
    const turns = () => [...today.querySelectorAll<HTMLElement>('li')].filter(shown).map((li) => visibleText(li).at(-1));
    page.update({ ...base, trail: TRAIL.slice(0, 3) });
    expect(turns()).toEqual(TRAIL.slice(0, 3).map((t) => t.text));
    expect(visibleText(today)).not.toContain('Show all 3');
    expect(visibleText(today)[0]).toBe('Clear today');
    page.update({ ...base, trail: TRAIL });
    expect(turns()).toEqual(TRAIL.slice(0, 3).map((t) => t.text));
    const more = button(today, 'Show all 6');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    more.click();
    expect(turns()).toEqual(TRAIL.map((t) => t.text));
    expect(more.textContent).toBe('Show fewer');
    expect(more.getAttribute('aria-expanded')).toBe('true');
    // A new exchange keeps it open.
    page.update({ ...base, trail: [{ ...TRAIL[5], at: '2026-11-25T17:00:00.000Z' }, ...TRAIL] });
    expect(turns()).toHaveLength(7);
    button(today, 'Show fewer').click();
    expect(turns()).toHaveLength(3);
    expect(button(today, 'Show all 7').getAttribute('type')).toBe('button');
  });

  it('closes the fold again when today is cleared', () => {
    const { root, page } = mount();
    const today = section(root, 'today');
    page.update({ ...base, trail: TRAIL });
    button(today, 'Show all 6').click();
    page.update(base);
    page.update({ ...base, trail: TRAIL });
    expect([...today.querySelectorAll<HTMLElement>('li')].filter(shown)).toHaveLength(3);
  });

  it('gives every control a tap target of 44 px or more', () => {
    const { root, page } = mount();
    page.update({ ...base, people: PEOPLE, trail: TRAIL, pledges: PLEDGES });
    const px = (v: string) => Number.parseFloat(v) || 0;
    for (const b of root.querySelectorAll<HTMLElement>('button, input')) {
      const style = getComputedStyle(b);
      const hit = Math.max(px(style.height), px(style.minHeight));
      const reach = b.classList.contains('fp-chip') && !b.closest('.fp-examples') ? hit + 8 : hit;   // a person chip reaches 4 px past its edge each way
      expect(reach, b.textContent ?? '').toBeGreaterThanOrEqual(44);
    }
  });

  it('clears today with Clear today', () => {
    const { root, actions, page } = mount();
    const today = section(root, 'today');
    page.update({ ...base, trail: TRAIL });
    button(today, 'Clear today').click();
    expect(actions.clearTrail).toHaveBeenCalledTimes(1);
    page.update(base);
    expect(visibleText(today)).toEqual(['Nothing yet today.']);
  });
});

const LEO = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
function pledge(id: string, text: string, rest: Partial<Pledge> = {}): Pledge {
  return { id, text, mine: true, name: null, person: null, due: null, at: '2026-11-25T08:00:00+02:00', from: 'talk', ...rest };
}
// Three the wearer owes and two owed to them, in the order they were made.
const PLEDGES: Pledge[] = [
  pledge('p_deck', 'Send Leo the deck by Friday.', { name: 'Leo', person: LEO, due: '2026-11-27T09:00:00+02:00', at: '2026-11-24T10:00:00+02:00' }),
  pledge('p_pay', 'Alex pays you back tomorrow.', { mine: false, name: 'Alex', due: '2026-11-26T09:00:00+02:00', at: '2026-11-25T09:00:00+02:00' }),
  pledge('p_call', 'Call mum back.', { name: 'Mum', at: '2026-11-25T09:30:00+02:00' }),
  pledge('p_photos', 'Send the photos.', { at: '2026-11-25T10:00:00+02:00' }),
  pledge('p_book', 'They return your book.', { mine: false, due: '2026-11-25T18:30:00+02:00', at: '2026-11-25T11:00:00+02:00', from: 'message' }),
];

describe('the Promises section', () => {
  const rows = (root: HTMLElement) =>
    [...section(root, 'promises').querySelectorAll<HTMLElement>('li')].filter(shown).map((li) => visibleText(li).filter((t) => t !== ''));

  it('stands on the Today tab under today\'s trail, and says how it starts when nothing is kept', () => {
    const { root, page } = mount();
    const promises = section(root, 'promises');
    expect(promises.closest('[role="tabpanel"]')?.getAttribute('data-tab')).toBe('today');
    expect(promises.previousElementSibling?.getAttribute('data-section')).toBe('today');
    expect(promises.nextElementSibling).toBeNull();
    expect(promises.querySelector('h2')?.textContent).toBe('Promises');
    const empty = ['Nothing yet. Promise someone something out loud, and Fidget keeps it.'];
    expect(visibleText(promises)).toEqual(empty);
    page.update(base);
    expect(visibleText(promises)).toEqual(empty);
    expect([...promises.querySelectorAll<HTMLElement>('h3')].filter(shown)).toHaveLength(0);
  });

  it('groups what you owe first, then what is owed to you, naming a group only when it has any', () => {
    const { root, page } = mount();
    const promises = section(root, 'promises');
    const groups = () => [...promises.querySelectorAll<HTMLElement>('h3')].filter(shown).map((h) => h.textContent);
    page.update({ ...base, pledges: PLEDGES });
    expect(groups()).toEqual(['You owe', 'Owed to you']);
    expect(visibleText(promises)).not.toContain('Nothing yet. Promise someone something out loud, and Fidget keeps it.');
    // A dated one comes by its time, the soonest first; one with no date after them, the newest first.
    expect(rows(root).map((r) => r[0])).toEqual([
      'Send Leo the deck by Friday.',
      'Send the photos.',
      'Call mum back.',
      'They return your book.',
      'Alex pays you back tomorrow.',
    ]);
    page.update({ ...base, pledges: PLEDGES.filter((p) => p.mine) });
    expect(groups()).toEqual(['You owe']);
    page.update({ ...base, pledges: PLEDGES.filter((p) => !p.mine) });
    expect(groups()).toEqual(['Owed to you']);
  });

  it('puts under each promise, quietly, the first name and when, one of the two, or no date', () => {
    const { root, page } = mount();
    page.update({ ...base, pledges: PLEDGES });
    expect(rows(root)).toEqual([
      ['Send Leo the deck by Friday.', 'Leo · on Friday'],
      ['Send the photos.', 'no date'],
      ['Call mum back.', 'Mum'],
      ['They return your book.', 'tonight'],
      ['Alex pays you back tomorrow.', 'Alex · tomorrow'],
    ]);
    // The tick is a button with no text of its own: its name says what it does.
    for (const tick of section(root, 'promises').querySelectorAll('.fp-tick')) expect(tick.textContent).toBe('');
  });

  it('names the person by the inbox’s first name, or the first name said', () => {
    const { root, page } = mount();
    page.update({ ...base, pledges: [pledge('a', 'Send Leo the deck.', { name: 'leo', person: LEO }), pledge('b', 'Anna sends the menu.', { mine: false, name: 'Anna Virtanen' })] });
    expect(rows(root).map((r) => r[1])).toEqual(['Leo', 'Anna']);
  });

  it('ticks a promise off with a round 44 px button: donePledge once, and the row leaves', () => {
    vi.useFakeTimers();
    try {
      const { root, actions, page } = mount();
      page.update({ ...base, pledges: PLEDGES });
      const promises = section(root, 'promises');
      const tick = promises.querySelector<HTMLButtonElement>('button[aria-label="Done: Send the photos."]') as HTMLButtonElement;
      expect(tick.getAttribute('type')).toBe('button');
      expect(getComputedStyle(tick).width).toBe('44px');
      expect(getComputedStyle(tick).height).toBe('44px');
      tick.click();
      tick.click();
      expect(actions.donePledge).toHaveBeenCalledTimes(1);
      expect(actions.donePledge).toHaveBeenCalledWith('p_photos');
      expect(actions.say).not.toHaveBeenCalled();   // a tick never writes or sends anything
      vi.advanceTimersByTime(1000);
      expect(rows(root).map((r) => r[0])).not.toContain('Send the photos.');
      expect(rows(root)).toHaveLength(4);
      // The state that follows agrees, and the row stays gone.
      page.update({ ...base, pledges: PLEDGES.filter((p) => p.id !== 'p_photos') });
      expect(rows(root)).toHaveLength(4);
      expect(actions.donePledge).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a ticked row in place while it shows the tick, even when the state drops it first', () => {
    vi.useFakeTimers();
    try {
      const { root, page } = mount();
      page.update({ ...base, pledges: PLEDGES });
      const promises = section(root, 'promises');
      const tick = promises.querySelector<HTMLButtonElement>('button[aria-label="Done: Call mum back."]') as HTMLButtonElement;
      tick.click();
      page.update({ ...base, pledges: PLEDGES.filter((p) => p.id !== 'p_call') });
      expect(rows(root).map((r) => r[0])).toContain('Call mum back.');
      expect(tick.getAttribute('aria-pressed')).toBe('true');
      vi.advanceTimersByTime(1000);
      expect(rows(root).map((r) => r[0])).not.toContain('Call mum back.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves the focus to the next tick when a focused one leaves, then the one before, then the title', () => {
    vi.useFakeTimers();
    try {
      const { root, page } = mount();
      const promises = section(root, 'promises');
      const two = PLEDGES.filter((p) => p.mine && p.due === null);   // Send the photos, then Call mum back
      page.update({ ...base, pledges: two });
      const ticks = () => [...promises.querySelectorAll<HTMLButtonElement>('.fp-tick')].filter(shown);
      const [first, second] = ticks();
      first.focus();
      first.click();
      vi.advanceTimersByTime(1000);
      expect(document.activeElement).toBe(second);
      second.click();
      vi.advanceTimersByTime(1000);
      expect(document.activeElement).toBe(promises.querySelector('h2'));
      // the list emptied by a tick, so the line says they are done
      expect(visibleText(promises)).toEqual(['All done. Promise someone something out loud, and Fidget keeps it.']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('follows a new state without remaking the rows, so a focused tick keeps its focus', () => {
    const { root, page } = mount();
    const promises = section(root, 'promises');
    page.update({ ...base, pledges: PLEDGES.slice(0, 2) });
    const tick = promises.querySelector<HTMLButtonElement>('button[aria-label="Done: Send Leo the deck by Friday."]') as HTMLButtonElement;
    tick.focus();
    page.update({ ...base, pledges: PLEDGES });
    expect(promises.querySelector('button[aria-label="Done: Send Leo the deck by Friday."]')).toBe(tick);
    expect(document.activeElement).toBe(tick);
    page.update({ ...base, pledges: PLEDGES, trail: TRAIL });
    expect(document.activeElement).toBe(tick);
    expect(rows(root)).toHaveLength(5);
  });

  it('folds after five, as Today folds, so the settings stay near, and unfolds on a tap', () => {
    const { root, page } = mount();
    const promises = section(root, 'promises');
    const more = Array.from({ length: 3 }, (_, i) => pledge(`x${i}`, `Thing ${i}.`, { at: `2026-11-25T11:1${i}:00+02:00` }));
    page.update({ ...base, pledges: PLEDGES });
    expect(rows(root)).toHaveLength(5);
    expect(visibleText(promises).some((t) => t.startsWith('Show all'))).toBe(false);
    page.update({ ...base, pledges: [...PLEDGES, ...more] });
    expect(rows(root)).toHaveLength(5);
    const fold = button(promises, 'Show all 8');
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    fold.click();
    expect(rows(root)).toHaveLength(8);
    expect(fold.textContent).toBe('Show fewer');
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    button(promises, 'Show fewer').click();
    expect(rows(root)).toHaveLength(5);
    // A group with none of its rows showing is not named.
    page.update({ ...base, pledges: [...more, ...PLEDGES.filter((p) => p.mine)] });
    expect([...promises.querySelectorAll<HTMLElement>('h3')].filter(shown).map((h) => h.textContent)).toEqual(['You owe']);
  });

  it('wraps a long promise', () => {
    const { root, page } = mount();
    const long = 'Send Leo the signed contract, the deck and the two invoices from October before the board meets.';
    page.update({ ...base, pledges: [pledge('l', long, { name: 'Leo', person: LEO })] });
    const what = section(root, 'promises').querySelector<HTMLElement>('.fp-pledge-what') as HTMLElement;
    expect(what.textContent).toBe(long);
    expect(getComputedStyle(what).overflowWrap).toBe('anywhere');
  });
});

// Each text as the controller keeps it: ready to show, the same on the lens and on the phone.
const TRAIL: TrailEntry[] = [
  { at: '2026-11-25T16:42:00.000Z', said: "What's new with Anna?", who: 'Anna Virtanen', net: 'telegram', text: 'She is in for six and asks if you can bring the cake.', kind: 'answer' },
  { at: '2026-11-25T16:30:00.000Z', said: '', who: 'Mia Korhonen', net: 'telegram', text: 'Mia: I got us the table by the window.', kind: 'incoming' },
  { at: '2026-11-25T16:12:00.000Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram', text: "Sent to Mia: I'm ten minutes late.", kind: 'sent' },
  { at: '2026-11-25T15:05:00.000Z', said: 'Tell Leo the game is off.', who: 'Leo Salminen', net: 'discord', text: 'Not sent to Leo: The game is off.', kind: 'dropped' },
  { at: '2026-11-25T11:20:00.000Z', said: 'What did Sofia say about the boat?', who: 'Sofia Marin', net: 'telegram', text: 'Nothing about that from Sofia.', kind: 'notfound' },
  { at: '2026-11-25T08:01:00.000Z', said: 'Who did I talk to last?', who: null, net: null, text: 'Jonas, about where to meet.', kind: 'answer' },
];
