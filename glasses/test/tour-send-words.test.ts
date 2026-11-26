// How the tour says a waiting message is sent: by a tap or by the wearer telling him to, on its first screen as on the
// card above it and on the screens after it.
import { describe, expect, it } from 'vitest';
import { screenFor } from '../src/screens';
import { CORNER, PHONE } from '../src/tour-copy';
import { sampleCard } from '../src/tour-lens';

const NOW = new Date('2026-11-25T12:00:00').getTime();
const AT = { now: new Date(NOW), zone: 'UTC', listen: 'always' as const, record: false };

describe('how the tour says a message is sent', () => {
  it('its first screen names the tap and telling him, in the words of the hint on the card above it', () => {
    const hint = screenFor(sampleCard('P1', NOW, 'always'), AT).hint;
    const send = hint.split('  ·  ')[0];
    expect(send).toBe('tap or tell me to send');
    expect(PHONE.P1).toEqual({ line: 'Say it, and I write it. You tap or tell me to send.', action: 'Next' });
    expect(PHONE.P1.line).toContain(send);
  });

  it('agrees with the lines that teach it later: the whisper screen\'s quiet line, and the second send on the phone and on the lens', () => {
    const lines = [PHONE.P1.line, PHONE.P3.quiet ?? '', PHONE.G8b.line, CORNER.same.join(' ')];
    for (const line of lines) {
      expect(line, line).toMatch(/\btap\b/i);
      expect(line, line).toMatch(/tell me|say so/i);
    }
  });
});
