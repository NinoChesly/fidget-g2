// What the writer says of a promise, read and checked by code: the line, who, and a due time that must be a real time,
// today or later, and within a year. Every phrase the brief lists, and the traps, with a fixed clock.

import { describe, expect, it } from 'vitest';
import type { Pledge } from '@fidget/shared';
import { dueLine, dueOf, readPledge, sameSides, zoneIso } from '../src/engine/pledges';

const ZONE = 'Europe/Helsinki';
// Wednesday 25 November 2026, 14:05 in Helsinki (UTC+2).
const NOW = new Date('2026-11-25T12:05:00Z');

describe('the due time the writer gives, checked by code', () => {
  it('turns a wall time in the wearer\'s zone into an ISO time with its offset', () => {
    expect(dueOf('2026-11-27T09:00', NOW, ZONE)).toBe('2026-11-27T09:00:00+02:00');
    expect(dueOf('2026-11-25T18:00', NOW, ZONE)).toBe('2026-11-25T18:00:00+02:00');
    expect(dueOf('2026-11-25 15:05', NOW, ZONE)).toBe('2026-11-25T15:05:00+02:00');
    // Summer time in the zone has its own offset.
    expect(dueOf('2027-06-01T09:00', NOW, ZONE)).toBe('2027-06-01T09:00:00+03:00');
    expect(dueOf('2026-11-26T09:00', NOW, 'America/New_York')).toBe('2026-11-26T09:00:00-05:00');
    expect(dueOf('2026-11-26T09:00', NOW, 'UTC')).toBe('2026-11-26T09:00:00+00:00');
    // A zone the runtime does not know counts as UTC, as the judge's clock does.
    expect(dueOf('2026-11-26T09:00', NOW, 'Mars/Olympus')).toBe('2026-11-26T09:00:00+00:00');
  });

  it('is no time for none, for a time before today, or for one more than a year away', () => {
    expect(dueOf('none', NOW, ZONE)).toBeNull();
    expect(dueOf('None', NOW, ZONE)).toBeNull();
    expect(dueOf('2026-11-24T21:00', NOW, ZONE)).toBeNull();          // yesterday
    expect(dueOf('2025-11-27T09:00', NOW, ZONE)).toBeNull();          // a year off by one
    expect(dueOf('2027-11-27T09:00', NOW, ZONE)).toBeNull();          // over a year away
    expect(dueOf('2027-11-24T09:00', NOW, ZONE)).toBe('2027-11-24T09:00:00+02:00');
  });

  it('keeps a time earlier today: it is due now', () => {
    expect(dueOf('2026-11-25T09:00', NOW, ZONE)).toBe('2026-11-25T09:00:00+02:00');
  });

  it('refuses what is not a time at all', () => {
    for (const bad of ['Friday', 'tomorrow 9am', '2026-11-31T09:00', '2026-02-30T09:00', '2026-11-27T25:00', '2026-11-27T09:60', '2026-11-27', '27.11.2026 09:00', '']) {
      expect(dueOf(bad, NOW, ZONE)).toBe('bad');
    }
  });

  it('reads the times of the brief\'s phrases as the writer gives them, on a Wednesday at 14:05', () => {
    // "by Friday": a day with no hour is 09:00 that day.
    expect(dueOf('2026-11-27T09:00', NOW, ZONE)).toBe('2026-11-27T09:00:00+02:00');
    // "tonight", "this evening": 18:00; "this afternoon": 13:00, already past, so the writer moves it on.
    expect(dueOf('2026-11-25T18:00', NOW, ZONE)).toBe('2026-11-25T18:00:00+02:00');
    // "next week": Monday 09:00.
    expect(dueOf('2026-11-30T09:00', NOW, ZONE)).toBe('2026-11-30T09:00:00+02:00');
    // "in an hour".
    expect(dueOf('2026-11-25T15:05', NOW, ZONE)).toBe('2026-11-25T15:05:00+02:00');
    // A new year is no trap: "on 2 January".
    expect(dueOf('2027-01-02T09:00', NOW, ZONE)).toBe('2027-01-02T09:00:00+02:00');
  });

  it('writes an instant in a zone, the way the wire carries it', () => {
    expect(zoneIso(Date.parse('2026-11-25T12:05:00Z'), ZONE)).toBe('2026-11-25T14:05:00+02:00');
    expect(zoneIso(Date.parse('2026-11-25T12:05:00Z'), 'Asia/Kolkata')).toBe('2026-11-25T17:35:00+05:30');
  });
});

describe('reading the writer\'s four lines', () => {
  it('takes the promise, who, when, and whose it is', () => {
    expect(readPledge('Send Leo the deck by Friday.\nwho: Leo\ndue: 2026-11-27T09:00\nowed: them', NOW, ZONE))
      .toEqual({ text: 'Send Leo the deck by Friday.', who: 'Leo', due: '2026-11-27T09:00:00+02:00', owed: 'them' });
    expect(readPledge('Call mum tomorrow.\nwho: none\ndue: 2026-11-26T09:00\nowed: them\n', NOW, ZONE))
      .toEqual({ text: 'Call mum tomorrow.', who: null, due: '2026-11-26T09:00:00+02:00', owed: 'them' });
    expect(readPledge('  They pay you back.  \n\nWho: None\nDue: none\nOwed: Wearer.', NOW, ZONE)).toEqual({ text: 'They pay you back.', who: null, due: null, owed: 'wearer' });
    // The hidden lines in any order, a name with a full stop after it, a due time with seconds.
    expect(readPledge('Alex pays you back tomorrow.\nowed: wearer\ndue: 2026-11-26T09:00:00\nwho: Alex.', NOW, ZONE))
      .toEqual({ text: 'Alex pays you back tomorrow.', who: 'Alex', due: '2026-11-26T09:00:00+02:00', owed: 'wearer' });
  });

  it('keeps a promise whose time is in the past or too far, with no time', () => {
    expect(readPledge('Send Leo the deck.\nwho: Leo\ndue: 2026-11-20T09:00\nowed: them', NOW, ZONE)).toEqual({ text: 'Send Leo the deck.', who: 'Leo', due: null, owed: 'them' });
  });

  it('never drops a promise for its length: a long one is kept, and one longer than the wire takes is cut at a word', () => {
    const twenty = `Send Leo the deck, the photos from the wedding and the dinner, and both contracts by Friday at noon please.`;
    expect(twenty.split(' ').length).toBeGreaterThan(16);
    expect(readPledge(`${twenty}\nwho: Leo\ndue: none\nowed: them`, NOW, ZONE)).toEqual({ text: twenty, who: 'Leo', due: null, owed: 'them' });
    const long = readPledge(`${'Bring the boxes '.repeat(20)}to Leo.\nwho: Leo\ndue: none\nowed: them`, NOW, ZONE);
    expect(long).not.toBeNull();
    expect(long!.text.length).toBeLessThanOrEqual(200);
    expect(long!.text).toMatch(/^Bring the boxes Bring/);
    expect(long!.text.endsWith('…')).toBe(true);
    expect(long!.text).not.toMatch(/\s…$/);
  });

  it('reads the last four lines when the writer corrected itself before them: its working is never the promise', () => {
    // As the writer wrote them for a friend's promise with no name said: a first line in the wrong form, then the answer it means.
    const corrected = [
      'Bring your umbrella round tomorrow.', '', "Wait, it's someone else's promise to the wearer. Correct format:", '',
      'They bring your umbrella round tomorrow.', 'who: none', 'due: 2026-11-26T09:00', 'owed: wearer',
    ].join('\n');
    expect(readPledge(corrected, NOW, ZONE)).toEqual({ text: 'They bring your umbrella round tomorrow.', who: null, due: '2026-11-26T09:00:00+02:00', owed: 'wearer' });
    const named = 'Name uploads the party photos for you tonight... no name given. Starts with "They".\n\nThey upload the party photos for you tonight.\nwho: none\ndue: 2026-11-25T18:00\nowed: wearer';
    expect(readPledge(named, NOW, ZONE)).toMatchObject({ text: 'They upload the party photos for you tonight.', owed: 'wearer' });
    // A line before a whole answer, and two answers one after the other: the last one is the answer.
    expect(readPledge('Here it is:\nSend Leo the deck.\nwho: Leo\ndue: none\nowed: them', NOW, ZONE)).toMatchObject({ text: 'Send Leo the deck.', who: 'Leo' });
    expect(readPledge('Send the deck.\nwho: none\ndue: none\nowed: them\nSend Leo the deck.\nwho: Leo\ndue: none\nowed: them', NOW, ZONE)).toMatchObject({ text: 'Send Leo the deck.', who: 'Leo' });
  });

  it('still drops more than was asked when its last four lines are no whole answer', () => {
    for (const bad of [
      'Send Leo the deck.\nwho: Leo\ndue: none\nowed: them\nAnd something more.',                  // the answer, then more
      'Bring it round.\nWait, that is wrong.\nThey bring it round.\nwho: none\ndue: none',          // corrected, and whose it is missing
      'Bring it round.\nThey bring it round.\nwho: none\ndue: Friday\nowed: wearer',                 // corrected, with a time that is no time
      'One.\nTwo.\nThree.\nFour.\nFive.',
    ]) {
      expect(readPledge(bad, NOW, ZONE)).toBeNull();
    }
  });

  it('drops a reading that parses badly, and never guesses', () => {
    for (const bad of [
      '', 'Skip.', 'who: Leo\ndue: none\nowed: them',                       // no first line
      'Send Leo the deck.',                                                    // no hidden lines
      'Send Leo the deck.\nwho: Leo\nowed: them',                             // no due line
      'Send Leo the deck.\ndue: none\nowed: them',                            // no who line
      'Send Leo the deck.\nwho: Leo\ndue: none',                              // no line for whose it is
      'Send Leo the deck.\nwho: Leo\ndue: none\nowed: Leo',                  // whose it is, not as asked
      'Send Leo the deck.\nwho: Leo\ndue: none\nowed: them\nowed: wearer',  // twice
      'Send Leo the deck.\nwho: Leo\ndue: Friday\nowed: them',               // a due time that is not a time
      'Send Leo the deck.\nwho: Leo\ndue: none\nowed: them\nAnd something more.',   // more than was asked
      'Send Leo the deck.\nwho: Leo\nwho: Mia\ndue: none\nowed: them',
      'Send Leo the deck.\nwho: \ndue: none\nowed: them',
      `Send ${'L'.repeat(90)} the deck.\nwho: ${'L'.repeat(90)}\ndue: none\nowed: them`,
    ]) {
      expect(readPledge(bad, NOW, ZONE)).toBeNull();
    }
  });
});

const base: Pledge = { id: 'p1', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: null, due: null, at: '2026-11-25T14:00:00+02:00', from: 'talk' };

describe('no doubles: the same sides', () => {
  // Whether a promise says what an open one says is the judge's reading (keep.ts); code only holds whose way round it is and with whom.
  it('the same way round and the same person', () => {
    expect(sameSides({ ...base, id: 'p2', text: 'Send Leo the contract by Friday.' }, base)).toBe(true);
    expect(sameSides({ ...base, id: 'p2', name: 'leo' }, base)).toBe(true);
    const leo = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
    expect(sameSides({ ...base, id: 'p2', person: leo, name: 'Leo Salminen' }, { ...base, person: leo })).toBe(true);
  });

  it('another person, or the other way round, never', () => {
    expect(sameSides({ ...base, id: 'p2', name: 'Mia', text: 'Send Mia the deck by Friday.' }, base)).toBe(false);
    expect(sameSides({ ...base, id: 'p2', mine: false, text: 'Leo sends you the deck by Friday.' }, base)).toBe(false);
    expect(sameSides({ ...base, id: 'p2', name: null }, base)).toBe(false);
  });
});

describe('the home card\'s last line: what is due today or overdue', () => {
  const at = (due: string | null, text = base.text, id = base.id): Pledge => ({ ...base, id, text, due });
  it('names one, counts the rest, and leaves out what is not due today', () => {
    expect(dueLine([], NOW, ZONE)).toBeNull();
    expect(dueLine([at(null), at('2026-11-26T09:00:00+02:00')], NOW, ZONE)).toBeNull();
    expect(dueLine([at('2026-11-25T18:00:00+02:00', 'Call mum.')], NOW, ZONE)).toBe('Due today: Call mum.');
    expect(dueLine([at('2026-11-25T23:59:00+02:00', 'Call mum.')], NOW, ZONE)).toBe('Due today: Call mum.');
    // 09:00 is only when a promise with no hour is brought up: the home card never says it.
    expect(dueLine([at('2026-11-25T09:00:00+02:00', 'Leo pays you back.')], NOW, ZONE)).toBe('Due today: Leo pays you back.');
    expect(dueLine([
      at('2026-11-25T18:00:00+02:00', 'Call mum.', 'a'),
      at('2026-11-20T09:00:00+02:00', 'Send Leo the deck by Friday.', 'b'),     // overdue: it comes first
      at('2026-11-25T20:00:00+02:00', 'Alex pays you back tonight.', 'c'),
    ], NOW, ZONE)).toBe('Due today: Send Leo the deck by Friday, and 2 more.');
  });
});
