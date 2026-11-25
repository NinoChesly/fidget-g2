import { describe, expect, it } from 'vitest';
import { dueWhen, isoIn, laterFrom, nineTomorrow } from '../src/words';

// A Wednesday at noon in Helsinki (UTC+2 in winter, UTC+3 in summer).
const ZONE = 'Europe/Helsinki';
const NOON = new Date('2026-11-25T12:00:00+02:00');
const at = (iso: string) => Date.parse(iso);

describe('when a promise comes back, as he says it', () => {
  it('says in an hour for an hour from now, give or take a quarter', () => {
    expect(dueWhen('2026-11-25T13:00:00+02:00', NOON, ZONE)).toBe('in an hour');
    expect(dueWhen('2026-11-25T12:45:00+02:00', NOON, ZONE)).toBe('in an hour');
    expect(dueWhen('2026-11-25T13:15:00+02:00', NOON, ZONE)).toBe('in an hour');
  });

  it('says the hour for later today, before six in the evening', () => {
    expect(dueWhen('2026-11-25T15:00:00+02:00', NOON, ZONE)).toBe('at 15:00');
    expect(dueWhen('2026-11-25T12:20:00+02:00', NOON, ZONE)).toBe('at 12:20');
    expect(dueWhen('2026-11-25T17:59:00+02:00', NOON, ZONE)).toBe('at 17:59');
  });

  it('says tonight for today from 18:00', () => {
    expect(dueWhen('2026-11-25T18:00:00+02:00', NOON, ZONE)).toBe('tonight');
    expect(dueWhen('2026-11-25T23:30:00+02:00', NOON, ZONE)).toBe('tonight');
  });

  it('says tomorrow, the day within six days, and the date after that', () => {
    expect(dueWhen('2026-11-26T09:00:00+02:00', NOON, ZONE)).toBe('tomorrow');
    expect(dueWhen('2026-11-26T22:00:00+02:00', NOON, ZONE)).toBe('tomorrow');
    expect(dueWhen('2026-11-27T09:00:00+02:00', NOON, ZONE)).toBe('on Friday');
    expect(dueWhen('2026-12-01T09:00:00+02:00', NOON, ZONE)).toBe('on Tuesday');
    expect(dueWhen('2026-12-03T09:00:00+02:00', NOON, ZONE)).toBe('on 3 December');
    expect(dueWhen('2027-01-05T09:00:00+02:00', NOON, ZONE)).toBe('on 5 January 2027');
  });

  it('reads the day in the wearer zone, not in the zone the time was written in', () => {
    // 23:30 UTC on the 25th is already the 26th in Helsinki.
    expect(dueWhen('2026-11-25T23:30:00Z', NOON, ZONE)).toBe('tomorrow');
    expect(dueWhen('2026-11-25T16:00:00Z', NOON, ZONE)).toBe('tonight');
  });

  it('says when a promise that fell due was, as plainly', () => {
    expect(dueWhen('2026-11-25T09:00:00+02:00', NOON, ZONE)).toBe('at 09:00');
    expect(dueWhen('2026-11-24T09:00:00+02:00', NOON, ZONE)).toBe('yesterday');
    // further back a weekday would read as the coming one, so it is the date
    expect(dueWhen('2026-11-23T09:00:00+02:00', NOON, ZONE)).toBe('on 23 November');
    expect(dueWhen('2026-11-02T09:00:00+02:00', NOON, ZONE)).toBe('on 2 November');
    // an evening that has passed is a time, not 'tonight'
    expect(dueWhen('2026-11-25T18:00:00+02:00', new Date('2026-11-25T19:30:00+02:00'), ZONE)).toBe('at 18:00');
  });

  it('says nothing for a time it cannot read', () => {
    expect(dueWhen('', NOON, ZONE)).toBe('');
    expect(dueWhen('soon', NOON, ZONE)).toBe('');
  });
});

describe('times written for a promise, in the wearer zone with its offset', () => {
  it('writes a moment to the minute, with the offset of that day', () => {
    expect(isoIn(at('2026-11-25T10:00:30Z'), ZONE)).toBe('2026-11-25T12:00:00+02:00');
    expect(isoIn(at('2027-06-01T09:00:00Z'), ZONE)).toBe('2027-06-01T12:00:00+03:00');
    expect(isoIn(at('2026-11-25T10:00:00Z'), 'UTC')).toBe('2026-11-25T10:00:00+00:00');
    expect(isoIn(at('2026-11-25T10:00:00Z'), 'America/St_Johns')).toBe('2026-11-25T06:30:00-03:30');
  });

  it('puts later three hours on, or at 09:00 the next morning when that is in the night', () => {
    expect(laterFrom(at('2026-11-25T12:00:00+02:00'), ZONE)).toBe('2026-11-25T15:00:00+02:00');
    expect(laterFrom(at('2026-11-25T17:59:00+02:00'), ZONE)).toBe('2026-11-25T20:59:00+02:00');
    expect(laterFrom(at('2026-11-25T18:00:00+02:00'), ZONE)).toBe('2026-11-25T21:00:00+02:00');
    expect(laterFrom(at('2026-11-25T18:01:00+02:00'), ZONE)).toBe('2026-11-26T09:00:00+02:00');
    expect(laterFrom(at('2026-11-25T23:30:00+02:00'), ZONE)).toBe('2026-11-26T09:00:00+02:00');
    // after midnight, the next 09:00 is that same morning
    expect(laterFrom(at('2026-11-26T02:00:00+02:00'), ZONE)).toBe('2026-11-26T09:00:00+02:00');
    expect(laterFrom(at('2026-11-26T06:30:00+02:00'), ZONE)).toBe('2026-11-26T09:30:00+02:00');
  });

  it('puts 09:00 tomorrow on the next day, across a change of the clocks', () => {
    expect(nineTomorrow(at('2026-11-25T12:00:00+02:00'), ZONE)).toBe('2026-11-26T09:00:00+02:00');
    expect(nineTomorrow(at('2026-11-25T23:59:00+02:00'), ZONE)).toBe('2026-11-26T09:00:00+02:00');
    // Helsinki moves to summer time in the night to Sunday 28 March 2027.
    expect(nineTomorrow(at('2027-03-27T20:00:00+02:00'), ZONE)).toBe('2027-03-28T09:00:00+03:00');
  });
});
