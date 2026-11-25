// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pledge } from '@fidget/shared';
import { mountPhone, type PhoneState, type PhoneStatus } from '../src/phone';
import { pretextMeasure } from '../src/renderer';
import { screenFor } from '../src/screens';
import type { Art, TrailEntry } from '../src/types';

// What a person reads on the lens or the phone never names Claude or its maker, never says AI, has no em dash and never says "the first".
const BANNED = /claude|anthropic|\bA\.?I\b|\u2014|\bthe first\b/i;

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };

describe('the phone page, in every state', () => {
  afterEach(() => vi.useRealTimers());

  const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
  const STATUSES: PhoneStatus[] = ['starting', 'listening', 'hold', 'offrecord', 'offline', 'notsetup', 'paused', 'nomic', 'nohear'];
  const PEOPLE: PhoneState['people'] = [
    { chat: 's_mia', name: 'Mia Korhonen', network: 'telegram', picked: true },
    { chat: 's_sophia', name: 'Sophia Lind', network: 'slack', picked: false },
    { chat: 's_sofia', name: 'Sofia Marin', network: 'slack', picked: false },
    { chat: 's_leo', name: 'Leo Salminen', network: 'discord', picked: false },
  ];
  const TRAIL: TrailEntry[] = [
    { at: '2026-11-25T16:42:00.000Z', said: "What's new with Anna?", who: 'Anna Virtanen', net: 'telegram', text: 'She is in for six.', kind: 'answer' },
    { at: '2026-11-25T16:30:00.000Z', said: '', who: 'Mia Korhonen', net: 'telegram', text: 'Mia: I got us the table by the window.', kind: 'incoming' },
    { at: '2026-11-25T16:12:00.000Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram', text: "Sent to Mia: I'm ten minutes late.", kind: 'sent' },
    { at: '2026-11-25T15:05:00.000Z', said: 'Tell Leo the game is off.', who: 'Leo Salminen', net: 'discord', text: 'Not sent to Leo: The game is off.', kind: 'dropped' },
  ];
  const LEO = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
  const pledge = (id: string, text: string, rest: Partial<Pledge> = {}): Pledge => ({ id, text, mine: true, name: null, person: null, due: null, at: '2026-11-25T08:00:00+02:00', from: 'talk', ...rest });
  const PLEDGES: Pledge[] = [
    pledge('p1', 'Send Leo the deck by Friday.', { name: 'Leo', person: LEO, due: '2026-11-27T09:00:00+02:00' }),
    pledge('p2', 'Leo pays you back tomorrow.', { mine: false, name: 'Leo', due: '2026-11-26T09:00:00+02:00' }),
    ...Array.from({ length: 5 }, (_, i) => pledge(`x${i}`, `Thing ${i}.`)),
  ];

  /** Every word in the page as it stands: hidden parts too, and the names and hints that only a screen reader or an empty field shows. */
  function words(root: HTMLElement): string {
    const attrs = [...root.querySelectorAll('*')].flatMap((el) => ['aria-label', 'placeholder', 'title', 'alt'].map((a) => el.getAttribute(a) ?? ''));
    return [root.textContent ?? '', ...attrs].join('\n');
  }

  it('never names Claude, never says AI, has no em dash and never says "the first", the line on the time, the weather and the place included', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app') as HTMLElement;
    const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
    const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date('2026-11-25T12:00:00+02:00'));
    const seen: string[] = [words(root)];
    const look = (s: PhoneState) => {
      page.update(s);
      seen.push(words(root));
    };
    for (const status of STATUSES)
      for (const keyProblem of ['none', 'refused', 'plan'] as const)
        for (const mode of ['sample', 'account'] as const) look({ ...base, status, keyProblem, mode });
    for (const listen of ['always', 'hold'] as const)
      for (const voices of ['all', 'mine'] as const)
        for (const record of [false, true]) look({ ...base, listen, voices, record, scripted: record });
    look({ ...base, people: PEOPLE, everyone: false, trail: TRAIL, pledges: PLEDGES });
    look({ ...base, people: PEOPLE, everyone: true, trail: TRAIL, pledges: PLEDGES });
    // the folds open, a key that does not look right, and a conversation playing
    for (const b of root.querySelectorAll<HTMLButtonElement>('button')) if (b.textContent?.startsWith('Show all')) b.click();
    seen.push(words(root));
    const key = root.querySelector<HTMLInputElement>('input[type="password"]') as HTMLInputElement;
    key.value = 'not a key';
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Use my messages')?.click();
    seen.push(words(root));
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Play a conversation')?.click();
    seen.push(words(root));
    vi.advanceTimersByTime(30_000);
    seen.push(words(root));

    const all = seen.join('\n');
    // the sweep reached the states whose words show only there
    for (const line of [
      "Words go to a speech service, and to the services that read them and write his answers. Fidget's server stores none of them.",
      "For the time, the weather and where you are, he uses your phone's clock, your connection's rough city and MET Norway's forecast, only to answer, and keeps none of it.",
      'Key refused. See Your messages.', 'No API plan yet. See Your messages.', 'Hearing is down for a moment. Type below.',
      "That doesn't look like a Chesly key.", 'Playing…', 'Show fewer', 'Fidget is reading your own messages.', 'A script is playing, so Fidget uses the sample inbox, whatever key is saved.',
    ]) expect(all).toContain(line);
    for (const text of seen) expect(text.match(BANNED)?.[0] ?? null).toBeNull();
  });
});

describe('the lens copy, by the lens\'s own measure', () => {
  const AT = { now: new Date('2026-11-25T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
  const HINT_CUT = 356;   // the hint's box, 8 px in: it ends short of Fidget's corner at x 376
  const entry: TrailEntry = { at: '2026-11-25T14:05:00Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram', text: "Sent to Mia: I'm ten minutes late.", kind: 'sent' };

  it("Today's hint says which swipe goes where, as the hints of the other cards do, and fits its box whole (314 of 356 px)", () => {
    const hint = screenFor({ k: 'today', entry, i: 2, n: 3 }, AT).hint;
    expect(hint).toBe('up: older  ·  down: newer  ·  tap: close');
    expect(pretextMeasure.width(hint)).toBe(314);
    expect(pretextMeasure.width(hint)).toBeLessThanOrEqual(HINT_CUT);
    // a card that is leaving says tap: keep it, and nothing of an empty trail changes
    expect(screenFor({ k: 'today', entry, i: 2, n: 3, leaving: true }, AT).hint).toBe('tap: keep it');
    expect(screenFor({ k: 'today', entry: null, i: 0, n: 0 }, AT).hint).toBe('tap: close');
  });
});
