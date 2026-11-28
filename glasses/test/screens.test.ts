import { describe, expect, it } from 'vitest';
import type { Person, Pledge, Source } from '@fidget/shared';
import { DARK, motionFor, screenFor } from '../src/screens';
import { calledBy, clock, firstName, networkName, when } from '../src/words';
import type { Card, ErrorKind, Level, Mark, Motion, PoseName, Screen, TrailEntry } from '../src/types';
import { MENU } from '../src/types';

const NOW = new Date('2026-11-24T15:00:00Z');   // a Tuesday
const AT = { now: NOW, zone: 'UTC', listen: 'always' as const, record: false };
const M = '      ';   // six spaces: the room a 20 px mark and its two spaces take

const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c1', others: 0 };
const mias: Person = { ...mia, others: 1 };
const sophia: Person = { name: 'Sophia Lind', network: 'slack', chat: 'c2', others: 0 };
const sophias: Person = { ...sophia, others: 2 };
const said: Source = {
  from: 'Sophia Lind', network: 'slack', at: '2026-11-23T21:14:00Z', text: 'By the station clock, at 17:40.', mine: false,
  thread: [{ from: 'Sophia Lind', mine: false, at: '2026-11-23T21:14:00Z', text: 'By the station clock, at 17:40.' }], hit: 0,
};

type L = [string, Level];
interface Row {
  title: L; mark: Mark; markLevel: Level; right: L; words: L; under: L; step: L; hint: string; pose: PoseName; frame: number;
}

function row(r: Partial<Row> & Pick<Row, 'title' | 'mark' | 'words' | 'pose'>): Row {
  return {
    markLevel: r.title[1], right: ['', 0], under: ['', 0], step: ['', 0], hint: '', frame: 0, ...r,
  };
}

function read(s: Screen): Row {
  if (s.fidget === null) throw new Error('Fidget is missing');
  return {
    title: [s.title.text, s.title.level], mark: s.title.mark, markLevel: s.title.markLevel,
    right: [s.right.text, s.right.level], words: [s.words.text, s.words.level],
    under: [s.under.text, s.under.level], step: [s.step.text, s.step.level], hint: s.hint,
    pose: s.fidget.pose, frame: s.fidget.frame,
  };
}

function screen(card: Card): Screen {
  return screenFor(card, AT);
}

describe('the copy, one case per row', () => {
  const cases: [string, Card, Row][] = [
    ['the tour\'s prompt', { k: 'tour', title: 'Say it', titleLevel: 2, words: "Tell Mia I'm ten minutes late.", wordsLevel: 2, hint: '' },
      row({ title: ['Say it', 2], mark: null, markLevel: 4, words: ["Tell Mia I'm ten minutes late.", 2], hint: '', pose: 'idle' })],
    ['the tour\'s hint alone', { k: 'tour', title: '', titleLevel: 2, words: '', wordsLevel: 2, hint: 'tap your temple' },
      row({ title: ['', 2], mark: null, markLevel: 4, words: ['', 0], hint: 'tap your temple', pose: 'idle' })],
    ['catch, tell', { k: 'catch', kind: 'tell', heard: "Tell Mia I'm ten minutes late.", person: mia, step: null },
      row({ title: [`${M}Message`, 4], mark: 'bubble', right: ['Telegram', 1], words: ["Tell Mia I'm ten minutes late.", 4], under: ['└  Mia, on Telegram', 1], pose: 'catch' })],
    ['catch, ask', { k: 'catch', kind: 'ask', heard: 'What did Sophia say about the venue?', person: sophia, step: null },
      row({ title: [`${M}Looking`, 4], mark: 'bulb', right: ['Slack', 1], words: ['What did Sophia say about the venue?', 4], under: ['└  Sophia, on Slack', 1], pose: 'catch' })],
    ['catch, kind null', { k: 'catch', kind: null, heard: 'Tell Mia', person: null, step: null },
      row({ title: ['Listening', 4], mark: null, words: ['Tell Mia', 4], pose: 'catch' })],
    ['draft writing', { k: 'draft', id: null, person: mia, text: 'Running ten', state: 'writing' },
      row({ title: [`${M}To Mia`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten', 4], pose: 'read' })],
    ['draft waiting', { k: 'draft', id: 'd1', person: mia, text: 'Running ten minutes late, sorry!', state: 'waiting' },
      row({ title: [`${M}To Mia`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 4], under: ['Not sent yet.', 2], hint: 'tap or tell me to send  ·  swipe: drop it', pose: 'read' })],
    ['draft waiting, others over 0', { k: 'draft', id: 'd1', person: mias, text: 'Running ten minutes late, sorry!', state: 'waiting' },
      row({ title: [`${M}To Mia Korhonen`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 4], under: ['Not sent yet. Swipe up for another chat.', 2], hint: 'tap or tell me to send  ·  down: drop it', pose: 'read' })],
    ['draft window', { k: 'draft', id: 'd1', person: mia, text: 'Running ten minutes late, sorry!', state: 'window' },
      row({ title: [`${M}To Mia`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 4], under: ['Sending. Swipe to stop.', 4], pose: 'done' })],
    ['draft stopped', { k: 'draft', id: 'd1', person: mia, text: 'Running ten minutes late, sorry!', state: 'stopped' },
      row({ title: [`${M}To Mia`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 4], under: ['Stopped. Not sent.', 4], pose: 'read' })],
    ['draft sending', { k: 'draft', id: 'd1', person: mia, text: 'Running ten minutes late, sorry!', state: 'sending' },
      row({ title: [`${M}To Mia`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 4], under: ['Sending…', 2], pose: 'done' })],
    ['sent', { k: 'sent', person: mias, text: 'Running ten minutes late, sorry!', at: '2026-11-24T14:32:00Z', sample: false, count: 3 },
      row({ title: [`${M}Sent to Mia`, 4], mark: 'sent', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 2], under: ['14:32. That makes 3 sent today.', 2], pose: 'done', frame: 1 })],
    ['sent, sample', { k: 'sent', person: mia, text: 'Running ten minutes late, sorry!', at: '2026-11-24T14:32:00Z', sample: true, count: 0 },
      row({ title: [`${M}Sent to Mia`, 4], mark: 'sent', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 2], under: ['Sample inbox. No real message was sent.', 2], pose: 'done', frame: 1 })],
    ['failed, certain', { k: 'failed', person: mia, text: 'Running ten minutes late, sorry!', certain: true },
      row({ title: [`${M}Not sent`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 2], under: ['It did not go. Say it again.', 4], hint: 'swipe: close', pose: 'lost' })],
    ['failed, not certain', { k: 'failed', person: mia, text: 'Running ten minutes late, sorry!', certain: false },
      row({ title: [`${M}Not sure`, 4], mark: 'bubble', right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 2], under: ['It may have gone. Check the chat.', 4], hint: 'swipe: close', pose: 'lost' })],
    ['answer, source null', { k: 'answer', person: sophia, text: 'By the station', source: null },
      row({ title: [`${M}Found it`, 4], mark: 'bulb', right: ['Slack', 1], words: ['By the station', 4], pose: 'read' })],
    ['answer', { k: 'answer', person: sophia, text: 'By the station clock, at 17:40.', source: said },
      row({ title: [`${M}Found it`, 4], mark: 'bulb', right: ['Slack', 1], words: ['By the station clock, at 17:40.', 4], under: ['Sophia, yesterday at 21:14.', 2], hint: 'tap: the message', pose: 'back' })],
    ['answer, others over 0', { k: 'answer', person: sophias, text: 'By the station clock, at 17:40.', source: said },
      row({ title: [`${M}Found it`, 4], mark: 'bulb', right: ['Slack', 1], words: ['By the station clock, at 17:40.', 4], under: ['Sophia, yesterday at 21:14.', 2], hint: 'tap: the message  ·  up: another chat', pose: 'back' })],
    ['source', { k: 'source', person: sophia, text: 'By the station clock, at 17:40.', source: said },
      row({ title: [`${M}Sophia`, 4], mark: 'bulb', right: ['Slack', 1], words: ['', 0], hint: 'tap: back', pose: 'read' })],
    ['notfound, with a person', { k: 'notfound', person: sophia, heard: 'What did Sophia say about the boat?' },
      row({ title: [`${M}Not found`, 4], mark: 'bulb', right: ['Slack', 1], words: ['What did Sophia say about the boat?', 2], under: ['Nothing about that from Sophia.', 4], pose: 'lost' })],
    ['notfound, no person', { k: 'notfound', person: null, heard: 'What did they say about the boat?' },
      row({ title: ['Not found', 4], mark: null, words: ['What did they say about the boat?', 2], under: ["I didn't catch who.", 4], pose: 'lost' })],
    ['notfound, a name not in the chats', { k: 'notfound', person: null, name: 'Bob', heard: 'What did Bob say about dinner?' },
      row({ title: ['Not found', 4], mark: null, words: ['What did Bob say about dinner?', 2], under: ['No Bob in your chats.', 4], pose: 'lost' })],
    ['gone scratched', { k: 'gone', text: 'Running ten minutes late, sorry!', why: 'scratched', person: mia },
      row({ title: [`${M}Scratched`, 4], mark: 'bubble', markLevel: 1, right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 2], under: ['Gone. Nothing was sent.', 4], pose: 'toss' })],
    ['gone scratched, no person', { k: 'gone', text: 'Running ten minutes late, sorry!', why: 'scratched', person: null },
      row({ title: [`${M}Scratched`, 4], mark: 'bubble', markLevel: 1, words: ['Running ten minutes late, sorry!', 2], under: ['Gone. Nothing was sent.', 4], pose: 'toss' })],
    ['gone dropped', { k: 'gone', text: 'Running ten minutes late, sorry!', why: 'dropped', person: mia },
      row({ title: [`${M}Dropped`, 4], mark: 'bubble', markLevel: 1, right: ['Telegram', 1], words: ['Running ten minutes late, sorry!', 2], under: ['Gone. Nothing was sent.', 4], pose: 'toss' })],
    ['gone declined', { k: 'gone', text: 'Tell Mia something awful.', why: 'declined', person: mia },
      row({ title: [`${M}Can't write that`, 4], mark: 'bubble', markLevel: 1, right: ['Telegram', 1], words: ['Tell Mia something awful.', 2], under: ['Say it another way.', 4], pose: 'lost' })],
    ['gone declined, no person', { k: 'gone', text: 'Tell them something awful.', why: 'declined', person: null },
      row({ title: [`${M}Can't write that`, 4], mark: 'bubble', markLevel: 1, words: ['Tell them something awful.', 2], under: ['Say it another way.', 4], pose: 'lost' })],
    ['gone expired', { k: 'gone', text: 'Running ten minutes late, sorry!', why: 'expired', person: sophia },
      row({ title: [`${M}Dropped`, 4], mark: 'bubble', markLevel: 1, right: ['Slack', 1], words: ['Running ten minutes late, sorry!', 2], under: ['It waited a minute. Nothing was sent.', 4], pose: 'sleep' })],
    ['offrecord', { k: 'offrecord' },
      row({ title: ['Off the record', 4], mark: null, words: ['Not listening.', 4], hint: 'tap: listen again', pose: 'pause' })],
    ['error', { k: 'error', kind: 'engine' },
      row({ title: ['Sorry', 4], mark: null, words: ['That one got away from me.', 4], under: ['Say it again.', 2], pose: 'lost' })],
  ];

  it.each(cases)('%s', (_name, card, expected) => {
    expect(read(screen(card))).toEqual(expected);
  });

  it('a title with a mark starts with six spaces', () => {
    expect(M).toHaveLength(6);
    expect(screen({ k: 'gone', text: 'x', why: 'dropped', person: mia }).title.text).toBe('      Dropped');
  });

  it('shows the words whole, laid out for the same text, with Fidget at full brightness', () => {
    for (const [, card] of cases) {
      const s = screen(card);
      expect(s.words.full).toBe(s.words.text);
      expect(s.fidget?.dim).toBe(0);
    }
  });

  it('takes the source sender for {From}, and the person when the sender is empty', () => {
    const s = screen({ k: 'answer', person: mia, text: 'Yes.', source: { ...said, from: '', network: 'telegram' } });
    expect(s.under.text).toBe('Mia, yesterday at 21:14.');
  });

  it('titles a message view {Who}', () => {
    expect(screen({ k: 'source', person: mia, text: 'Yes.', source: { ...said, from: '' } }).title.text).toBe(`${M}Mia`);
    expect(screen({ k: 'source', person: sophias, text: 'Yes.', source: said }).title.text).toBe(`${M}Sophia Lind`);
  });

  it('keeps the words on one line of spaces, whatever the inbox sent', () => {
    const s = screen({ k: 'answer', person: sophia, text: '  By the clock.\n\nAt 17:40. ', source: said });
    expect(s.words.text).toBe('By the clock. At 17:40.');
    const thread = [{ ...said.thread[0], text: '  By the clock.\n\nAt 17:40. ' }];
    expect(screen({ k: 'source', person: sophia, text: 'x', source: { ...said, thread } }).chat?.cards[0].text).toBe('By the clock. At 17:40.');
  });
});

describe('words still being written', () => {
  it('are streaming on a draft, an answer and the home card while they are written, and on nothing else', () => {
    expect(screen({ k: 'draft', id: null, person: mia, text: 'Run', state: 'writing' }).streaming).toBe(true);
    expect(screen({ k: 'answer', person: mia, text: 'She', source: null }).streaming).toBe(true);
    expect(screen({ k: 'answer', person: null, text: 'The', source: null }).streaming).toBe(true);
    expect(screen({ k: 'home', text: 'Mia', state: 'writing' }).streaming).toBe(true);
    expect(screen({ k: 'draft', id: 'd', person: mia, text: 'Run', state: 'waiting' }).streaming).toBeUndefined();
    expect(screen({ k: 'answer', person: mia, text: 'She', source: said }).streaming).toBeUndefined();
    expect(screen({ k: 'answer', person: null, text: 'The tower.', source: null, done: true }).streaming).toBeUndefined();
    expect(screen({ k: 'home', text: 'Mia', state: 'done' }).streaming).toBeUndefined();
  });
});

describe('a failed card', () => {
  it('asks for its title to pulse once, and no other card does', () => {
    expect(screen({ k: 'failed', person: mia, text: 'x', certain: true }).pulse).toBe(true);
    expect(screen({ k: 'failed', person: mia, text: 'x', certain: false }).pulse).toBe(true);
    expect(screen({ k: 'sent', person: mia, text: 'x', at: '', sample: false, count: 1 }).pulse).toBeUndefined();
  });
});

describe('a catch shows its progress in the under and step lines', () => {
  const catchAt = (person: Person | null, step: 'finding' | 'reading' | 'further' | 'writing' | null): Screen =>
    screen({ k: 'catch', kind: 'tell', heard: "Tell Mia I'm ten minutes late.", person, step });

  it('finding with no person', () => {
    const s = catchAt(null, 'finding');
    expect([s.under.text, s.under.level]).toEqual(['└  finding them…', 2]);
    expect(s.step.text).toBe('');
    expect(s.right.text).toBe('');
  });

  it('no person and no step: both lines empty', () => {
    const s = catchAt(null, null);
    expect(s.under.text).toBe('');
    expect(s.step.text).toBe('');
  });

  it('a person found while finding: the person, and no step line yet', () => {
    const s = catchAt(mia, 'finding');
    expect([s.under.text, s.under.level]).toEqual(['└  Mia, on Telegram', 1]);
    expect(s.step.text).toBe('');
  });

  it('the full name when another chat also matches', () => {
    expect(catchAt(mias, null).under.text).toBe('└  Mia Korhonen, on Telegram');
  });

  it('names the network twice, never three times: on the title row and under the words, and not in the line that says he reads', () => {
    const s = catchAt(mia, 'reading');
    const all = [s.title.text, s.right.text, s.words.text, s.under.text, s.step.text].join('\n');
    expect(all.match(/Telegram/gu)).toHaveLength(2);
    expect(s.step.text).not.toContain('Telegram');
  });

  it.each([
    ['reading', '└  reading the chat…'],
    ['further', '└  looking further back…'],
    ['writing', '└  writing it…'],
  ] as const)('%s', (step, text) => {
    const s = catchAt(mia, step);
    expect([s.under.text, s.under.level]).toEqual(['└  Mia, on Telegram', 1]);
    expect([s.step.text, s.step.level]).toEqual([text, 2]);
  });

  it.each(['reading', 'further'] as const)('a question about the whole inbox, %s: looking through your chats', (step) => {
    const s = screen({ k: 'catch', kind: 'ask', heard: "What's in my inbox?", person: null, step });
    expect([s.under.text, s.under.level]).toEqual(['└  looking through your chats…', 2]);
    expect([s.step.text, s.step.level]).toEqual(['', 0]);
    expect(s.right.text).toBe('');
  });

  it('a question about the world: Fidget with the bulb, thinking, and nothing about chats or a network', () => {
    const s = screen({ k: 'catch', kind: 'ask', heard: 'How tall is the Eiffel Tower?', person: null, step: 'thinking' });
    expect([s.title.text, s.title.mark, s.title.level]).toEqual([`${M}Fidget`, 'bulb', 4]);
    expect([s.under.text, s.under.level]).toEqual(['└  thinking…', 2]);
    expect([s.step.text, s.right.text]).toEqual(['', '']);
    expect(s.fidget).toEqual({ pose: 'read', frame: 0, dim: 0 });
  });

  it('a question asked on his own card keeps his title and the bulb until it says where it looks, with no line under it', () => {
    const s = screen({ k: 'catch', kind: 'ask', heard: 'Fidget, how far away is the moon?', person: null, step: null, asked: true });
    expect([s.title.text, s.title.mark, s.under.text, s.right.text]).toEqual([`${M}Fidget`, 'bulb', '', '']);
    expect(screen({ k: 'catch', kind: null, heard: 'Fidget, how far', person: null, step: null, asked: true }).title.text).toBe(`${M}Fidget`);
    expect(screen({ k: 'catch', kind: 'tell', heard: 'Tell Mia hi.', person: null, step: null, asked: true }).title.text).toBe(`${M}Message`);
    expect(screen({ k: 'catch', kind: 'ask', heard: "What's new?", person: null, step: 'reading', asked: true }).title.text).toBe(`${M}Looking`);
  });

  it('a question that has not yet said where it looks stays Listening, so it never says Looking before it says Fidget', () => {
    const s = screen({ k: 'catch', kind: 'ask', heard: 'Fidget, how far away is the moon?', person: null, step: null });
    expect([s.title.text, s.title.mark]).toEqual(['Listening', null]);
    expect(screen({ k: 'catch', kind: 'ask', heard: "What's in my inbox?", person: null, step: 'reading' }).title.text).toBe(`${M}Looking`);
  });

  it('a question about the whole inbox, writing: the step line as usual', () => {
    const s = screen({ k: 'catch', kind: 'ask', heard: "What's in my inbox?", person: null, step: 'writing' });
    expect([s.under.text, s.under.level]).toEqual(['└  looking through your chats…', 2]);
    expect([s.step.text, s.step.level]).toEqual(['└  writing it…', 2]);
  });

  it('a message with no person, reading: both lines empty, as before', () => {
    const s = catchAt(null, 'reading');
    expect([s.under.text, s.step.text]).toEqual(['', '']);
  });

  it.each([
    [null, 'catch'], ['finding', 'dig'], ['reading', 'dig'], ['further', 'dig'], ['writing', 'read'],
  ] as const)('at step %s Fidget is %s', (step, pose) => {
    expect(catchAt(mia, step).fidget).toEqual({ pose, frame: 0, dim: 0 });
  });
});

describe('a message view', () => {
  const jonas: Person = { name: 'Jonas Berg', network: 'telegram', chat: 'c3', others: 0 };
  const at = '2026-11-20T09:12:00Z';
  const thread = [
    { from: 'Jonas Berg', mine: false, at: '2026-11-20T09:02:00Z', text: 'Are we still on for Friday?' },
    { from: '', mine: true, at: '2026-11-20T09:05:00Z', text: 'Yes. Where do we meet?' },
    { from: 'Jonas Berg', mine: false, at, text: '  By the north gate,\nat ten. ' },
    { from: 'Jonas Berg', mine: false, at: '2026-11-20T09:13:00Z', text: 'Bring a coat.' },
  ];
  const source: Source = { from: 'Jonas Berg', network: 'telegram', at, text: 'By the north gate, at ten.', mine: false, thread, hit: 2 };
  const view = (s: Source) => screen({ k: 'source', person: jonas, text: 'At the north gate.', source: s });

  it('shows the thread as cards, the source message bright and up to three lines, the others dim and one line', () => {
    const chat = view(source).chat;
    expect(chat?.cards).toEqual([
      { text: 'Are we still on for Friday?', mine: false, level: 2, border: 3, lines: 1, keep: 1 },
      { text: 'Yes. Where do we meet?', mine: true, level: 2, border: 3, lines: 1, keep: 3 },
      { text: 'By the north gate, at ten.', mine: false, level: 4, border: 15, lines: 3, keep: 4 },
      { text: 'Bring a coat.', mine: false, level: 2, border: 3, lines: 1, keep: 2 },
    ]);
    expect(chat?.source).toBe(2);
  });

  it('gives way with the second message before the source first, then the one after it, then the one before it', () => {
    const cards = view(source).chat?.cards ?? [];
    const order = cards.map((c, i) => [c.keep, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    expect(order).toEqual([0, 3, 1, 2]);
  });

  it('keeps the source message last when it opens or ends the thread', () => {
    const first = view({ ...source, hit: 0 }).chat?.cards.map((c) => c.keep);
    expect(first?.[0]).toBe(4);
    expect(Math.max(...(first ?? []).slice(1))).toBeLessThan(4);
    const last = view({ ...source, hit: 3 }).chat?.cards.map((c) => c.keep);
    expect(last?.[3]).toBe(4);
    expect(last?.[2]).toBe(3);
  });

  it('puts the time under the source card at level 1, with a capital, no full stop, and no "on" to begin it', () => {
    expect(view(source).chat?.time).toEqual({ text: 'Friday at 09:12', level: 1 });
    expect(view({ ...source, at: '2026-11-03T12:00:00Z' }).chat?.time.text).toBe('3 November');
    expect(view({ ...source, at: '' }).chat?.time).toEqual({ text: '', level: 0 });
  });

  it('shows the source message alone when the thread does not hold it', () => {
    for (const s of [{ ...source, thread: [] }, { ...source, hit: 4 }, { ...source, hit: -1 }]) {
      expect(view({ ...s, mine: true }).chat?.cards).toEqual([{ text: 'By the north gate, at ten.', mine: true, level: 4, border: 15, lines: 3, keep: 1 }]);
      expect(view(s).chat?.source).toBe(0);
    }
  });

  it('has no words, under or step line, and the hint tap: back', () => {
    const s = view(source);
    expect([s.words.text, s.words.full, s.words.pace, s.under.text, s.step.text, s.hint]).toEqual(['', '', 0, '', '', 'tap: back']);
  });

  it('is the only screen with a chat', () => {
    expect(screen({ k: 'answer', person: jonas, text: 'x', source }).chat).toBeUndefined();
    expect(DARK.chat).toBeUndefined();
  });
});

describe('a card that is leaving', () => {
  const jonas: Person = { name: 'Jonas Berg', network: 'telegram', chat: 'c3', others: 1 };
  const thread = [
    { from: '', mine: true, at: '2026-11-24T14:00:00Z', text: 'Where do we meet?' },
    { from: 'Jonas Berg', mine: false, at: '2026-11-24T14:05:00Z', text: 'By the north gate.' },
  ];
  const source: Source = { from: 'Jonas Berg', network: 'telegram', at: '2026-11-24T14:05:00Z', text: 'By the north gate.', mine: false, thread, hit: 1 };

  it('an answer: every line one level dimmer but never below 1, the mark as it was, Fidget one step dimmer, and the hint tap: keep it', () => {
    const s = screen({ k: 'answer', person: jonas, text: 'At the north gate.', source, leaving: true });
    expect(s.leaving).toBe(true);
    expect(read(s)).toEqual(row({
      title: [`${M}Found it`, 3], mark: 'bulb', markLevel: 4, right: ['Telegram', 1], words: ['At the north gate.', 3],
      under: ['Jonas, today at 14:05.', 1], hint: 'tap: keep it', pose: 'back',
    }));
    expect(s.fidget?.dim).toBe(1);
    expect(s.words.full).toBe('At the north gate.');
  });

  it('a message view: its cards and its time one level dimmer, their borders as they were', () => {
    const full = screen({ k: 'source', person: jonas, text: 'x', source });
    const s = screen({ k: 'source', person: jonas, text: 'x', source, leaving: true });
    expect([s.title.level, s.title.markLevel, s.right.level, s.hint, s.fidget?.dim]).toEqual([3, 4, 1, 'tap: keep it', 1]);
    expect(s.chat?.cards.map((c) => [c.level, c.border])).toEqual([[1, 3], [3, 15]]);
    expect(s.chat?.time).toEqual({ text: 'Today at 14:05', level: 1 });
    expect(s.chat?.cards.map((c) => c.text)).toEqual(full.chat?.cards.map((c) => c.text));
  });

  it('is the same card at full when it is not leaving', () => {
    const s = screen({ k: 'answer', person: jonas, text: 'x', source, leaving: false });
    expect(s).toEqual(screen({ k: 'answer', person: jonas, text: 'x', source }));
  });
});

describe('errors', () => {
  const cases: [ErrorKind, number | undefined, string, string, string][] = [
    ['chesly_key', undefined, 'Not set up', "I can't read your messages.", 'Open Fidget on your phone.'],
    ['chesly_plan', undefined, 'Not set up', 'Your Chesly account needs an API plan.', 'Open Fidget on your phone.'],
    ['chesly_down', undefined, 'No answer', "Chesly isn't answering.", 'Say it again in a moment.'],
    ['send_limit', 1500, 'Too many', 'That account sent a lot this hour.', 'Try again in 25 min.'],
    ['send_limit', 61, 'Too many', 'That account sent a lot this hour.', 'Try again in 2 min.'],
    ['send_limit', 0, 'Too many', 'That account sent a lot this hour.', 'Try again in 1 min.'],
    ['send_limit', undefined, 'Too many', 'That account sent a lot this hour.', 'Try again later.'],
    ['speech', undefined, "Can't hear", 'Hearing is down for a moment.', 'Say it again in a moment.'],
    ['engine', undefined, 'Sorry', 'That one got away from me.', 'Say it again.'],
    ['off', undefined, 'Paused', 'The sample inbox is resting.', 'Try again later.'],
    ['offline', undefined, 'No connection', 'Waiting for the network.', 'It comes back by itself.'],
  ];

  it.each(cases)('%s (retry in %s s)', (kind, retryIn, title, words, under) => {
    const card: Card = retryIn === undefined ? { k: 'error', kind } : { k: 'error', kind, retryIn };
    expect(read(screen(card))).toEqual(row({ title: [title, 4], mark: null, words: [words, 4], under: [under, 2], pose: 'lost' }));
  });
});

describe('how Fidget moves', () => {
  const sent: Card = { k: 'sent', person: mia, text: 'x', at: '2026-11-24T14:32:00Z', sample: false, count: 1 };
  const cases: [string, Card, Motion][] = [
    ['the tour\'s card, where the tour moves him itself', { k: 'tour', title: '', titleLevel: 2, words: '', wordsLevel: 2, hint: '' }, { pose: 'idle', frames: [0], ms: 430, loop: false }],
    ['catch with no step', { k: 'catch', kind: null, heard: '', person: null, step: null }, { pose: 'catch', frames: [0, 1, 2], ms: 190, loop: false, arrive: 'hears' }],
    ['catch at finding', { k: 'catch', kind: null, heard: '', person: null, step: 'finding' }, { pose: 'dig', frames: [0, 1], ms: 250, loop: true, arrive: 'hears' }],
    ['catch at reading', { k: 'catch', kind: 'tell', heard: '', person: mia, step: 'reading' }, { pose: 'dig', frames: [0, 1], ms: 250, loop: true, arrive: 'hears' }],
    ['catch at further', { k: 'catch', kind: 'ask', heard: '', person: mia, step: 'further' }, { pose: 'dig', frames: [0, 1], ms: 250, loop: true, arrive: 'hears' }],
    ['catch at writing', { k: 'catch', kind: 'tell', heard: '', person: mia, step: 'writing' }, { pose: 'read', frames: [0, 1], ms: 320, loop: true, arrive: 'hears' }],
    ['draft writing', { k: 'draft', id: null, person: mia, text: 'x', state: 'writing' }, { pose: 'read', frames: [0, 1], ms: 320, loop: true }],
    ['answer with no source', { k: 'answer', person: mia, text: 'x', source: null }, { pose: 'read', frames: [0, 1], ms: 320, loop: true }],
    ['draft waiting', { k: 'draft', id: 'd1', person: mia, text: 'x', state: 'waiting' }, { pose: 'read', frames: [0, 1, 0, 1, 0], ms: 430, loop: false }],
    ['draft stopped', { k: 'draft', id: 'd1', person: mia, text: 'x', state: 'stopped' }, { pose: 'read', frames: [0, 1, 0, 1, 0], ms: 430, loop: false }],
    ['source', { k: 'source', person: mia, text: 'x', source: said }, { pose: 'read', frames: [0, 1, 0, 1, 0], ms: 430, loop: false }],
    ['draft window', { k: 'draft', id: 'd1', person: mia, text: 'x', state: 'window' }, { pose: 'done', frames: [0], ms: 430, loop: false }],
    ['draft sending', { k: 'draft', id: 'd1', person: mia, text: 'x', state: 'sending' }, { pose: 'done', frames: [0], ms: 430, loop: false }],
    ['sent', sent, { pose: 'done', frames: [1, 2], ms: 330, loop: false }],
    ['answer', { k: 'answer', person: mia, text: 'x', source: said }, { pose: 'back', frames: [0, 1, 0, 1, 0, 1, 0], ms: 450, loop: false }],
    ['gone scratched', { k: 'gone', text: 'x', why: 'scratched', person: mia }, { pose: 'toss', frames: [0, 1], ms: 360, loop: false }],
    ['gone dropped', { k: 'gone', text: 'x', why: 'dropped', person: mia }, { pose: 'toss', frames: [0, 1], ms: 360, loop: false }],
    ['gone expired', { k: 'gone', text: 'x', why: 'expired', person: mia }, { pose: 'sleep', frames: [0, 1], ms: 430, loop: false }],
    ['gone declined', { k: 'gone', text: 'x', why: 'declined', person: mia }, { pose: 'lost', frames: [0, 1], ms: 430, loop: false }],
    ['notfound', { k: 'notfound', person: null, heard: 'x' }, { pose: 'lost', frames: [0, 1], ms: 430, loop: false }],
    ['failed', { k: 'failed', person: mia, text: 'x', certain: true }, { pose: 'lost', frames: [0, 1], ms: 430, loop: false }],
    ['error', { k: 'error', kind: 'speech' }, { pose: 'lost', frames: [0, 1], ms: 430, loop: false }],
    ['offrecord', { k: 'offrecord' }, { pose: 'pause', frames: [0], ms: 430, loop: false, arrive: 'idle' }],
  ];

  it.each(cases)('%s', (_name, card, motion) => {
    expect(motionFor(card)).toEqual(motion);
  });

  it('a motion with no arrive pose has no arrive field', () => {
    expect('arrive' in (motionFor({ k: 'sent', person: mia, text: 'x', at: '2026-11-24T14:32:00Z', sample: true, count: 0 }) as Motion)).toBe(false);
  });

  it('is null on a dark lens', () => {
    expect(motionFor({ k: 'dark' })).toBeNull();
  });

  it("puts Fidget on the screen at the motion's first frame", () => {
    for (const [, card, motion] of cases) {
      expect(screen(card).fidget).toEqual({ pose: motion.pose, frame: motion.frames[0], dim: 0 });
    }
  });
});

describe('pace, flash and the mark level', () => {
  const p = mia;
  const cards: [Card, number][] = [
    [{ k: 'tour', title: 'Fidget', titleLevel: 4, words: 'x', wordsLevel: 2, hint: '' }, 0],
    [{ k: 'catch', kind: 'tell', heard: 'x', person: p, step: null }, 0],
    [{ k: 'draft', id: null, person: p, text: 'x', state: 'writing' }, 22],
    [{ k: 'draft', id: 'd1', person: p, text: 'x', state: 'waiting' }, 22],
    [{ k: 'draft', id: 'd1', person: p, text: 'x', state: 'window' }, 22],
    [{ k: 'draft', id: 'd1', person: p, text: 'x', state: 'stopped' }, 22],
    [{ k: 'draft', id: 'd1', person: p, text: 'x', state: 'sending' }, 22],
    [{ k: 'sent', person: p, text: 'x', at: '2026-11-24T14:32:00Z', sample: false, count: 1 }, 0],
    [{ k: 'failed', person: p, text: 'x', certain: false }, 0],
    [{ k: 'answer', person: p, text: 'x', source: null }, 22],
    [{ k: 'answer', person: p, text: 'x', source: said }, 22],
    [{ k: 'source', person: p, text: 'x', source: said }, 0],
    [{ k: 'notfound', person: p, heard: 'x' }, 0],
    [{ k: 'gone', text: 'x', why: 'scratched', person: mia }, 0],
    [{ k: 'offrecord' }, 0],
    [{ k: 'error', kind: 'engine' }, 0],
    [{ k: 'dark' }, 0],
  ];

  it.each(cards)('the pace of %o is %i', (card, pace) => {
    expect(screen(card).words.pace).toBe(pace);
  });

  it("flashes a catch's right label for 300 ms", () => {
    expect(screen({ k: 'catch', kind: 'tell', heard: 'x', person: p, step: null }).right.flash).toBe(300);
    expect(screen({ k: 'catch', kind: null, heard: '', person: null, step: null }).right.flash).toBe(300);
  });

  it('flashes the under line of a sent card for 2000 ms, sample or not', () => {
    expect(screen({ k: 'sent', person: p, text: 'x', at: '2026-11-24T14:32:00Z', sample: false, count: 1 }).under.flash).toBe(2000);
    expect(screen({ k: 'sent', person: p, text: 'x', at: '2026-11-24T14:32:00Z', sample: true, count: 0 }).under.flash).toBe(2000);
  });

  it('has no other flash on any line', () => {
    for (const [card] of cards) {
      const s = screen(card);
      const lines = { title: s.title, right: s.right, words: s.words, under: s.under, step: s.step };
      for (const [name, line] of Object.entries(lines)) {
        const allowed = (card.k === 'catch' && name === 'right') || (card.k === 'sent' && name === 'under');
        if (!allowed) expect(line.flash, `${card.k} ${name}`).toBeUndefined();
      }
    }
  });

  it.each([
    ['scratched', 1], ['dropped', 1], ['expired', 1], ['declined', 1],
  ] as const)('the mark of a gone %s card is the bubble, at level %i', (why, level) => {
    const s = screen({ k: 'gone', text: 'x', why, person: mia });
    expect([s.title.mark, s.title.markLevel]).toEqual(['bubble', level]);
  });

  it("the mark is at the title's level elsewhere", () => {
    for (const [card] of cards) {
      if (card.k === 'gone' || card.k === 'dark') continue;
      const s = screen(card);
      expect(s.title.markLevel).toBe(s.title.level);
    }
  });
});

describe('the menu and the dark lens', () => {
  const names = (s: Screen): [number, string][] => s.menu.map((m) => [m.id, m.name]);

  it.each([
    ['always', false, 'Off the record', 'Hold to talk only'],
    ['always', true, 'Listen again', 'Hold to talk only'],
    ['hold', false, 'Off the record', 'Always listen'],
    ['hold', true, 'Listen again', 'Always listen'],
  ] as const)('listening %s, off the record %s', (listen, record, first, second) => {
    const at = { ...AT, listen, record };
    const expected = [[MENU.record, first], [MENU.listen, second]];
    expect(names(screenFor({ k: 'dark' }, at))).toEqual(expected);
    expect(names(screenFor({ k: 'tour', title: '', titleLevel: 2, words: '', wordsLevel: 2, hint: '' }, at))).toEqual(expected);
    expect(names(screenFor({ k: 'draft', id: 'd1', person: mia, text: 'x', state: 'waiting' }, at))).toEqual(expected);
  });

  it('DARK has every line empty, no Fidget, and the menu of an always-listening wearer on the record', () => {
    expect(DARK).toEqual({
      title: { text: '', level: 0, mark: null, markLevel: 0 },
      right: { text: '', level: 0 },
      words: { text: '', level: 0, full: '', pace: 0 },
      under: { text: '', level: 0 },
      step: { text: '', level: 0 },
      hint: '',
      fidget: null,
      menu: [{ id: MENU.record, name: 'Off the record' }, { id: MENU.listen, name: 'Hold to talk only' }],
      dark: true,
    });
    expect(screenFor({ k: 'dark' }, AT)).toEqual(DARK);
  });
});

describe('words', () => {
  it('firstName', () => {
    expect(firstName('Mia Korhonen')).toBe('Mia');
    expect(firstName('  Jonas ')).toBe('Jonas');
    expect(firstName('')).toBe('');
  });

  it('firstName keeps a name with no letters in its first word whole: a number is not cut to its country code', () => {
    expect(firstName('+358 40 123 4567')).toBe('+358 40 123 4567');
    expect(firstName('(040)  123-4567')).toBe('(040) 123-4567');
    expect(firstName('040 Pizza')).toBe('040 Pizza');
    expect(firstName('Ánh Nguyen')).toBe('Ánh');
  });

  it('calledBy: the first name, or the whole name when another chat matches too', () => {
    expect(calledBy(mia)).toBe('Mia');
    expect(calledBy({ ...mia, name: 'Mia  Korhonen', others: 1 })).toBe('Mia Korhonen');
  });

  it.each([
    ['telegram', 'Telegram'], ['twitter', 'X'], ['gmessages', 'Messages'], ['googlechat', 'Google Chat'], ['email', 'Email'],
    ['whatsapp', 'WhatsApp'], ['imessage', 'iMessage'], ['linkedin', 'LinkedIn'], ['slack', 'Slack'], ['zulip', 'Zulip'],
    ['line', 'LINE'], ['tiktok', 'TikTok'], ['wechat', 'WeChat'], ['grokbot', 'Grok Bot'], ['chatgptdots', 'OpenAI Dots'],
  ])('networkName(%s) is %s', (id, name) => {
    expect(networkName(id)).toBe(name);
  });

  it.each([
    ['today', '2026-11-24T14:05:00Z', 'today at 14:05'],
    ['yesterday', '2026-11-23T21:14:00Z', 'yesterday at 21:14'],
    ['two days ago', '2026-11-22T09:12:00Z', 'on Sunday at 09:12'],
    ['four days ago', '2026-11-20T09:12:00Z', 'on Friday at 09:12'],
    ['six days ago', '2026-11-18T23:59:00Z', 'on Wednesday at 23:59'],
    ['a week ago', '2026-11-17T08:00:00Z', 'on 17 November'],
    ['three weeks ago', '2026-11-03T12:00:00Z', 'on 3 November'],
    ['last year', '2025-12-30T12:00:00Z', 'on 30 December 2025'],
    ['a minute ahead', '2026-11-24T15:01:00Z', 'today at 15:01'],
  ])('when: %s', (_name, iso, text) => {
    expect(when(iso, NOW, 'UTC')).toBe(text);
  });

  it('when counts days in the wearer zone', () => {
    expect(when('2026-11-23T22:30:00Z', NOW, 'Europe/Helsinki')).toBe('today at 00:30');
    expect(when('2026-11-23T21:30:00Z', NOW, 'Europe/Helsinki')).toBe('yesterday at 23:30');
  });

  it('clock is the hour and minute in the zone', () => {
    expect(clock('2026-11-24T14:32:00Z', 'UTC')).toBe('14:32');
    expect(clock('2026-11-24T00:05:00Z', 'UTC')).toBe('00:05');
    expect(clock('2026-11-24T14:32:00Z', 'Europe/Helsinki')).toBe('16:32');
  });

  it('an unreadable time is empty, and the lines around it stay whole', () => {
    expect(when('not a date', NOW, 'UTC')).toBe('');
    expect(clock('not a date', 'UTC')).toBe('');
    expect(screen({ k: 'answer', person: sophia, text: 'x', source: { ...said, at: '' } }).under.text).toBe('Sophia.');
    expect(screen({ k: 'source', person: sophia, text: 'x', source: { ...said, at: '' } }).chat?.time.text).toBe('');
    expect(screen({ k: 'sent', person: mia, text: 'x', at: '', sample: false, count: 2 }).under.text).toBe('That makes 2 sent today.');
  });
});

describe('the home card', () => {
  const home = (state: Extract<Card, { k: 'home' }>['state'], text = '', at: Parameters<typeof screenFor>[1] = AT) => screenFor({ k: 'home', text, state }, at);
  const WHO = 'Mia wants to know if you are still coming at six.';

  it('is titled Fidget with no mark and no network', () => {
    const s = home('waiting');
    expect([s.title.text, s.title.level, s.title.mark, s.right.text]).toEqual(['Fidget', 4, null, '']);
    expect([s.under.text, s.step.text]).toEqual(['', '']);
  });

  it.each([
    ['always', false, 'Listening.', 'tap: close  ·  up: today'],
    ['hold', false, 'Hold to talk.', 'tap: close  ·  up: today'],
    ['always', true, 'Off the record.', 'tap: listen again  ·  up: today'],
    ['hold', true, 'Off the record.', 'tap: listen again  ·  up: today'],
  ] as const)('listening %s, off the record %s: says %s under the title, and its hint', (listen, record, lead, hint) => {
    const s = home('done', WHO, { ...AT, listen, record });
    expect(s.lead).toEqual({ text: lead, level: 2 });
    expect(s.hint).toBe(hint);
  });

  it('shows three dim bars where the words will be while it waits, and no words', () => {
    const s = home('waiting');
    expect(s.bars).toEqual([1, 1, 1]);
    expect(s.words).toEqual({ text: '', full: '', level: 0, pace: 0 });
    for (const state of ['writing', 'done', 'none'] as const) expect(home(state, WHO).bars).toBeUndefined();
  });

  it('types the words at 22 ms a letter as they come, at level 4', () => {
    expect(home('writing', 'Mia wants')).toMatchObject({ words: { text: 'Mia wants', full: 'Mia wants', level: 4, pace: 22 } });
    expect(home('done', WHO)).toMatchObject({ words: { text: WHO, level: 4, pace: 22 } });
  });

  it('says so in one quiet line where the words would be when no answer is coming, and shows no bars', () => {
    expect(home('none').words).toEqual({ text: 'Nothing to show right now.', full: 'Nothing to show right now.', level: 2, pace: 0 });
    expect(home('none').bars).toBeUndefined();
  });

  it('dims every line when it is leaving, and a tap keeps it', () => {
    const s = screenFor({ k: 'home', text: WHO, state: 'done', leaving: true }, AT);
    expect([s.title.level, s.lead?.level, s.words.level, s.hint, s.fidget?.dim]).toEqual([3, 1, 3, 'tap: keep it', 1]);
  });

  it.each([
    ['waiting', { pose: 'now', frames: [0], ms: 430, loop: false }],
    ['writing', { pose: 'now', frames: [0], ms: 430, loop: false }],
    ['done', { pose: 'now', frames: [0, 1, 0, 1, 0], ms: 430, loop: false }],
    ['none', { pose: 'idle', frames: [0], ms: 430, loop: false }],
  ] as const)('Fidget, %s', (state, motion) => {
    expect(motionFor({ k: 'home', text: '', state })).toEqual(motion);
  });
});

describe('a draft that answers a message', () => {
  const asked = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your\n way?' };
  const above = { text: 'Are you on your way?', level: 2, border: 3 };
  const text = "Stuck in traffic, I'll be there in twenty minutes at least.";
  const draft = (over: Partial<Extract<Card, { k: 'draft' }>>): Card => ({ k: 'draft', id: 'd1', person: mia, text, state: 'waiting', answers: asked, ...over });

  it('shows their message above the words, dim, in every state of the draft', () => {
    for (const state of ['writing', 'waiting', 'window', 'stopped', 'sending'] as const) {
      expect([state, screenFor(draft({ state }), AT).above]).toEqual([state, above]);
    }
    expect(screenFor({ k: 'sent', person: mia, text, at: '2026-11-24T14:32:00Z', sample: true, count: 0, answers: asked }, AT).above).toEqual(above);
    expect(screenFor({ k: 'failed', person: mia, text, certain: true, answers: asked }, AT).above).toEqual(above);
    for (const why of ['dropped', 'scratched', 'expired'] as const) expect(screenFor({ k: 'gone', text, why, person: mia, answers: asked }, AT).above).toEqual(above);
    expect(screenFor({ k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: 'writing', reply: { chat: 'c1', message: asked } }, AT).above).toEqual(above);
  });

  it('shows none for a draft that answers nothing', () => {
    expect(screenFor(draft({ answers: undefined }), AT)).not.toHaveProperty('above');
    expect(screenFor({ k: 'catch', kind: 'tell', heard: 'Tell Mia hi.', person: mia, step: null }, AT)).not.toHaveProperty('above');
  });

  it('otherwise reads as any draft: the same title, words, lines and Fidget', () => {
    for (const state of ['writing', 'waiting', 'window', 'stopped', 'sending'] as const) {
      const { above: _above, ...rest } = screenFor(draft({ state }), AT);
      expect(rest).toEqual(screenFor(draft({ state, answers: undefined }), AT));
    }
  });

  it('a suggestion says so under its words while it waits; the wearer\'s own words say they are not sent yet', () => {
    expect(screenFor(draft({ suggested: true }), AT).under).toEqual({ text: 'My suggestion. Not sent yet.', level: 2 });
    expect(screenFor(draft({}), AT).under).toEqual({ text: 'Not sent yet.', level: 2 });
    expect(screenFor(draft({ suggested: true, person: mias }), AT).under).toEqual({ text: 'My suggestion. Swipe up for another chat.', level: 2 });
    for (const state of ['window', 'stopped', 'sending'] as const) {
      expect(screenFor(draft({ suggested: true, state }), AT).under).toEqual(screenFor(draft({ state }), AT).under);
    }
  });

  it('its hint says a tap or telling him sends it, and names no phrase to say; with another chat on offer, down drops it', () => {
    expect(screenFor(draft({}), AT).hint).toBe('tap or tell me to send  ·  swipe: drop it');
    expect(screenFor(draft({ person: mias }), AT).hint).toBe('tap or tell me to send  ·  down: drop it');
  });
});

describe('a new message the wearer asked to answer', () => {
  it('is the incoming card as it is', () => {
    const message = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:28:00Z', text: 'I got us the table by the window.' };
    expect(screenFor({ k: 'incoming', person: mia, message, gist: null, asked: true }, AT)).toEqual(screenFor({ k: 'incoming', person: mia, message, gist: null }, AT));
  });
});

describe('a new message', () => {
  const short = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:28:00Z', text: 'I got us the table by the window.' };
  const long = { ...short, text: 'So the venue called back: they can do Saturday after all, but only if we confirm the headcount by noon tomorrow and pay the deposit this week.' };
  const gist = 'She needs the headcount by noon tomorrow.';

  it('is titled with who wrote, with the open bubble and the network, and the hint to answer', () => {
    const s = screen({ k: 'incoming', person: mia, message: short, gist: null });
    expect([s.title.text, s.title.mark, s.title.markLevel, s.right.text, s.right.level]).toEqual([`${M}Mia`, 'bubble', 4, 'Telegram', 1]);
    expect(s.hint).toBe('say your answer  ·  swipe: later');
    expect(s.title.text).toBe(`${M}Mia`);
    expect(screen({ k: 'incoming', person: sophias, message: short, gist: null }).title.text).toBe(`${M}Sophia Lind`);
  });

  it('asks for a held answer in hold to talk only', () => {
    expect(screenFor({ k: 'incoming', person: mia, message: short, gist: null }, { ...AT, listen: 'hold' }).hint).toBe('hold to answer  ·  swipe: later');
  });

  it('shows the message as a bright card on the left, three lines at most, its time under it, and no words above', () => {
    const s = screen({ k: 'incoming', person: mia, message: short, gist: null });
    expect(s.words.full).toBe('');
    expect(s.chat).toEqual({
      cards: [{ text: short.text, mine: false, level: 4, border: 15, lines: 3, keep: 1 }],
      source: 0,
      time: { text: '14:28', level: 1 },
    });
  });

  it('puts the gist above as plain words at level 4, and the card dim on two lines at most', () => {
    const s = screen({ k: 'incoming', person: mia, message: long, gist });
    expect(s.words).toEqual({ text: gist, full: gist, level: 4, pace: 0 });
    expect(s.chat?.cards).toEqual([{ text: long.text, mine: false, level: 2, border: 3, lines: 2, keep: 1 }]);
    expect(s.chat?.time).toEqual({ text: '14:28', level: 1 });
  });

  it('dims when it is leaving, and a tap keeps it', () => {
    const s = screen({ k: 'incoming', person: mia, message: long, gist, leaving: true });
    expect([s.title.level, s.words.level, s.chat?.cards[0].level, s.chat?.cards[0].border, s.hint]).toEqual([3, 3, 1, 3, 'tap: keep it']);
  });

  it('Fidget reads it, still', () => {
    expect(motionFor({ k: 'incoming', person: mia, message: short, gist: null })).toEqual({ pose: 'read', frames: [0], ms: 430, loop: false });
  });
});

describe('Fidget reads the conversation: the looks', () => {
  const table = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:28:00Z', text: 'I got us the table by the window.' };
  const onWay = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
  const cinnamon = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:05:00Z', text: 'They have cinnamon buns today' };
  const text = "Stuck in traffic, twenty minutes at least.";
  const leoUsed = { from: 'Leo Salminen', network: 'discord', at: '2026-11-21T16:10:00Z', text: 'Game night moved to Sunday, my place at six' };
  const sophiaUsed = { from: 'Sophia Lind', network: 'telegram', at: '2026-11-24T06:40:00Z', text: 'My train gets in tomorrow at 16:42, platform 3' };
  const draft = (over: Partial<Extract<Card, { k: 'draft' }>>): Card => ({ k: 'draft', id: 'd1', person: mia, text, state: 'waiting', ...over });

  it('several of their messages go above the words in one dim card, oldest first, on every card of the draft', () => {
    const above = { text: table.text, level: 2, border: 3, more: [cinnamon.text, onWay.text] };
    expect(screenFor(draft({ answers: table, more: [cinnamon, onWay] }), AT).above).toEqual(above);
    expect(screenFor({ k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: 'writing', reply: { chat: 'c1', message: table, more: [cinnamon, onWay] } }, AT).above).toEqual(above);
    expect(screenFor({ k: 'sent', person: mia, text, at: '2026-11-24T14:32:00Z', sample: true, count: 0, answers: table, more: [cinnamon, onWay] }, AT).above).toEqual(above);
    expect(screenFor({ k: 'gone', text, why: 'dropped', person: mia, answers: table, more: [cinnamon, onWay] }, AT).above).toEqual(above);
  });

  it('looking: the catch says whose messages he looks in, where it says finding them today, or on its step line under the person', () => {
    const c = (over: Partial<Extract<Card, { k: 'catch' }>>): Card => ({ k: 'catch', kind: 'tell', heard: "Tell Mia when Sophia's train gets in.", person: null, step: 'looking', looking: 'Sophia Lind', ...over });
    expect(screenFor(c({}), AT).under).toEqual({ text: "└  looking in Sophia's messages…", level: 2 });
    const named = screenFor(c({ person: mia }), AT);
    expect([named.under, named.step]).toEqual([{ text: '└  Mia, on Telegram', level: 1 }, { text: "└  looking in Sophia's messages…", level: 2 }]);
    expect(screenFor(c({ kind: 'ask', heard: 'Is game night still on?', looking: 'Jonas Berg' }), AT).under.text).toBe("└  looking in Jonas's messages…");
    expect(screenFor(c({ looking: '' }), AT).under.text).toBe('└  looking in your other chats…');
    expect(motionFor(c({}))).toEqual({ pose: 'dig', frames: [0, 1], ms: 250, loop: true, arrive: 'hears' });
  });

  it('where it came from: one corner line at level 1 under the line under its words, and the suggestion still says it is his', () => {
    const s = screenFor(draft({ suggested: true, answers: table, uses: [leoUsed] }), AT);
    expect([s.under, s.step]).toEqual([{ text: 'My suggestion. Not sent yet.', level: 2 }, { text: '└  from Leo, Discord', level: 1, room: 360 }]);
    expect(screenFor(draft({ uses: [leoUsed, { ...leoUsed, text: 'Bring snacks' }] }), AT).step.text).toBe('└  from Leo, Discord');
    // two people: their names, since their networks too would reach Fidget's corner
    expect(screenFor(draft({ uses: [leoUsed, sophiaUsed] }), AT).step.text).toBe('└  from Leo and Sophia');
    expect(screenFor(draft({ uses: [leoUsed, { ...leoUsed, network: 'slack' }] }), AT).step.text).toBe('└  from Leo, Discord and Slack');
    for (const state of ['window', 'stopped', 'sending'] as const) expect(screenFor(draft({ state, uses: [sophiaUsed] }), AT).step.text).toBe('└  from Sophia, Telegram');
    expect(screenFor({ k: 'sent', person: mia, text, at: '2026-11-24T14:32:00Z', sample: true, count: 0, uses: [sophiaUsed] }, AT).step.text).toBe('└  from Sophia, Telegram');
    expect(screenFor(draft({}), AT).step).toEqual({ text: '', level: 0 });
  });

  it('unsure: the line under the words asks, and the hint says what a tap and a swipe do', () => {
    const s = screenFor(draft({ unsure: true, suggested: true }), AT);
    expect([s.under, s.hint]).toEqual([{ text: 'Send it, or drop it?', level: 4 }, 'tap: send  ·  swipe: drop it']);
    expect(screenFor(draft({ unsure: true, person: mias }), AT).hint).toBe('tap: send  ·  swipe: drop it');
  });

  it('a new message a reply may come under is the reply look\'s card: bright, on up to three lines, its time under it, whole with its page', () => {
    const s = screenFor({ k: 'incoming', person: mia, message: table, gist: null, suggest: true }, AT);
    expect(s).not.toHaveProperty('chat');
    expect(s.above).toEqual({ text: table.text, level: 4, border: 3, most: 3 });
    expect(s.stamp).toEqual({ text: '14:28', level: 1 });
    expect([s.whole, s.words.full, s.title.text, s.right.text, s.hint]).toEqual([true, '', `${M}Mia`, 'Telegram', 'say your answer  ·  swipe: later']);
    // a long one with its gist stays in the chat look; in the tour none is laid out for a reply
    expect(screenFor({ k: 'incoming', person: mia, message: table, gist: 'She has a table.', suggest: true }, AT).chat).toBeDefined();
    expect(screenFor({ k: 'incoming', person: mia, message: table, gist: null }, AT).chat).toBeDefined();
    // he looks in someone's chat for its reply: the line under its time says whose
    expect(screenFor({ k: 'incoming', person: mia, message: table, gist: null, suggest: true, looking: 'Jonas Berg' }, AT).under).toEqual({ text: "└  looking in Jonas's messages…", level: 2 });
    // leaving, its message dims with the rest
    const l = screenFor({ k: 'incoming', person: mia, message: table, gist: null, suggest: true, leaving: true }, AT);
    expect([l.above?.level, l.stamp?.level, l.hint]).toEqual([3, 1, 'tap: keep it']);
  });

  it('his reply to it is the reply look on the same card: her message dim on the same lines, his words, his suggestion, the waiting draft\'s hint', () => {
    const writing = screenFor(draft({ id: null, state: 'writing', text: '', answers: table, tall: true, suggested: true, arrived: true }), AT);
    expect(writing.above).toEqual({ text: table.text, level: 2, border: 3, most: 3 });
    expect(writing.title.text).toBe(`${M}To Mia`);
    const waiting = screenFor(draft({ answers: table, tall: true, suggested: true, arrived: true }), AT);
    expect([waiting.under.text, waiting.hint]).toEqual(['My suggestion. Not sent yet.', 'tap or tell me to send  ·  swipe: drop it']);
    expect(screenFor(draft({ id: null, state: 'writing', text: '', answers: table, tall: true, arrived: true, looking: 'Jonas Berg' }), AT).under.text).toBe("└  looking in Jonas's messages…");
  });
});

describe('an answer that is not about one chat', () => {
  const WORLD = 'Water boils at 100 degrees at sea level.';

  it('is titled Fidget with the lightbulb, with no network and no under line, its words typed, and once it is whole the hint that a tap keeps it', () => {
    for (const [card, hint] of [
      [{ k: 'answer', person: null, text: WORLD, source: null }, ''],
      [{ k: 'answer', person: null, text: WORLD, source: null, done: true }, 'tap: keep it'],
    ] as [Card, string][]) {
      const s = screen(card);
      expect([s.title.text, s.title.mark, s.right.text, s.under.text, s.hint]).toEqual([`${M}Fidget`, 'bulb', '', '', hint]);
      expect(s.words).toEqual({ text: WORLD, full: WORLD, level: 4, pace: 22 });
    }
  });

  it('says a tap keeps it on every whole answer with no message to open, and leaves an answer with one its own hint', () => {
    const heard = screen({ k: 'answer', person: null, text: WORLD, source: null, done: true, heard: '2026-11-24T14:05:00Z' });
    expect([heard.hint, heard.leaving]).toEqual(['tap: keep it', undefined]);
    expect(screen({ k: 'answer', person: mia, text: WORLD, source: null }).hint).toBe('');
  });

  it('shows the words of an answer about the whole inbox the same way until its person is known', () => {
    expect(screen({ k: 'answer', person: null, text: 'Mia wrote', source: null }).title.text).toBe(`${M}Fidget`);
  });

  it('shows a person with no source as found, with the network and the hint that a tap keeps it', () => {
    const s = screen({ k: 'answer', person: mia, text: WORLD, source: null, done: true });
    expect([s.title.text, s.right.text, s.under.text, s.hint]).toEqual([`${M}Found it`, 'Telegram', '', 'tap: keep it']);
  });

  it('dims when it is leaving, and a tap keeps it', () => {
    const s = screen({ k: 'answer', person: null, text: WORLD, source: null, done: true, leaving: true });
    expect([s.words.level, s.hint]).toEqual([3, 'tap: keep it']);
  });

  it('Fidget reads while it is written, and has the idea once it is done', () => {
    expect(motionFor({ k: 'answer', person: null, text: 'x', source: null })).toEqual({ pose: 'read', frames: [0, 1], ms: 320, loop: true });
    expect(motionFor({ k: 'answer', person: null, text: 'x', source: null, done: true })).toEqual({ pose: 'idea', frames: [0, 1, 0, 1, 0], ms: 430, loop: false });
  });
});

describe('today', () => {
  const entry = (over: Partial<TrailEntry> = {}): TrailEntry => ({
    at: '2026-11-24T14:05:00Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram',
    text: "Sent to Mia: Running ten minutes late, sorry!", kind: 'sent', ...over,
  });

  it('shows one exchange as two chat cards: what was said on the right and dim, what came back on the left and bright, its time under it', () => {
    const s = screen({ k: 'today', entry: entry(), i: 3, n: 5 });
    expect([s.title.text, s.title.mark, s.right.text, s.right.level]).toEqual(['Today', null, '3 of 5', 1]);
    expect(s.words.full).toBe('');
    expect(s.chat).toEqual({
      cards: [
        { text: "Tell Mia I'm ten minutes late.", mine: true, level: 2, border: 3, lines: 1, keep: 1 },
        { text: 'Sent to Mia: Running ten minutes late, sorry!', mine: false, level: 4, border: 15, lines: 3, keep: 2 },
      ],
      source: 1,
      time: { text: '14:05', level: 1 },
    });
    expect(s.hint).toBe('tap: close  ·  up: older  ·  down: newer');
  });

  it('its hint says where each swipe goes from there, the tap first: nothing older than the oldest, and down from the newest goes back to the home card', () => {
    const hint = (i: number, n: number) => screen({ k: 'today', entry: entry(), i, n }).hint;
    expect(hint(5, 5)).toBe('tap: close  ·  up: older  ·  down: back');
    expect(hint(2, 5)).toBe('tap: close  ·  up: older  ·  down: newer');
    expect(hint(1, 5)).toBe('tap: close  ·  down: newer');
    expect(hint(1, 1)).toBe('tap: close  ·  down: back');
  });

  it('shows only what came back when nothing was said, as for a new message', () => {
    const s = screen({ k: 'today', entry: entry({ said: '', kind: 'incoming', text: 'Mia: I got us the table by the window.' }), i: 1, n: 1 });
    expect(s.chat?.cards).toEqual([{ text: 'Mia: I got us the table by the window.', mine: false, level: 4, border: 15, lines: 3, keep: 2 }]);
    expect(s.chat?.source).toBe(0);
  });

  it('says so when there is nothing yet today', () => {
    const s = screen({ k: 'today', entry: null, i: 0, n: 0 });
    expect([s.title.text, s.right.text, s.words.text, s.words.level, s.hint, s.chat]).toEqual(['Today', '', 'Nothing yet today.', 2, 'tap: close', undefined]);
  });

  it('dims when it is leaving, and a tap keeps it', () => {
    const s = screen({ k: 'today', entry: entry(), i: 1, n: 1, leaving: true });
    expect([s.title.level, s.chat?.cards.map((c) => c.level), s.hint]).toEqual([3, [1, 3], 'tap: keep it']);
  });

  it('Fidget reads the trail, still, and rests on an empty one', () => {
    expect(motionFor({ k: 'today', entry: entry(), i: 1, n: 1 })).toEqual({ pose: 'read', frames: [0], ms: 430, loop: false });
    expect(motionFor({ k: 'today', entry: null, i: 0, n: 0 })).toEqual({ pose: 'idle', frames: [0], ms: 430, loop: false });
  });
});

describe('a whisper', () => {
  const ASKED = 'How far away is the moon, actually?';
  const SAID = 'About 384,000 km, a little over a light-second.';
  const whisper = (state: 'writing' | 'whole' | 'hushed', text = SAID): Card => ({ k: 'whisper', asked: ASKED, text, state });

  it('is titled Fidget at level 1, with no mark and no network, and no hint', () => {
    for (const state of ['writing', 'whole', 'hushed'] as const) {
      const s = screen(whisper(state));
      expect([s.title.text, s.title.level, s.title.mark, s.right.text, s.hint]).toEqual(['Fidget', 1, null, '', '']);
    }
  });

  it('types its words at level 4, 22 ms a letter, as they come', () => {
    expect(screen(whisper('writing', 'About 384,000')).words).toEqual({ text: 'About 384,000', full: 'About 384,000', level: 4, pace: 22 });
    expect(screen(whisper('whole')).words).toEqual({ text: SAID, full: SAID, level: 4, pace: 22 });
  });

  it('says what was asked under them at level 1, on one line of single spaces, from the first write', () => {
    expect(screen(whisper('writing', '')).under).toEqual({ text: `└  ${ASKED}`, level: 1, keep: 3 });   // cut at its start, after the corner
    expect(screen({ k: 'whisper', asked: '  How far\n away  is it? ', text: '', state: 'writing' }).under.text).toBe('└  How far away is it?');
    expect(screen({ k: 'whisper', asked: '', text: SAID, state: 'whole' }).under).toEqual({ text: '', level: 0 });
  });

  it('says he is quiet for five minutes at level 2 once hushed, under the same words', () => {
    const s = screen(whisper('hushed'));
    expect(s.under).toEqual({ text: '└  quiet for five minutes', level: 2 });
    expect(s.words.full).toBe(SAID);
  });

  it('comes up in one step with its line, streams while its words come, and never dims first', () => {
    expect(screen(whisper('writing')).quiet).toBe(true);
    expect(screen(whisper('writing')).streaming).toBe(true);
    expect(screen(whisper('whole')).streaming).toBeUndefined();
    expect(screen(whisper('hushed')).streaming).toBeUndefined();
    for (const state of ['writing', 'whole', 'hushed'] as const) expect(screen(whisper(state)).leaving).toBeUndefined();
  });

  it('Fidget has the idea, frames 0 then 1, once', () => {
    for (const state of ['writing', 'whole', 'hushed'] as const) {
      expect(motionFor(whisper(state))).toEqual({ pose: 'idea', frames: [0, 1], ms: 430, loop: false });
      expect(screen(whisper(state)).fidget).toEqual({ pose: 'idea', frame: 0, dim: 0 });
    }
  });

  it('no other card is quiet', () => {
    expect(screen({ k: 'answer', person: null, text: SAID, source: null, done: true }).quiet).toBeUndefined();
    expect(screen({ k: 'catch', kind: 'ask', heard: ASKED, person: null, step: 'thinking' }).quiet).toBeUndefined();
  });
});

describe('a promise he heard', () => {
  const TEXT = 'Send Leo the deck by Friday.';
  const heard = (state: 'writing' | 'whole' | 'forgotten', due: string | null = null, asked = false, text = TEXT): Card =>
    ({ k: 'pledge', id: state === 'writing' ? null : 'p1', said: "I'll send you the deck by Friday.", text, due, asked, state });

  it('is titled Fidget at level 1 with no mark, its promise typed at level 4, 22 ms a letter', () => {
    for (const state of ['writing', 'whole', 'forgotten'] as const) {
      const s = screen(heard(state));
      expect([s.title.text, s.title.level, s.title.mark, s.right.text]).toEqual(['Fidget', 1, null, '']);
      expect(s.words).toEqual({ text: TEXT, full: TEXT, level: 4, pace: 22 });
      expect(s.quiet).toBe(true);
    }
    expect(screen(heard('writing')).streaming).toBe(true);
    expect(screen(heard('whole')).streaming).toBeUndefined();
  });

  it('has nothing under it while it is written, then when he brings it up again, and the hint', () => {
    expect([screen(heard('writing')).under, screen(heard('writing')).hint]).toEqual([{ text: '', level: 0 }, '']);
    const at = (due: string | null) => screen(heard('whole', due));
    expect(at('2026-11-24T19:00:00Z').under).toEqual({ text: "└  I'll remind you tonight", level: 1 });
    expect(at('2026-11-24T16:00:00Z').under.text).toBe("└  I'll remind you in an hour");
    expect(at('2026-11-24T17:30:00Z').under.text).toBe("└  I'll remind you at 17:30");
    expect(at('2026-11-25T09:00:00Z').under.text).toBe("└  I'll remind you tomorrow");
    expect(at('2026-11-27T09:00:00Z').under.text).toBe("└  I'll remind you on Friday");
    expect(at('2026-12-03T09:00:00Z').under.text).toBe("└  I'll remind you on 3 December");
    expect(at(null).under).toEqual({ text: "└  I'll keep it for you", level: 1 });
    expect(at(null).hint).toBe('swipe: not a promise');
  });

  it('says forgotten at level 2 once swiped, under the same words, with no hint', () => {
    const s = screen(heard('forgotten', '2026-11-25T09:00:00Z'));
    expect([s.under, s.hint]).toEqual([{ text: '└  forgotten', level: 2 }, '']);
  });

  it('is his own card when he was asked to remember it: his name at 4 with the bulb, the same words and line', () => {
    const s = screen(heard('whole', '2026-11-25T09:00:00Z', true, 'Call mum.'));
    expect(read(s)).toEqual(row({
      title: [`${M}Fidget`, 4], mark: 'bulb', words: ['Call mum.', 4], under: ["└  I'll remind you tomorrow", 1], hint: 'swipe: forget it', pose: 'todo',
    }));
    expect(s.quiet).toBeUndefined();
    expect(screen(heard('writing', null, true)).hint).toBe('');
  });

  it('Fidget writes it down, frames 0 then 1, once; and tosses a forgotten one', () => {
    expect(motionFor(heard('writing'))).toEqual({ pose: 'todo', frames: [0, 1], ms: 430, loop: false });
    expect(motionFor(heard('whole'))).toEqual({ pose: 'todo', frames: [0, 1], ms: 430, loop: false });
    expect(motionFor(heard('forgotten'))).toEqual({ pose: 'toss', frames: [0, 1], ms: 360, loop: false });
  });
});

describe('a promise that is due', () => {
  const leo: Person = { name: 'Leo Virtanen', network: 'whatsapp', chat: 'c-leo', others: 0 };
  const base: Pledge = { id: 'p1', text: 'Send Leo the deck.', mine: true, name: 'Leo', person: null, due: '2026-11-24T15:00:00Z', at: '2026-11-24T14:05:00Z', from: 'talk' };
  const due = (p: Partial<Pledge>, state: 'up' | 'done' | 'later' = 'up', asked = false): Card =>
    ({ k: 'due', pledge: { ...base, ...p }, asked, state });

  it('says who promised whom, with the bulb, the promise at level 4, when it was said, and done or later', () => {
    expect(read(screen(due({})))).toEqual(row({
      title: [`${M}You promised Leo`, 4], mark: 'bulb', words: ['Send Leo the deck.', 4], under: ['└  said today at 14:05', 1],
      hint: 'tap: done  ·  swipe: later', pose: 'todo',
    }));
    expect(screen(due({})).words.pace).toBe(0);
  });

  it('names them by first name, or says it plainly with nobody named', () => {
    const title = (c: Card) => screen(c).title.text;
    expect(title(due({ name: null }))).toBe(`${M}You promised`);
    expect(title(due({ mine: false, name: 'Alex Moore' }))).toBe(`${M}Alex promised you`);
    expect(title(due({ mine: false, name: null }))).toBe(`${M}Promised to you`);
    expect(title(due({ name: null }, 'up', true))).toBe(`${M}Remember`);
  });

  it('offers a nudge for a promise owed by someone the inbox has, with their network on the right', () => {
    const s = screen(due({ mine: false, name: 'Leo', person: leo }));
    expect(s.hint).toBe('tap: nudge Leo  ·  swipe: later');
    expect(s.right).toMatchObject({ text: 'WhatsApp', level: 1 });
    expect(screen(due({ mine: true, person: leo })).hint).toBe('tap: done  ·  swipe: later');
    expect(screen(due({ mine: false, name: null, person: leo })).hint).toBe('tap: nudge Leo  ·  swipe: later');
  });

  it('says where it was made: said, in your message, or in their message', () => {
    const under = (c: Card) => screen(c).under.text;
    expect(under(due({ from: 'sent', at: '2026-11-23T21:14:00Z' }))).toBe('└  in your message, yesterday at 21:14');
    expect(under(due({ from: 'message', mine: false, name: 'Alex Moore' }))).toBe("└  in Alex's message, today at 14:05");
    expect(under(due({ from: 'message', mine: false, name: null, person: leo }))).toBe("└  in Leo's message, today at 14:05");
    expect(under(due({ from: 'message', mine: false, name: null }))).toBe('└  in their message, today at 14:05');
    expect(under(due({ at: '' }))).toBe('');
  });

  it('says done or later at level 2 with no hint, and dims like any card when leaving', () => {
    for (const [state, word] of [['done', '└  done'], ['later', '└  later']] as const) {
      const s = screen(due({}, state));
      expect([s.under, s.hint]).toEqual([{ text: word, level: 2 }, '']);
    }
    const s = screen({ ...(due({}) as Extract<Card, { k: 'due' }>), leaving: true });
    expect([s.hint, s.words.level, s.leaving]).toEqual(['tap: keep it', 3, true]);
  });

  it('Fidget holds up the note, ticks it off, and rests when it waits', () => {
    expect(motionFor(due({}))).toEqual({ pose: 'todo', frames: [0, 1, 0, 1, 0], ms: 430, loop: false });
    expect(motionFor(due({}, 'done'))).toEqual({ pose: 'done', frames: [1, 2], ms: 330, loop: false });
    expect(motionFor(due({}, 'later'))).toEqual({ pose: 'todo', frames: [0], ms: 430, loop: false });
  });
});

describe('the lines under the corner mark', () => {
  it('end one way: what only the wearer may have done has no full stop, as a kept promise and a note heard have none', () => {
    for (const does of ['write', 'change', 'send', 'drop', 'stop'] as const) {
      const s = screen({ k: 'whose', id: 'q', heard: 'Go off the record.', does, under: { k: 'dark' } });
      expect(s.under.text, does).toMatch(/^└ {2}I only .+ for you$/u);
    }
    const kept = screen({ k: 'pledge', id: 'p', said: "I'll send Leo the photos.", text: 'Send Leo the photos.', due: null, asked: false, state: 'whole' });
    expect(kept.under.text).toBe("└  I'll keep it for you");
  });
});
