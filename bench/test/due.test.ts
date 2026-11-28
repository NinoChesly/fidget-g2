import { describe, expect, it } from 'vitest';
import { dueAt, rightToTheHour } from '../due.ts';

const ZONE = 'Europe/Helsinki';
// Wednesday 25 November 2026, 14:05 in Helsinki.
const SAID = Date.parse('2026-11-25T12:05:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('when a spoken time falls', () => {
  it('reads the brief\'s phrases and the traps, on a Wednesday at 14:05', () => {
    expect(iso(dueAt({ days: 1, hour: 9 }, SAID, ZONE))).toBe('2026-11-26T07:00:00.000Z');          // tomorrow
    expect(iso(dueAt({ today: 18 }, SAID, ZONE))).toBe('2026-11-25T16:00:00.000Z');                  // tonight
    expect(iso(dueAt({ today: 13 }, SAID, ZONE))).toBe('2026-11-25T13:05:00.000Z');                  // this afternoon, past: in an hour
    expect(iso(dueAt({ inMinutes: 60 }, SAID, ZONE))).toBe('2026-11-25T13:05:00.000Z');
    expect(iso(dueAt({ weekday: 5, hour: 9 }, SAID, ZONE))).toBe('2026-11-27T07:00:00.000Z');        // by Friday
    expect(iso(dueAt({ weekday: 3, hour: 9 }, SAID, ZONE))).toBe('2026-11-25T13:05:00.000Z');        // a weekday that is today, its morning past: in an hour
    expect(iso(dueAt({ weekday: 5, hour: 9, next: true }, SAID, ZONE))).toBe('2026-12-04T07:00:00.000Z');   // next Friday
    expect(iso(dueAt({ weekday: 1, hour: 9, next: true }, SAID, ZONE))).toBe('2026-11-30T07:00:00.000Z');   // next week
    expect(iso(dueAt({ clock: 8 }, SAID, ZONE))).toBe('2026-11-25T18:00:00.000Z');                   // at 8: the evening
    expect(iso(dueAt({ clock: 2 }, SAID, ZONE))).toBe('2026-11-26T00:00:00.000Z');                   // at 2: 02:00 tomorrow
    const sunday = Date.parse('2026-11-29T10:00:00Z');
    expect(iso(dueAt({ weekday: 5, hour: 9, next: true }, sunday, ZONE))).toBe('2026-12-04T07:00:00.000Z');
  });

  it('is right to the hour, and none only for none', () => {
    expect(rightToTheHour('2026-11-27T09:00:00+02:00', { weekday: 5, hour: 9 }, SAID, ZONE)).toBe(true);
    expect(rightToTheHour('2026-11-27T09:59:00+02:00', { weekday: 5, hour: 9 }, SAID, ZONE)).toBe(true);
    expect(rightToTheHour('2026-11-27T10:00:00+02:00', { weekday: 5, hour: 9 }, SAID, ZONE)).toBe(false);
    expect(rightToTheHour(null, null, SAID, ZONE)).toBe(true);
    expect(rightToTheHour(null, { days: 1, hour: 9 }, SAID, ZONE)).toBe(false);
    expect(rightToTheHour('2026-11-26T09:00:00+02:00', null, SAID, ZONE)).toBe(false);
  });
});
