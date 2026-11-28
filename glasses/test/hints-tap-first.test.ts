// A hint says what the tap does first, then the swipes: on the home card, Today, an answer with a message to open, and off
// the record, as on every other card. Each fits the hint's box by the lens's own measure.
import { describe, expect, it } from 'vitest';
import type { Person, Source } from '@fidget/shared';
import { pretextMeasure } from '../src/renderer';
import { screenFor, type At } from '../src/screens';
import type { Card, TrailEntry } from '../src/types';

const AT: At = { now: new Date('2026-11-25T15:00:00Z'), zone: 'UTC', listen: 'always', record: false };
const HINT_CUT = 356;   // the hint's box, 8 px in: it ends short of Fidget's corner at x 376
const sophia: Person = { name: 'Sophia Lind', network: 'slack', chat: 'c2', others: 0 };
const said: Source = {
  from: 'Sophia Lind', network: 'slack', at: '2026-11-24T21:14:00Z', text: 'By the station clock, at 17:40.', mine: false,
  thread: [{ from: 'Sophia Lind', mine: false, at: '2026-11-24T21:14:00Z', text: 'By the station clock, at 17:40.' }], hit: 0,
};
const entry: TrailEntry = { at: '2026-11-25T14:05:00Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram', text: "Sent to Mia: I'm ten minutes late.", kind: 'sent' };

describe('a hint says the tap first', () => {
  const home: Card = { k: 'home', text: 'Mia is waiting on you.', state: 'done' };
  const answer = (others: number): Card => ({ k: 'answer', person: { ...sophia, others }, text: 'By the station clock, at 17:40.', source: said });
  const cases: [string, Card, At, string][] = [
    ['the home card', home, AT, 'tap: close  ·  up: today'],
    ['the home card, hold to talk', home, { ...AT, listen: 'hold' }, 'tap: close  ·  up: today'],
    ['the home card, off the record', home, { ...AT, record: true }, 'tap: listen again  ·  up: today'],
    ['Today, in between', { k: 'today', entry, i: 2, n: 3 }, AT, 'tap: close  ·  up: older  ·  down: newer'],
    ['Today, the newest', { k: 'today', entry, i: 3, n: 3 }, AT, 'tap: close  ·  up: older  ·  down: back'],
    ['Today, the oldest', { k: 'today', entry, i: 1, n: 3 }, AT, 'tap: close  ·  down: newer'],
    ['Today, the only one', { k: 'today', entry, i: 1, n: 1 }, AT, 'tap: close  ·  down: back'],
    ['Today, empty', { k: 'today', entry: null, i: 0, n: 0 }, AT, 'tap: close'],
    ['an answer with a message to open', answer(0), AT, 'tap: the message'],
    ['an answer with another chat to go to', answer(1), AT, 'tap: the message  ·  up: another chat'],
    ['off the record', { k: 'offrecord' }, AT, 'tap: listen again'],
  ];

  it.each(cases)('%s', (_name, card, at, hint) => {
    const s = screenFor(card, at);
    expect(s.hint).toBe(hint);
    expect(s.hint.startsWith('tap: ')).toBe(true);
    expect(pretextMeasure.width(s.hint), hint).toBeLessThanOrEqual(HINT_CUT);
  });

  it('off the record says its tap in the hint alone: no sentence under "Not listening." says it again', () => {
    const s = screenFor({ k: 'offrecord' }, AT);
    expect([s.words.text, s.under.text, s.step.text]).toEqual(['Not listening.', '', '']);
  });
});
