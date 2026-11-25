import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClock } from '../src/clock';
import { fakeClock } from './fake-clock';

describe('fakeClock', () => {
  it('runs callbacks in time order as time advances', () => {
    const clock = fakeClock();
    const ran: string[] = [];
    clock.after(100, () => ran.push('a'));
    clock.after(50, () => ran.push('b'));
    clock.advance(60);
    expect(ran).toEqual(['b']);
    clock.advance(40);
    expect(ran).toEqual(['b', 'a']);
  });

  it('never runs a cancelled callback', () => {
    const clock = fakeClock();
    const ran: string[] = [];
    const cancel = clock.after(50, () => ran.push('a'));
    cancel();
    clock.advance(100);
    expect(ran).toEqual([]);
  });

  it('starts at the given time and moves now() with advance', () => {
    const clock = fakeClock(1000);
    expect(clock.now()).toBe(1000);
    clock.advance(250);
    expect(clock.now()).toBe(1250);
  });
});

describe('createClock', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs a callback that is due when poke() is called, before its timer fires', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const clock = createClock();
    const ran: string[] = [];
    clock.after(100, () => ran.push('a'));
    clock.after(500, () => ran.push('b'));
    vi.setSystemTime(200);
    clock.poke();
    expect(ran).toEqual(['a']);
  });

  it('never runs a cancelled callback', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const clock = createClock();
    const ran: string[] = [];
    const cancel = clock.after(100, () => ran.push('a'));
    cancel();
    vi.advanceTimersByTime(200);
    clock.poke();
    expect(ran).toEqual([]);
  });

  it('moves on when a script moves it, and runs at once what that makes due', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const clock = createClock();
    const ran: string[] = [];
    clock.after(3_600_000, () => ran.push('an hour'));
    clock.after(7_200_000, () => ran.push('two hours'));
    clock.shift(3_600_000);
    expect(clock.now()).toBe(3_600_000);
    expect(ran).toEqual(['an hour']);
    vi.advanceTimersByTime(3_600_000);
    expect(ran).toEqual(['an hour', 'two hours']);
    expect(clock.now()).toBe(7_200_000);
  });

  it('a late wake-up runs everything that is due, in time order', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const clock = createClock();
    const ran: string[] = [];
    clock.after(300, () => ran.push('c'));
    clock.after(100, () => ran.push('a'));
    clock.after(200, () => ran.push('b'));
    vi.setSystemTime(400);
    vi.advanceTimersByTime(100);
    expect(ran).toEqual(['a', 'b', 'c']);
  });
});
