import { beforeEach, describe, expect, it } from 'vitest';
import type { Person } from '@fidget/shared';
import { createStage } from '../src/stage';
import { motionFor, screenFor } from '../src/screens';
import type { Card, Motion, PoseName, Screen } from '../src/types';
import { fakeClock } from './fake-clock';

// Small stand-ins for Task 4's screenFor and motionFor: enough of a screen to watch the stage at work.

const NET = 'Telegram';
const ada: Person = { name: 'Ada Lind', network: 'telegram', chat: 'chat-1', others: 0 };
let menuName = 'Off the record';

function motion(card: Card): Motion | null {
  switch (card.k) {
    case 'catch':
      if (card.step === null) return { pose: 'catch', frames: [0, 1, 2], ms: 190, loop: false, arrive: 'hears' };
      if (card.step === 'writing') return { pose: 'read', frames: [0, 1], ms: 320, loop: true, arrive: 'hears' };
      return { pose: 'dig', frames: [0, 1], ms: 250, loop: true, arrive: 'hears' };
    case 'draft':
      if (card.state === 'writing') return { pose: 'read', frames: [0, 1], ms: 320, loop: true };
      if (card.state === 'window' || card.state === 'sending') return { pose: 'done', frames: [0], ms: 430, loop: false };
      return { pose: 'read', frames: [0, 1, 0, 1, 0], ms: 430, loop: false };
    case 'sent':
      return { pose: 'done', frames: [1, 2], ms: 330, loop: false };
    case 'dark':
      return null;
    case 'whisper':
      return { pose: 'idea', frames: [0, 1], ms: 430, loop: false };
    default:
      return { pose: 'lost', frames: [0, 1], ms: 430, loop: false };
  }
}

const FRAMES: Partial<Record<PoseName, number>> = { hears: 3, catch: 3, dig: 2, read: 2, done: 3, lost: 2, idea: 2 };
const frames = (pose: PoseName): number => FRAMES[pose] ?? 1;

function screen(card: Card): Screen {
  const s = stand(card);
  if ((card.k !== 'answer' && card.k !== 'source') || card.leaving !== true) return s;
  return { ...s, words: { ...s.words, level: 3 }, hint: 'tap: keep it', fidget: s.fidget && { ...s.fidget, dim: 1 }, leaving: true };
}

function stand(card: Card): Screen {
  const m = motion(card);
  const blank: Screen = {
    title: { text: '', level: 4, mark: null, markLevel: 4 },
    right: { text: '', level: 1 },
    words: { text: '', full: '', level: 4, pace: 0 },
    under: { text: '', level: 2 },
    step: { text: '', level: 2 },
    hint: '',
    fidget: m ? { pose: m.pose, frame: m.frames[0], dim: 0 } : null,
    menu: [{ id: 1, name: menuName }, { id: 2, name: 'Hold to talk only' }],
  };
  switch (card.k) {
    case 'catch':
      return {
        ...blank,
        title: { text: '      Message', level: 4, mark: 'bubble', markLevel: 4 },
        right: { text: card.person ? NET : '', level: 1, flash: 300 },
        words: { text: card.heard, full: card.heard, level: 4, pace: 0 },
        under: card.person
          ? { text: `└  ${card.person.name}, on ${NET}`, level: 1 }
          : { text: card.step === 'finding' ? '└  finding them…' : '', level: 2 },
        step: { text: card.step === 'writing' ? '└  writing it…' : '', level: 2 },
      };
    case 'draft':
      return {
        ...blank,
        title: { text: '      To Ada', level: 4, mark: 'bubble', markLevel: 4 },
        right: { text: NET, level: 1 },
        words: { text: card.text, full: card.text, level: 4, pace: 22 },
        under: { text: card.state === 'waiting' ? 'Not sent yet.' : card.state === 'window' ? 'Sending. Swipe to stop.' : '', level: card.state === 'window' ? 4 : 2 },
        hint: card.state === 'waiting' ? 'tap: send  ·  swipe: drop it' : '',
        ...(card.state === 'writing' ? { streaming: true as const } : {}),
      };
    case 'sent':
      return {
        ...blank,
        title: { text: '      Sent to Ada', level: 4, mark: 'sent', markLevel: 4 },
        right: { text: NET, level: 1 },
        words: { text: card.text, full: card.text, level: 2, pace: 0 },
        under: { text: '14:32. That makes 3 sent today.', level: 2, flash: 2000 },
      };
    case 'failed':
      return {
        ...blank,
        title: { text: '      Not sure', level: 4, mark: 'bubble', markLevel: 4 },
        right: { text: NET, level: 1 },
        words: { text: card.text, full: card.text, level: 2, pace: 0 },
        under: { text: 'It may have gone. Check the chat.', level: 4 },
        hint: 'swipe: close',
        pulse: true,
      };
    case 'gone':
      return {
        ...blank,
        title: { text: '      Scratched', level: 4, mark: 'bubble', markLevel: 1 },
        right: { text: card.person ? NET : '', level: 1 },
        words: { text: card.text, full: card.text, level: 2, pace: 0 },
        under: { text: 'Gone. Nothing was sent.', level: 4 },
      };
    case 'notfound':
      return {
        ...blank,
        title: { text: '      Not found', level: 4, mark: 'bulb', markLevel: 4 },
        right: { text: card.person ? NET : '', level: 1 },
        words: { text: card.heard, full: card.heard, level: 2, pace: 0 },
        under: { text: 'Nothing about that from Ada.', level: 4 },
      };
    case 'answer':
      return {
        ...blank,
        title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 },
        right: { text: NET, level: 1 },
        words: { text: card.text, full: card.text, level: 4, pace: 22 },
        under: { text: card.source ? 'Ada, today at 14:05.' : '', level: 2 },
        hint: card.source ? 'tap: the message' : '',
      };
    case 'source':
      return {
        ...blank,
        title: { text: '      Ada wrote', level: 4, mark: 'bulb', markLevel: 4 },
        right: { text: NET, level: 1 },
        words: { text: card.text, full: card.text, level: 4, pace: 0 },
        under: { text: 'Today at 14:05.', level: 2 },
        hint: 'tap: back',
        chat: {
          cards: [
            { text: 'Where?', mine: true, level: 2, border: 3, lines: 1, keep: 1 },
            { text: card.source.text, mine: false, level: 4, border: 15, lines: 3, keep: 2 },
          ],
          source: 1,
          time: { text: 'Today at 14:05', level: 1 },
        },
      };
    case 'home':
      return {
        ...blank,
        title: { text: 'Fidget', level: 4, mark: null, markLevel: 4 },
        lead: { text: 'Listening.', level: 2 },
        words: { text: card.text, full: card.text, level: 4, pace: 22 },
        hint: 'tap: close  ·  up: today',
        ...(card.state === 'waiting' ? { bars: [1, 1, 1] as Screen['bars'] } : {}),
      };
    case 'whisper':
      return {
        ...blank,
        title: { text: 'Fidget', level: 1, mark: null, markLevel: 4 },
        words: { text: card.text, full: card.text, level: 4, pace: 22 },
        under: { text: card.state === 'hushed' ? '└  quiet for five minutes' : `└  ${card.asked}`, level: card.state === 'hushed' ? 2 : 1 },
        quiet: true,
        ...(card.state === 'writing' ? { streaming: true as const } : {}),
      };
    case 'offrecord':
      return {
        ...blank,
        title: { text: 'Off the record', level: 4, mark: null, markLevel: 4 },
        words: { text: 'Not listening.', full: 'Not listening.', level: 4, pace: 0 },
        hint: 'tap: listen again',
      };
    default:
      return blank;
  }
}

const catchCard = (heard: string, person: Person | null = ada, step: Extract<Card, { k: 'catch' }>['step'] = null): Card =>
  ({ k: 'catch', kind: 'tell', heard, person, step });
const draft = (text: string, state: Extract<Card, { k: 'draft' }>['state']): Card =>
  ({ k: 'draft', id: state === 'writing' ? null : 'd1', person: ada, text, state });
const sent = (text: string): Card => ({ k: 'sent', person: ada, text, at: '2026-11-24T14:32:00Z', sample: false, count: 3 });
const failed = (text: string): Card => ({ k: 'failed', person: ada, text, certain: false });

function setup(visible?: (full: string) => number, told?: () => void) {
  const clock = fakeClock();
  const shown: { t: number; s: Screen }[] = [];
  const calls = { screen: 0 };
  const stage = createStage({
    show: (s) => shown.push({ t: clock.now(), s: structuredClone(s) }),
    clock,
    screen: (card) => {
      calls.screen++;
      return screen(card);
    },
    motion,
    frames,
    ...(visible ? { visible } : {}),
    ...(told ? { settle: told } : {}),
  });
  /** Puts a card up from dark, lets everything settle, and forgets what was shown on the way. */
  const settle = (card: Card): void => {
    stage.set(card);
    clock.advance(10_000);
    shown.length = 0;
  };
  return { clock, shown, stage, calls, settle };
}

/** The moments the words changed, with what they said. */
function wordsOverTime(shown: { t: number; s: Screen }[]): [number, string][] {
  const out: [number, string][] = [];
  for (const { t, s } of shown) if (out.length === 0 || out[out.length - 1][1] !== s.words.text) out.push([t, s.words.text]);
  return out;
}

const firstTime = (shown: { t: number; s: Screen }[], test: (s: Screen) => boolean): number | undefined => shown.find((x) => test(x.s))?.t;

beforeEach(() => {
  menuName = 'Off the record';
});

describe('lighting up from dark', () => {
  it('steps the title up at 0, 90 and 190 ms, writes the mark once at its level with the third, shows what was heard from the first, then starts the motion at 430 ms', () => {
    const { clock, shown, stage } = setup();
    stage.set(catchCard('Tell Ada I am late'));
    clock.advance(430);

    expect(shown.map((x) => x.t)).toEqual([0, 90, 190, 430]);
    const [a, b, c, d] = shown.map((x) => x.s);

    expect(a.title).toMatchObject({ text: '      Message', level: 1, mark: null });
    expect(a.eye).toEqual(['title', 'right']);
    expect(a.right.text).toBe('');
    expect(a.words.text).toBe('Tell Ada I am late');
    expect(a.under.text).toBe('└  Ada Lind, on Telegram');
    // Fidget arrives with the mark, once the title is all the way on: the last frame of his arriving pose, at full brightness
    expect(a.fidget).toBeNull();

    expect(b.title).toMatchObject({ level: 2, mark: null });
    expect(b.right).toMatchObject({ text: NET, level: 1 });
    expect(b.words.text).toBe('Tell Ada I am late');
    expect(b.fidget).toBeNull();

    expect(c.title).toMatchObject({ level: 4, mark: 'bubble', markLevel: 4 });
    expect(c.eye).toEqual(['right']);
    expect(c.right).toMatchObject({ text: NET, level: 1 });
    expect(c.words.text).toBe('Tell Ada I am late');
    expect(c.under).toMatchObject({ text: '└  Ada Lind, on Telegram', level: 1 });
    expect(c.fidget).toEqual({ pose: 'hears', frame: 2, dim: 0 });

    expect(d.fidget).toEqual({ pose: 'catch', frame: 0, dim: 0 });
    expect(d.words.text).toBe('Tell Ada I am late');
    expect(d.under).toMatchObject({ text: '└  Ada Lind, on Telegram', level: 1 });
  });

  it('lays the words out for the whole text from the first screen on', () => {
    const { clock, shown, stage } = setup();
    stage.set(catchCard('Tell Ada I am late'));
    clock.advance(3000);
    expect(shown.length).toBeGreaterThan(4);
    for (const { s } of shown) expect(s.words.full).toBe('Tell Ada I am late');
  });

  it('shows the first frame of the motion itself when it has no arriving pose', () => {
    const { clock, shown, stage } = setup();
    stage.set(sent('See you at eight'));
    clock.advance(429);
    expect(shown.filter((x) => x.t <= 190).map((x) => x.s.fidget)).toEqual([null, null, { pose: 'done', frame: 1, dim: 0 }]);
    clock.advance(331);
    expect(shown[shown.length - 1].s.fidget).toEqual({ pose: 'done', frame: 2, dim: 0 });
  });

  it('shows the words of a card with a pace of 0 with the first step, its under line 260 ms later and its hint 340 ms after that', () => {
    const { clock, shown, stage } = setup();
    stage.set({ k: 'offrecord' });
    clock.advance(5000);
    expect(firstTime(shown, (s) => s.words.text !== '')).toBe(0);
    const first = shown[0].s;
    expect(first.title.level).toBe(1);
    expect(first.words).toMatchObject({ text: 'Not listening.', level: 4 });
    // it has no line under its words; its hint comes when it would after one, 600 ms on
    expect(first.hint).toBe('');
    expect(firstTime(shown, (s) => s.hint !== '')).toBe(600);
    expect(shown.find((x) => x.t === 600)?.s.hint).toBe('tap: listen again');

    const f = setup();
    f.stage.set(failed('See you at eight'));
    f.clock.advance(5000);
    expect(firstTime(f.shown, (s) => s.words.text !== '')).toBe(0);
    expect(firstTime(f.shown, (s) => s.under.text !== '')).toBe(260);
    expect(firstTime(f.shown, (s) => s.hint !== '')).toBe(600);
  });

  it('still begins the words of a card with a pace at 430 ms', () => {
    const { clock, shown, stage } = setup();
    stage.set(draft('See you at eight', 'waiting'));
    clock.advance(5000);
    expect(firstTime(shown, (s) => s.words.text !== '')).toBe(430);
  });
});

describe('a cut', () => {
  it('types a draft from its first letter with the cut, a letter every 22 ms, 70 ms more after a comma and 140 ms more after a full stop', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada yes ok go'));
    stage.set(draft('Yes, ok. Go', 'writing'));

    expect(shown).toHaveLength(1);
    expect(shown[0].t).toBe(10_000);
    expect(shown[0].s.title).toMatchObject({ text: '      To Ada', level: 4, markLevel: 4 });
    expect(shown[0].s.words).toMatchObject({ text: 'Y', full: 'Yes, ok. Go' });
    expect(shown[0].s.fidget).toEqual({ pose: 'read', frame: 0, dim: 0 });

    clock.advance(1000);
    // The space after a pause takes its own 22 ms, and is not drawn on its own.
    expect(wordsOverTime(shown)).toEqual([
      [10_000, 'Y'],
      [10_022, 'Ye'],
      [10_044, 'Yes'],
      [10_066, 'Yes,'],
      [10_180, 'Yes, o'],
      [10_202, 'Yes, ok'],
      [10_224, 'Yes, ok.'],
      [10_408, 'Yes, ok. G'],
      [10_430, 'Yes, ok. Go'],
    ]);
  });

  it('pauses only after punctuation that ends a word', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada the time'));
    stage.set(draft('At 16.42, ok', 'writing'));
    clock.advance(1000);
    const at = new Map(wordsOverTime(shown).map(([t, text]) => [text, t]));
    expect(at.get('At 16.')).toBe(10_110);
    expect(at.get('At 16.4')).toBe(10_132);
    expect(at.get('At 16.42,')).toBe(10_176);
    expect(at.get('At 16.42, o')).toBe(10_290);
  });

  it('shows every letter that is due in one screen when the clock comes late', () => {
    let now = 10_000;
    const wakes: { at: number; fn: () => void }[] = [];
    const shown: { t: number; s: Screen }[] = [];
    const stage = createStage({
      show: (s) => shown.push({ t: now, s: structuredClone(s) }),
      clock: {
        now: () => now,
        after(ms, fn) {
          const w = { at: now + ms, fn };
          wakes.push(w);
          return () => {
            const i = wakes.indexOf(w);
            if (i >= 0) wakes.splice(i, 1);
          };
        },
      },
      screen,
      motion,
      frames,
    });
    stage.set(catchCard('Tell Ada abc'));
    now = 20_000;
    for (let i = 0; i < 5 && wakes.length > 0; i++) wakes.splice(0).forEach((w) => w.fn());
    stage.set(draft('abcdefghijkl', 'writing'));
    expect(shown[shown.length - 1].s.words.text).toBe('a');
    const before = shown.length;

    // The timer that should have woken at 22 ms wakes at 110 ms: five letters are due, and they come in one screen.
    now += 110;
    wakes.splice(0).forEach((w) => w.fn());
    expect(shown.length).toBe(before + 1);
    expect(shown[shown.length - 1].s.words.text).toBe('abcdef');
  });

  it('shows an answer whole when the wearer comes back to it from its source', () => {
    const { clock, shown, stage, settle } = setup();
    const source = { from: 'Ada Lind', network: 'telegram', text: 'Meet at the north gate', at: '2026-11-24T14:05:00Z', mine: false, thread: [], hit: 0 };
    const answer: Card = { k: 'answer', person: ada, text: 'At the north gate.', source };
    settle(answer);
    stage.set({ k: 'source', person: ada, text: 'Meet at the north gate', source });
    clock.advance(3000);
    shown.length = 0;
    stage.set(answer);
    expect(shown[0].s.words.text).toBe('At the north gate.');
    expect(shown[0].s.under.text).toBe('Ada, today at 14:05.');
    expect(shown[0].s.hint).toBe('');
    clock.advance(339);
    expect(shown.at(-1)?.s.hint).toBe('');
    clock.advance(1);
    expect(shown.at(-1)?.s.hint).toBe('tap: the message');
    for (const { s } of shown) expect(s.words.text).toBe('At the north gate.');
    expect(stage.settled()).toBe(true);
  });

  it('cuts from a draft to sent whole in one screen: the title, the full bubble, the same words at 2 and the under line at 4', () => {
    const { clock, shown, stage, settle } = setup();
    settle(draft('See you at eight', 'window'));
    stage.set(draft('See you at eight', 'sending'));
    shown.length = 0;
    stage.set(sent('See you at eight'));

    expect(shown).toHaveLength(1);
    const s = shown[0].s;
    expect(shown[0].t).toBe(10_000);
    expect(s.title).toMatchObject({ text: '      Sent to Ada', level: 4, mark: 'sent', markLevel: 4 });
    expect(s.right).toMatchObject({ text: NET, level: 1 });
    expect(s.words).toMatchObject({ text: 'See you at eight', full: 'See you at eight', level: 2 });
    expect(s.under).toMatchObject({ text: '14:32. That makes 3 sent today.', level: 4 });

    clock.advance(5000);
    for (const x of shown) expect(x.s.words.text).toBe('See you at eight');
    expect(firstTime(shown, (x) => x.under.level === 2)).toBe(12_000);
  });

  it('cuts to gone and to not found whole in one screen, and brings the hint 340 ms later', () => {
    const g = setup();
    g.settle(draft('See you at eight', 'waiting'));
    g.stage.set({ k: 'gone', text: 'See you at eight', why: 'scratched', person: ada });
    expect(g.shown).toHaveLength(1);
    expect(g.shown[0].s.title).toMatchObject({ text: '      Scratched', markLevel: 1 });
    expect(g.shown[0].s.right).toMatchObject({ text: NET, level: 1 });
    expect(g.shown[0].s.words).toMatchObject({ text: 'See you at eight', level: 2 });
    expect(g.shown[0].s.under).toMatchObject({ text: 'Gone. Nothing was sent.', level: 4 });
    g.clock.advance(5000);
    for (const x of g.shown) expect(x.s.words.text).toBe('See you at eight');

    const n = setup();
    n.settle(catchCard('What did Ada say about the cat?'));
    n.stage.set({ k: 'notfound', person: ada, heard: 'What did Ada say about the cat?' });
    expect(n.shown).toHaveLength(1);
    expect(n.shown[0].s.title).toMatchObject({ text: '      Not found', level: 4 });
    expect(n.shown[0].s.words).toMatchObject({ text: 'What did Ada say about the cat?', level: 2 });
    expect(n.shown[0].s.under).toMatchObject({ text: 'Nothing about that from Ada.', level: 4 });
    n.clock.advance(5000);
    for (const x of n.shown) expect(x.s.words.text).toBe('What did Ada say about the cat?');

    const f = setup();
    f.settle(draft('See you at eight', 'sending'));
    f.stage.set(failed('See you at eight'));
    expect(f.shown[0].s.under.text).toBe('It may have gone. Check the chat.');
    expect(f.shown[0].s.hint).toBe('');
    f.clock.advance(339);
    expect(f.shown[f.shown.length - 1].s.hint).toBe('');
    f.clock.advance(1);
    expect(f.shown[f.shown.length - 1].s.hint).toBe('swipe: close');
    expect(firstTime(f.shown, (s) => s.hint !== '')).toBe(10_340);
  });

  it('shows no later word of the card it replaced', () => {
    const { clock, shown, stage } = setup();
    stage.set(draft('one two three four five six', 'waiting'));
    clock.advance(700);
    expect(shown[shown.length - 1].s.words.text).toBe('one two three');
    const from = shown.length;
    stage.set(sent('All done here'));
    clock.advance(5000);
    for (const { s } of shown.slice(from)) expect(s.words.text).not.toContain('four');
  });

  it('fades what was shown, not the rest of the reveal, when the lens goes dark mid-sentence', () => {
    const { clock, shown, stage } = setup();
    stage.set(draft('one two three four five six', 'waiting'));
    clock.advance(700);
    const from = shown.length;
    stage.set({ k: 'dark' });
    clock.advance(5000);
    const after = shown.slice(from);
    expect(after.map((x) => x.s.words.text)).toEqual(['one two three', '']);
    expect(after[0].s.words.level).toBe(1);
    expect(after[1].s).toEqual(screen({ k: 'dark' }));
  });
});

describe('typed words', () => {
  it('types a waiting draft with its pauses, then its under line 260 ms after the last letter and its hint 340 ms after that', () => {
    const { clock, shown, stage } = setup();
    stage.set(draft('Yes, running late. Sorry!', 'waiting'));
    clock.advance(1427);
    const at = new Map(wordsOverTime(shown).map(([t, text]) => [text, t]));
    expect(at.get('Y')).toBe(430);
    expect(at.get('Yes,')).toBe(496);
    expect(at.get('Yes, r')).toBe(610);
    expect(at.get('Yes, running')).toBe(742);
    expect(at.get('Yes, running late.')).toBe(874);
    expect(at.get('Yes, running late. S')).toBe(1058);
    expect(at.get('Yes, running late. Sorry!')).toBe(1168);
    // nothing new between a pause's punctuation and the next letter
    expect(wordsOverTime(shown).filter(([t]) => (t > 496 && t < 610) || (t > 874 && t < 1058))).toEqual([]);
    expect(shown[shown.length - 1].s.under.text).toBe('');
    expect(stage.settled()).toBe(false);

    clock.advance(1);
    expect(firstTime(shown, (s) => s.under.text !== '')).toBe(1428);
    expect(shown[shown.length - 1].s.under).toMatchObject({ text: 'Not sent yet.', level: 2 });
    expect(shown[shown.length - 1].s.hint).toBe('');
    clock.advance(339);
    expect(stage.settled()).toBe(false);
    clock.advance(1);
    expect(firstTime(shown, (s) => s.hint !== '')).toBe(1768);
    expect(shown[shown.length - 1].s.hint).toBe('tap: send  ·  swipe: drop it');
    expect(stage.settled()).toBe(true);
  });

  it('goes on from the letters already shown when a text grows, and does not restart the motion', () => {
    const { clock, shown, stage } = setup();
    stage.set(draft('See you', 'writing'));
    clock.advance(1000);
    expect(wordsOverTime(shown).slice(1, 3)).toEqual([
      [430, 'S'],
      [452, 'Se'],
    ]);
    expect(firstTime(shown, (s) => s.words.text === 'See you')).toBe(562);
    const from = shown.length;
    stage.set(draft('See you at eight tonight', 'writing'));
    clock.advance(1000);
    const after = shown.slice(from);
    // The longer text is laid out at once; the space is typed unseen, and the next letter 22 ms later.
    expect(wordsOverTime(after).slice(0, 3)).toEqual([
      [1000, 'See you'],
      [1022, 'See you a'],
      [1044, 'See you at'],
    ]);
    expect(after[0].s.words.full).toBe('See you at eight tonight');
    expect(firstTime(after, (s) => s.words.text === 'See you at eight tonight')).toBe(1352);
    for (const { s } of after) expect(s.words.text.startsWith('See you')).toBe(true);
    // The read loop began at 430 and changes every 320 ms: at 1000 it is on its second frame.
    expect(after[0].s.fidget).toEqual({ pose: 'read', frame: 1, dim: 0 });
  });

  it('brings the under line and the hint again only after a text that grew is typed out', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada I am late'));
    stage.set(draft('Running', 'writing'));
    clock.advance(1000);
    const from = shown.length;
    stage.set(draft('Running ten minutes late, sorry!', 'waiting'));
    expect(stage.settled()).toBe(false);
    clock.advance(2000);
    const after = shown.slice(from);
    const whole = firstTime(after, (s) => s.words.text === 'Running ten minutes late, sorry!') ?? Infinity;
    for (const { t, s } of after) {
      if (t < whole + 260) expect(s.under.text).toBe('');
      if (t < whole + 600) expect(s.hint).toBe('');
    }
    expect(firstTime(after, (s) => s.under.text !== '')).toBe(whole + 260);
    expect(firstTime(after, (s) => s.hint !== '')).toBe(whole + 600);
    expect(stage.settled()).toBe(true);
  });

  it('types only what the lens can show, and brings the under line 260 ms after the cut', () => {
    const text = 'one two three four five six seven';
    const { clock, shown, stage, settle } = setup((full) => (full === text ? 'one t'.length : full.length));
    settle(catchCard('Tell Ada one two three'));
    stage.set(draft(text, 'waiting'));
    clock.advance(2000);
    expect(wordsOverTime(shown)).toEqual([
      [10_000, 'o'],
      [10_022, 'on'],
      [10_044, 'one'],
      [10_088, text],
    ]);
    expect(firstTime(shown, (s) => s.under.text !== '')).toBe(10_348);
    expect(firstTime(shown, (s) => s.hint !== '')).toBe(10_688);
    expect(stage.settled()).toBe(true);
  });

  it('has a draft of five words whole within a second of its first letter', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada I am late'));
    stage.set(draft("I'm ten minutes late, sorry.", 'writing'));
    clock.advance(2000);
    const whole = firstTime(shown, (s) => s.words.text === "I'm ten minutes late, sorry.");
    expect(whole).toBeDefined();
    expect((whole ?? Infinity) - 10_000).toBeLessThan(1000);
  });

  it('starts over when the new text does not begin with what was shown', () => {
    const { clock, shown, stage } = setup();
    stage.set(draft('Tell Ada', 'writing'));
    clock.advance(1000);
    const from = shown.length;
    stage.set(draft('Ask Ada', 'writing'));
    clock.advance(1000);
    expect(wordsOverTime(shown.slice(from)).slice(0, 3)).toEqual([
      [1000, 'A'],
      [1022, 'As'],
      [1044, 'Ask'],
    ]);
  });

  it('shows what was heard whole at once, and grows it as new partial lines come', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada'));
    stage.set(catchCard('Tell Ada I am'));
    stage.set(catchCard('Tell Ada I am late'));
    clock.advance(1000);
    expect(wordsOverTime(shown)).toEqual([
      [10_000, 'Tell Ada I am'],
      [10_000, 'Tell Ada I am late'],
    ]);
  });

  it('shows words with a pace of 0 all at once', () => {
    const { shown, stage, settle } = setup();
    settle(catchCard('Tell Ada see you at eight'));
    stage.set(sent('See you at eight'));
    expect(shown[0].s.words.text).toBe('See you at eight');
  });
});

describe('the lines under the words', () => {
  it("shows a catch's under line the moment it changes", () => {
    const { shown, stage, settle } = setup();
    settle(catchCard('Tell Ada I am late', null, 'finding'));
    stage.set(catchCard('Tell Ada I am late', ada, 'finding'));
    expect(shown[0].t).toBe(10_000);
    expect(shown[0].s.under).toMatchObject({ text: '└  Ada Lind, on Telegram', level: 1 });
  });

  it('shows a change to them at once once the words are all shown', () => {
    const { shown, stage, settle } = setup();
    settle(draft('See you at eight', 'waiting'));
    stage.set(draft('See you at eight', 'window'));
    expect(shown).toHaveLength(1);
    expect(shown[0].s.under).toMatchObject({ text: 'Sending. Swipe to stop.', level: 4 });
    expect(shown[0].s.hint).toBe('');
  });
});

describe('a flash', () => {
  it('shows a line at level 4, and at its own level 300 ms later', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada I am late', null));
    stage.set(catchCard('Tell Ada I am late', ada));
    expect(shown[0].s.right).toMatchObject({ text: NET, level: 4 });
    clock.advance(299);
    expect(shown[shown.length - 1].s.right.level).toBe(4);
    clock.advance(1);
    expect(shown[shown.length - 1].t).toBe(10_300);
    expect(shown[shown.length - 1].s.right).toMatchObject({ text: NET, level: 1 });
  });

  it("lights the sent card's under line at level 4 for 2 seconds", () => {
    const { clock, shown, stage, settle } = setup();
    settle(draft('See you at eight', 'waiting'));
    stage.set(sent('See you at eight'));
    clock.advance(5000);
    expect(firstTime(shown, (s) => s.under.text !== '')).toBe(10_000);
    expect(shown.find((x) => x.t === 10_000)?.s.under.level).toBe(4);
    expect(firstTime(shown, (s) => s.under.text !== '' && s.under.level === 2)).toBe(12_000);
  });

  it('does not flash a line that came on while the lights were coming up', () => {
    const { clock, shown, stage } = setup();
    stage.set(catchCard('Tell Ada', ada));
    clock.advance(5000);
    expect(shown.every((x) => x.s.right.level <= 1)).toBe(true);
  });
});

describe('Fidget', () => {
  it('wraps a looping motion three times at most, then rests on its first frame', () => {
    const { clock, shown, stage } = setup();
    stage.set(catchCard('Tell Ada', null, 'finding'));
    clock.advance(10_000);
    const dig = shown.filter((x) => x.s.fidget?.pose === 'dig').map((x) => [x.t, x.s.fidget?.frame]);
    expect(dig).toEqual([
      [430, 0],
      [680, 1],
      [930, 0],
      [1180, 1],
      [1430, 0],
      [1680, 1],
      [1930, 0],
    ]);
    expect(shown.at(-1)?.t).toBe(1930);
  });

  it('stops on the last frame of a motion that does not loop', () => {
    const { clock, shown, stage } = setup();
    stage.set(catchCard('Tell Ada I am late'));
    clock.advance(10_000);
    const poses = shown.map((x) => `${x.s.fidget?.pose} ${x.s.fidget?.frame}`).filter((p, i, all) => i === 0 || p !== all[i - 1]);
    expect(poses).toEqual(['undefined undefined', 'hears 2', 'catch 0', 'catch 1', 'catch 2']);
    expect(firstTime(shown, (s) => s.fidget?.frame === 2 && s.fidget.pose === 'catch')).toBe(810);
    // What was heard is whole from 190 ms: after the last frame nothing moves.
    expect(shown[shown.length - 1].t).toBe(810);
  });

  it('restarts the motion when it changes', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada I am late', ada, 'finding'));
    stage.set(catchCard('Tell Ada I am late', ada, 'writing'));
    expect(shown[0].s.fidget).toEqual({ pose: 'read', frame: 0, dim: 0 });
    clock.advance(320);
    expect(shown[shown.length - 1].s.fidget).toEqual({ pose: 'read', frame: 1, dim: 0 });
  });
});

describe('going dark', () => {
  it('dims the words and the title to 1, which is two text writes, then shows the dark screen 160 ms later and nothing more', () => {
    const { clock, shown, stage, settle } = setup();
    settle(draft('Yes, running late. Sorry!', 'waiting'));
    stage.set({ k: 'dark' });
    clock.advance(5000);

    expect(shown.map((x) => x.t)).toEqual([10_000, 10_160]);
    const fade = shown[0].s;
    expect([fade.title.level, fade.words.level, fade.under.level, fade.right.level, fade.title.markLevel]).toEqual([1, 1, 2, 1, 4]);
    expect([fade.words.text, fade.hint, fade.fidget]).toEqual(['Yes, running late. Sorry!', 'tap: send  ·  swipe: drop it', { pose: 'read', frame: 0, dim: 0 }]);
    expect(shown[1].s).toEqual(screen({ k: 'dark' }));
    expect(stage.card()).toEqual({ k: 'dark' });
    expect(stage.settled()).toBe(true);
  });

  it('lights up again from the start when a card comes during the fade', () => {
    const { clock, shown, stage, settle } = setup();
    settle(draft('See you at eight', 'waiting'));
    stage.set({ k: 'dark' });
    clock.advance(100);
    const from = shown.length;
    stage.set(catchCard('Ask Ada'));
    clock.advance(430);
    const after = shown.slice(from);
    expect(after.map((x) => x.t)).toEqual([10_100, 10_190, 10_290, 10_530]);
    expect(after.map((x) => x.s.title.level)).toEqual([1, 2, 4, 4]);
  });

  it('goes dark at once from a card that is leaving, whose lines are already dimmed', () => {
    const { clock, shown, stage, settle } = setup();
    const answer: Card = { k: 'answer', person: ada, text: 'At the gate.', source: { from: 'Ada Lind', network: 'telegram', text: 'At the gate.', at: '2026-11-24T14:05:00Z', mine: false, thread: [], hit: 0 } };
    settle(answer);
    stage.set({ ...answer, leaving: true });
    shown.length = 0;
    stage.set({ k: 'dark' });
    clock.advance(1000);
    expect(shown.map((x) => x.t)).toEqual([10_000]);
    expect(shown[0].s).toEqual(screen({ k: 'dark' }));
  });
});

describe('a message view', () => {
  const view: Card = { k: 'source', person: ada, text: 'x', source: { from: 'Ada Lind', network: 'telegram', text: 'At the gate.', at: '2026-11-24T14:05:00Z', mine: false, thread: [], hit: 0 } };
  const levels = (s: Screen) => [...(s.chat?.cards.map((c) => c.level) ?? []), s.chat?.time.level];

  it('comes with its hint on its page, from the first screen', () => {
    const { clock, shown, stage } = setup();
    stage.set(view);
    clock.advance(2000);
    expect(shown.every((x) => x.s.hint === 'tap: back')).toBe(true);
  });

  it('comes whole with its page, its cards at their own levels, with no light-up steps', () => {
    const { clock, shown, stage } = setup();
    stage.set(view);
    clock.advance(200);
    expect(shown.map(({ t, s }) => [t, s.title.level, levels(s)])).toEqual([[0, 4, [2, 4, 1]]]);
    for (const { s } of shown) expect(s.chat?.cards.map((c) => c.border)).toEqual([3, 15]);
  });

  it('goes dark at once, with one page', () => {
    const { clock, shown, stage, settle } = setup();
    settle(view);
    stage.set({ k: 'dark' });
    clock.advance(1000);
    expect(shown.map(({ s }) => s)).toEqual([screen({ k: 'dark' })]);
  });
});

describe('a card that is leaving', () => {
  const source = { from: 'Ada Lind', network: 'telegram', text: 'Meet at the north gate', at: '2026-11-24T14:05:00Z', mine: false, thread: [], hit: 0 };
  const answer: Card = { k: 'answer', person: ada, text: 'At the north gate.', source };

  it('shows at once with Fidget a step dimmer and its hint, without typing the words again or moving Fidget', () => {
    const { clock, shown, stage, settle } = setup();
    settle(answer);
    stage.set({ ...answer, leaving: true });
    expect(shown).toHaveLength(1);
    expect(shown[0].s.words).toMatchObject({ text: 'At the north gate.', level: 3 });
    expect(shown[0].s.hint).toBe('tap: keep it');
    expect(shown[0].s.fidget).toEqual({ pose: 'lost', frame: 1, dim: 1 });
    clock.advance(5000);
    expect(shown).toHaveLength(1);
    stage.set(answer);
    expect(shown.at(-1)?.s.fidget).toEqual({ pose: 'lost', frame: 1, dim: 0 });
    expect(shown.at(-1)?.s.hint).toBe('tap: the message');
    expect(stage.settled()).toBe(true);
  });

  it('tells once, the moment a card has settled, and again for the next card', () => {
    const told: number[] = [];
    const { clock, stage } = setup(undefined, () => told.push(clock.now()));
    stage.set(answer);
    clock.advance(10_000);
    expect(told).toHaveLength(1);
    const first = told[0];
    stage.set({ ...answer, leaving: true });
    stage.set(answer);
    clock.advance(1000);
    expect(told).toEqual([first]);
    stage.set({ k: 'source', person: ada, text: 'x', source });
    clock.advance(10_000);
    expect(told).toHaveLength(2);
    stage.set({ k: 'dark' });
    clock.advance(1000);
    expect(told).toHaveLength(2);
  });

  it('tells when the hint comes, which is when settled() first holds', () => {
    let at = -1;
    const { clock, shown, stage } = setup(undefined, () => {
      at = clock.now();
    });
    stage.set(answer);
    clock.advance(10_000);
    expect(at).toBe(firstTime(shown, (s) => s.hint !== ''));
  });
});

describe('redraw', () => {
  it('shows a screen built from a fresh screen(card) call, keeping what was revealed', () => {
    const { shown, stage, settle, calls } = setup();
    settle(draft('See you at eight', 'waiting'));
    const before = calls.screen;
    menuName = 'Listen again';
    stage.redraw();
    expect(calls.screen).toBe(before + 1);
    expect(shown).toHaveLength(1);
    expect(shown[0].s.menu[0].name).toBe('Listen again');
    expect(shown[0].s.words.text).toBe('See you at eight');
    expect(shown[0].s.under.text).toBe('Not sent yet.');
    expect(shown[0].s.hint).toBe('tap: send  ·  swipe: drop it');
  });

  it('shows the screen again even when nothing changed', () => {
    const { shown, stage, settle } = setup();
    settle(draft('See you at eight', 'waiting'));
    stage.redraw();
    expect(shown).toHaveLength(1);
  });
});

describe('the line under the title', () => {
  const home: Card = { k: 'home', text: 'Mia is waiting.', state: 'done' };

  it('comes at once with the title at 4, with no light-up steps, and its words typed from the start', () => {
    const { clock, shown, stage } = setup();
    stage.set(home);
    clock.advance(0);
    const [first] = shown;
    expect([first.t, first.s.title.level, first.s.lead, first.s.words.text, first.s.eye]).toEqual([0, 4, { text: 'Listening.', level: 2 }, 'M', []]);
  });

  it('shows its hint from the start, and keeps it while its words come and are typed', () => {
    const { clock, shown, stage } = setup();
    stage.set({ k: 'home', text: '', state: 'waiting' });
    clock.advance(1000);
    stage.set({ k: 'home', text: 'Mia is waiting.', state: 'writing' });
    clock.advance(1000);
    expect(shown.every((x) => x.s.hint === 'tap: close  ·  up: today')).toBe(true);
  });

  it('lights its bars one at a time, 2, 3, 2, 1, a write every 80 ms, three passes at most, and then rests', () => {
    const { clock, shown, stage } = setup();
    stage.set({ k: 'home', text: '', state: 'waiting' });
    clock.advance(10_000);
    const bars = shown.map((x) => [x.t, x.s.bars?.join('')]).filter(([, b], i, all) => i === 0 || b !== all[i - 1][1]);
    expect(bars.slice(0, 6)).toEqual([[0, '111'], [540, '211'], [620, '311'], [700, '211'], [780, '111'], [860, '121']]);
    expect(bars.filter(([, b]) => b !== '111')).toHaveLength(27);
    expect(bars.at(-1)).toEqual([540 + 35 * 80, '111']);
  });
});

describe('what the stage tells the renderer', () => {
  it('says the words are still typing until their last letter, so Fidget waits', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada', ada, 'writing'));
    stage.set(draft('See you at eight', 'waiting'));
    clock.advance(5000);
    const typing = shown.filter((x) => x.s.typing === true);
    expect(typing.length).toBeGreaterThan(5);
    expect(typing.every((x) => x.s.words.text !== 'See you at eight')).toBe(true);
    expect(shown.at(-1)?.s.typing).toBeUndefined();
  });

  it('says letters are still to come while more words are being written, even when the shown ones have caught up', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada', ada, 'writing'));
    const writing = (text: string): Card => draft(text, 'writing');
    // the stand-in screen marks a draft being written as streaming, as screenFor does
    stage.set(writing('See you'));
    clock.advance(1000);
    expect(shown.at(-1)?.s.words.text).toBe('See you');
    expect(shown.at(-1)?.s.typing).toBe(true);
    stage.set(draft('See you at eight.', 'waiting'));
    clock.advance(2000);
    expect(shown.at(-1)?.s.words.text).toBe('See you at eight.');
    expect(shown.at(-1)?.s.typing).toBeUndefined();
  });

  it('stops the clock of the letters while the lane carries another write, and goes on at the same pace after it', () => {
    const { clock, shown, stage, settle } = setup();
    settle(catchCard('Tell Ada', ada, 'writing'));
    stage.set(draft('abcdefghij', 'waiting'));
    clock.advance(44);
    expect(shown.at(-1)?.s.words.text).toBe('abc');
    stage.freeze(true);
    clock.advance(80);
    expect(shown.at(-1)?.s.words.text).toBe('abc');
    stage.freeze(false);
    expect(shown.at(-1)?.s.words.text).toBe('abc');
    clock.advance(22);
    expect(shown.at(-1)?.s.words.text).toBe('abcd');
    clock.advance(22);
    expect(shown.at(-1)?.s.words.text).toBe('abcde');
  });

  it('lights a card under a held finger at once, with no light-up steps', () => {
    const { clock, shown, stage } = setup();
    stage.hold(true);
    stage.set(catchCard('', null));
    clock.advance(0);
    expect([shown[0].s.title.level, shown[0].s.title.mark, shown[0].s.eye?.includes('title')]).toEqual([4, 'bubble', false]);
    stage.hold(false);
  });

  it("hands a failed card's pulse to the renderer, which paces it by the lane, and keeps its title at its own level", () => {
    const { clock, shown, stage, settle } = setup();
    settle(draft('See you at eight', 'sending'));
    stage.set(failed('See you at eight'));
    clock.advance(5000);
    expect(shown.every((x) => x.s.pulse === true && x.s.title.level === 4 && x.s.eye?.includes('title') !== true)).toBe(true);
    stage.set({ k: 'dark' });
    expect(shown.at(-1)?.s.pulse).toBeUndefined();
  });

  it('says which lines only draw the eye when their level changes: a flash', () => {
    const { shown, stage, settle } = setup();
    settle(catchCard('Tell Ada', null));
    stage.set(catchCard('Tell Ada', ada));
    expect(shown[0].s.eye).toEqual(['right']);
  });
});

describe('a whisper', () => {
  const ASKED = 'How far away is the moon?';
  const whisper = (text: string, state: 'writing' | 'whole' | 'hushed' = 'writing', asked = ASKED): Card => ({ k: 'whisper', asked, text, state });
  const kept = (text: string): Card => ({ k: 'answer', person: null, text, source: null, done: true });

  it('comes up from dark in one step: his name at 1, the first letter, the line under it and Fidget, all in the first screen', () => {
    const { shown, stage, clock } = setup();
    stage.set(whisper('About'));
    const first = shown[0].s;
    expect([shown[0].t, first.title.text, first.title.level, first.words.text, first.under.text, first.under.level]).toEqual([0, 'Fidget', 1, 'A', `└  ${ASKED}`, 1]);
    expect(first.fidget).toEqual({ pose: 'idea', frame: 0, dim: 0 });
    expect(first.eye).toEqual([]);
    clock.advance(2000);
    for (const { s } of shown) {
      expect([s.title.text, s.title.level, s.under.text]).toEqual(['Fidget', 1, `└  ${ASKED}`]);
      expect(s.eye).toEqual([]);
    }
  });

  it('types its words as they stream, 22 ms a letter, going on from what is shown', () => {
    const { shown, stage, clock } = setup();
    stage.set(whisper('Abc'));
    clock.advance(100);
    stage.set(whisper('Abcdef'));
    clock.advance(200);
    expect(wordsOverTime(shown)).toEqual([[0, 'A'], [22, 'Ab'], [44, 'Abc'], [100, 'Abcd'], [122, 'Abcde'], [144, 'Abcdef']]);
  });

  it('plays the idea once, frames 0 then 1', () => {
    const { shown, stage, clock } = setup();
    stage.set(whisper('1989.', 'whole'));
    clock.advance(5000);
    const frames: number[] = [];
    for (const { s } of shown) if (s.fidget !== null && frames.at(-1) !== s.fidget.frame) frames.push(s.fidget.frame);
    expect(frames).toEqual([0, 1]);
  });

  it('is settled once its words are whole and shown, not while they still come, and not later for a hint', () => {
    const told: number[] = [];
    const { stage, clock } = setup(undefined, () => told.push(clock.now()));
    stage.set(whisper('1989.'));
    clock.advance(3000);
    expect(told).toEqual([]);
    expect(stage.settled()).toBe(false);
    stage.set(whisper('1989.', 'whole'));
    expect(told).toEqual([3000]);
    expect(stage.settled()).toBe(true);
    const fresh = setup(undefined, () => told.push(fresh.clock.now()));
    told.length = 0;
    fresh.stage.set(whisper('1989.', 'whole'));
    fresh.clock.advance(500);
    expect(told).toEqual([4 * 22]);
  });

  it('gives its place at once to a newer one: its line at once, and its words typed from the first letter', () => {
    const { shown, stage, settle } = setup();
    settle(whisper('1989.', 'whole'));
    stage.set(whisper('Eight', 'writing', 'How many planets are there?'));
    expect(shown[0].s.under.text).toBe('└  How many planets are there?');
    expect(shown[0].s.words.text).toBe('E');
  });

  it('shows the quiet line at once when hushed, under the same words', () => {
    const { shown, stage, settle } = setup();
    settle(whisper('1989.', 'whole'));
    stage.set(whisper('1989.', 'hushed'));
    expect(shown).toHaveLength(1);
    expect([shown[0].s.words.text, shown[0].s.under.text, shown[0].s.under.level]).toEqual(['1989.', '└  quiet for five minutes', 2]);
  });

  it('goes dark in the usual three steps, without dimming first', () => {
    const { shown, stage, clock, settle } = setup();
    settle(whisper('1989.', 'whole'));
    stage.set({ k: 'dark' });
    expect([shown[0].s.words.level, shown[0].s.title.level, shown[0].s.under.text, shown[0].s.dark]).toEqual([1, 1, `└  ${ASKED}`, undefined]);
    clock.advance(159);
    expect(shown.at(-1)?.s.words.text).toBe('1989.');
    clock.advance(1);
    expect([shown.at(-1)?.s.words.text, shown.at(-1)?.s.fidget]).toEqual(['', null]);
  });

  it('kept with a tap, it becomes the answer card with its words as they are and Fidget as he is', () => {
    const { shown, stage, clock, settle } = setup();
    settle(whisper('1989.', 'whole'));
    stage.set(kept('1989.'));
    clock.advance(3000);
    for (const { s } of shown) {
      expect(s.words.text).toBe('1989.');
      expect(s.fidget).toEqual({ pose: 'idea', frame: 1, dim: 0 });
    }
    expect(shown[0].s.title.text).toBe('      Found it');
    expect(stage.settled()).toBe(true);
  });

  it('kept, Fidget stays as he is through the answer\'s time, and only dims when it is leaving', () => {
    const { shown, stage, clock, settle } = setup();
    settle(whisper('1989.', 'whole'));
    stage.set(kept('1989.'));
    clock.advance(3000);
    stage.set({ k: 'answer', person: null, text: '1989.', source: null, done: true, leaving: true });
    clock.advance(3000);
    const seen = new Set(shown.map(({ s }) => JSON.stringify(s.fidget)));
    expect([...seen]).toEqual([JSON.stringify({ pose: 'idea', frame: 1, dim: 0 }), JSON.stringify({ pose: 'idea', frame: 1, dim: 1 })]);
  });

  it('kept while it is still typed, its letters go on where they were and never start again', () => {
    const told: number[] = [];
    const { shown, stage, clock } = setup(undefined, () => told.push(clock.now()));
    stage.set(whisper('About 384,000'));
    clock.advance(50);
    stage.set({ k: 'answer', person: null, text: 'About 384,000', source: null });
    clock.advance(50);
    stage.set(kept('About 384,000 km.'));
    clock.advance(2000);
    const texts = wordsOverTime(shown).map(([, text]) => text);
    expect(texts.slice(0, 4)).toEqual(['A', 'Ab', 'Abo', 'Abou']);
    for (let i = 1; i < texts.length; i++) expect(texts[i].startsWith(texts[i - 1])).toBe(true);
    expect(texts.at(-1)).toBe('About 384,000 km.');
    expect(told).toHaveLength(1);
  });
});

describe('a draft that answers a message', () => {
  it('carries their message on every screen of the card, from the catch through the window to sent, and while it fades', () => {
    const at = { now: new Date('2026-11-24T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
    const clock = fakeClock(0);
    const shown: Screen[] = [];
    const stage = createStage({ show: (s) => shown.push(s), clock, screen: (c) => screenFor(c, at), motion: motionFor, frames: () => 2 });
    const message = { from: 'Ada Lind', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
    const above = { text: 'Are you on your way?', level: 2, border: 3 };
    const text = 'Stuck in traffic, twenty minutes.';
    const cards: Card[] = [
      { k: 'catch', kind: 'tell', heard: 'Reply to Ada.', person: ada, step: 'writing', reply: { chat: ada.chat, message } },
      { k: 'draft', id: null, person: ada, text: 'Stuck in', state: 'writing', answers: message },
      { k: 'draft', id: 'd1', person: ada, text, state: 'waiting', answers: message, suggested: true },
      { k: 'draft', id: 'd1', person: ada, text, state: 'window', answers: message, suggested: true },
      { k: 'sent', person: ada, text, at: '2026-11-24T15:00:00Z', sample: true, count: 0, answers: message },
    ];
    for (const card of cards) {
      stage.set(card);
      clock.advance(3000);
    }
    stage.set({ k: 'dark' });
    const lit = shown.filter((s) => s.dark !== true);
    expect(lit.length).toBeGreaterThan(cards.length);
    expect(lit.every((s) => JSON.stringify(s.above) === JSON.stringify(above))).toBe(true);
  });
});
