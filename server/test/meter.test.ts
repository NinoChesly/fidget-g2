import { describe, expect, it } from 'vitest';
import { MeterCore, guardedCap } from '../src/meter';

describe('MeterCore', () => {
  it('lets an address open 60 sessions a minute and refuses the 61st', () => {
    const m = new MeterCore({ opensPerMinute: 60, jevPerDay: 100, audioPerAddress: 600, audioPerDay: 1000 });
    for (let i = 0; i < 60; i += 1) expect(m.open('1.2.3.4', 1000 + i)).toBe(true);
    expect(m.open('1.2.3.4', 2000)).toBe(false);
    expect(m.open('5.6.7.8', 2000)).toBe(true);
    expect(m.open('1.2.3.4', 62_000)).toBe(true);
  });

  it('adds up Jev tokens for the day and stops at the cap', () => {
    const m = new MeterCore({ opensPerMinute: 60, jevPerDay: 100, audioPerAddress: 600, audioPerDay: 1000 });
    expect(m.jev('1.2.3.4', 60, '2026-11-25')).toEqual({ allowed: true, total: 60 });
    expect(m.jev('1.2.3.4', 60, '2026-11-25')).toEqual({ allowed: false, total: 120 });
    expect(m.jev('1.2.3.4', 10, '2026-11-26')).toEqual({ allowed: true, total: 10 });
    m.restore('2026-11-27', 95);
    expect(m.jev('1.2.3.4', 10, '2026-11-27')).toEqual({ allowed: false, total: 105 });
  });

  it('adds up the sample inbox\'s seconds of audio for each address and for the day, and stops at either cap', () => {
    const m = new MeterCore({ opensPerMinute: 60, jevPerDay: 100, audioPerAddress: 600, audioPerDay: 1000 });
    expect(m.audio('1.2.3.4', 540, '2026-11-25')).toEqual({ allowed: true, total: 540 });
    expect(m.audio('1.2.3.4', 60, '2026-11-25')).toEqual({ allowed: true, total: 600 });
    expect(m.audio('1.2.3.4', 60, '2026-11-25')).toEqual({ allowed: false, total: 660 });
    // Another address has its own share, until the day's total runs out for everyone.
    expect(m.audio('5.6.7.8', 300, '2026-11-25')).toEqual({ allowed: true, total: 960 });
    expect(m.audio('9.9.9.9', 60, '2026-11-25')).toEqual({ allowed: false, total: 1020 });
    // A new day starts both over.
    expect(m.audio('1.2.3.4', 60, '2026-11-26')).toEqual({ allowed: true, total: 60 });
    m.restoreAudio('2026-11-27', 990);
    expect(m.audio('5.6.7.8', 60, '2026-11-27')).toEqual({ allowed: false, total: 1050 });
  });

  it('reads a failing meter as allowed twice, then as refused', async () => {
    let fail = true;
    const cap = guardedCap(async () => { if (fail) throw new Error('meter down'); return true; });
    expect([await cap(1), await cap(1), await cap(1)]).toEqual([true, true, false]);
    fail = false;
    expect(await cap(1)).toBe(true);
    fail = true;
    expect(await cap(1)).toBe(true);   // the count starts over after an answer
  });
});
