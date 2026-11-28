// A day an answer names is checked as it is rightly said on the day its line was said: on a Saturday "tomorrow at six" is a
// right answer for Sunday at six, and on the Sunday "tonight at six" is. And a promise for a weekday that is today, said once
// the morning has passed, is due an hour from now, as a part of today that has passed is.

import { describe, expect, it } from 'vitest';
import { lineWrong } from '../conversation.ts';
import { dayWords, onTheDay } from '../days.ts';
import { dueAt, rightToTheHour } from '../due.ts';

const ZONE = 'Europe/Helsinki';
const WEDNESDAY = Date.parse('2026-11-25T12:05:00Z');   // 14:05 in Helsinki
const SATURDAY = Date.parse('2026-11-28T13:40:00Z');    // 15:40 in Helsinki
const SUNDAY = Date.parse('2026-11-29T13:40:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('a day an answer names, on the day its line was said', () => {
  it('takes the weekday\'s own name on any day, tomorrow on the day before it, and the words for today on the day itself', () => {
    expect(dayWords('sunday', WEDNESDAY, ZONE)).toEqual(['sunday']);
    expect(dayWords('sunday', SATURDAY, ZONE)).toEqual(['sunday', 'tomorrow']);
    expect(dayWords('Sunday', SUNDAY, ZONE)).toEqual(['Sunday', 'today', 'tonight', 'this morning', 'this afternoon', 'this evening']);
    expect(dayWords('monday', SUNDAY, ZONE)).toEqual(['monday', 'tomorrow']);   // the week turns
  });

  it('leaves every other word as it is: a day said as tomorrow or tonight in the expectation stays so', () => {
    for (const word of ['tomorrow', 'tonight', 'six', '16:42', 'headphones']) expect(dayWords(word, SATURDAY, ZONE)).toEqual([word]);
    expect(onTheDay([['sunday'], ['six', '6']], SATURDAY, ZONE)).toEqual([['sunday', 'tomorrow'], ['six', '6']]);
    expect(onTheDay([['game', 'night', 'leo', 'sunday']], WEDNESDAY, ZONE)).toEqual([['game', 'night', 'leo', 'sunday']]);
    expect(onTheDay([], SATURDAY, ZONE)).toEqual([]);
  });

  it('reads the day in the wearer\'s zone, not on the bench\'s clock', () => {
    // 13:40 UTC on Saturday is already Sunday, 03:40, fourteen hours east
    expect(dayWords('sunday', SATURDAY, 'Etc/GMT-14')).toEqual(['sunday', 'today', 'tonight', 'this morning', 'this afternoon', 'this evening']);
    expect(dayWords('sunday', SATURDAY, 'Etc/GMT+1')).toEqual(['sunday', 'tomorrow']);
  });

  it('is how an answer\'s words are checked: right on the day, still wrong on any other', () => {
    const line = { holds: [['sunday'], ['six', '6']] };
    expect(lineWrong(line, 'Tomorrow at six, at Leo\'s place.', null, SATURDAY, ZONE)).toBeNull();
    expect(lineWrong(line, 'Tonight at six, at Leo\'s place.', null, SUNDAY, ZONE)).toBeNull();
    expect(lineWrong(line, 'Sunday at six, at Leo\'s place.', null, WEDNESDAY, ZONE)).toBeNull();
    expect(lineWrong(line, 'Tomorrow at six, at Leo\'s place.', null, WEDNESDAY, ZONE)).toBe('missing sunday');
    expect(lineWrong(line, 'Tonight at six, at Leo\'s place.', null, SATURDAY, ZONE)).toBe('missing sunday/tomorrow');
  });
});

describe('a promise for a weekday that is today', () => {
  it('is due that morning while the morning is ahead, and an hour from now once it has passed', () => {
    const early = Date.parse('2026-11-28T05:10:00Z');   // Saturday 07:10 in Helsinki
    expect(iso(dueAt({ weekday: 6, hour: 9 }, early, ZONE))).toBe('2026-11-28T07:00:00.000Z');
    expect(iso(dueAt({ weekday: 6, hour: 9 }, SATURDAY, ZONE))).toBe('2026-11-28T14:40:00.000Z');
    expect(rightToTheHour('2026-11-28T16:40:00+02:00', { weekday: 6, hour: 9 }, SATURDAY, ZONE)).toBe(true);
    expect(rightToTheHour('2026-11-28T09:00:00+02:00', { weekday: 6, hour: 9 }, SATURDAY, ZONE)).toBe(false);
  });

  it('leaves every other weekday, and next week\'s, as they were', () => {
    expect(iso(dueAt({ weekday: 7, hour: 9 }, SATURDAY, ZONE))).toBe('2026-11-29T07:00:00.000Z');
    expect(iso(dueAt({ weekday: 5, hour: 9 }, SATURDAY, ZONE))).toBe('2026-12-04T07:00:00.000Z');
    expect(iso(dueAt({ weekday: 6, hour: 9, next: true }, SATURDAY, ZONE))).toBe('2026-12-05T07:00:00.000Z');
  });
});
