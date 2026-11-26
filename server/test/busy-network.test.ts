// Many people behind one network (an office, a venue, a mobile carrier): how many sessions one address may hold, and how a
// session past that is refused: its socket is taken, told the network is busy, and closed. Fakes only. No network.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { MeterCore } from '../src/meter';
import { refuseBusy } from '../src/busy';

const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..');
const vars = (JSON.parse(readFileSync(join(SERVER, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> }).vars;

describe('the sessions one address may hold open', () => {
  it('are forty, as the server is set: a room of judges behind one network all get in, the forty-first is refused', () => {
    expect(vars.OPEN_SESSIONS_PER_ADDRESS).toBe('40');
    const m = new MeterCore({ opensPerMinute: Infinity, jevPerDay: Infinity, audioPerAddress: Infinity, audioPerDay: Infinity, sessionsPerAddress: Number(vars.OPEN_SESSIONS_PER_ADDRESS) });
    const opened = Array.from({ length: 41 }, (_, i) => m.open('203.0.113.7', 1_000 + i, `judge-${i + 1}`));
    expect(opened.slice(0, 40).every((x) => x)).toBe(true);
    expect(opened[40]).toBe(false);
  });
});

describe('a session refused because the address holds too many', () => {
  it('is a socket taken, told the network is busy, and closed: the app can read that, which it cannot of a refused upgrade', () => {
    const log: string[] = [];
    refuseBusy({
      accept: () => log.push('accept'),
      send: (data: string) => log.push(`send ${data}`),
      close: (code?: number) => log.push(`close ${code}`),
    });
    expect(log).toEqual(['accept', `send ${JSON.stringify({ t: 'error', kind: 'busy' } satisfies ServerEvent)}`, 'close 1000']);
  });
});
