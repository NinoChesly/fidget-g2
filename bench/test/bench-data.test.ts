import { describe, expect, it } from 'vitest';
import { afternoonZone, clockIn, report, zoneOf } from '../conversation.ts';

const EM_DASH = String.fromCharCode(0x2014);

describe('the wearer\'s zone of a run', () => {
  it('is, by default, one where the clock reads mid-afternoon at any hour of the day', () => {
    for (let h = 0; h < 24; h += 1) {
      for (const minute of [0, 59]) {
        const now = new Date(Date.UTC(2026, 10, 25, h, minute));
        const zone = afternoonZone(now);
        const clock = clockIn(now, zone)!;
        expect(zone, `${h}:${minute}`).toMatch(/^Etc\/GMT[+-]\d{1,2}$/);
        expect(['14', '15'], `${h}:${minute} in ${zone}`).toContain(clock.slice(0, 2));
        expect(clock.slice(3), zone).toBe(String(minute).padStart(2, '0'));
        if (h !== 0) expect(clock.slice(0, 2), `${h}:${minute}`).toBe('15');   // 14 only where no Etc zone is far enough ahead
      }
    }
    expect(afternoonZone(new Date('2026-11-25T22:17:00Z'))).toBe('Etc/GMT+7');
    expect(afternoonZone(new Date('2026-11-25T15:30:00Z'))).toBe('Etc/GMT+0');
    expect(afternoonZone(new Date('2026-11-25T03:00:00Z'))).toBe('Etc/GMT-12');
  });

  it('is the one given when the runtime knows it, and a zone it does not know is refused', () => {
    const now = new Date('2026-11-25T22:17:00Z');
    expect(zoneOf(undefined, now)).toBe('Etc/GMT+7');
    expect(zoneOf('Europe/Helsinki', now)).toBe('Europe/Helsinki');
    expect(zoneOf('UTC', now)).toBe('UTC');
    expect(() => zoneOf('Mars/Olympus_Mons', now)).toThrow(/--zone/);
    expect(() => zoneOf('', now)).toThrow(/--zone/);
  });

  it('is printed in the report with the clock there when the run ended, and left out when the run gave none', () => {
    const text = report([], { url: 'ws://x', at: '2026-11-25T22:17:00.000Z', quietMs: 5000, zone: 'Etc/GMT+7' });
    expect(text).toContain("The wearer's zone was Etc/GMT+7, where the clock read 15:17 when the run ended.");
    expect(text).not.toContain(EM_DASH);
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000, zone: 'UTC' })).toContain("The wearer's zone was UTC. ");
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000 })).not.toContain('zone');
  });
});
