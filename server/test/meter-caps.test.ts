// The meter's caps for the hosted server: the writer's tokens by address and for the day, and what one writer's request spent;
// the key an address counts under, the Jev tokens by address, a day that is spent, and the sessions an address holds open. And
// the values the server's objects fall back on when a var is missing: the configured ones.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MeterCore, OUTPUT_WEIGHT, PLACE_LIFE_MS, addressKey, counted, onThisMachine } from '../src/meter';
import type { StreamLike } from '../src/writer/claude';

const CAPS = { opensPerMinute: 60, jevPerDay: 1_000, audioPerAddress: 600, audioPerDay: 1_000 };

/** A writer's stream that reports `input` tokens as its message starts, writes `words`, and reports `output` tokens as it ends. */
function spending(input: number, output: number, words: string[], fail?: Error): StreamLike {
  return {
    async *[Symbol.asyncIterator]() {
      const start = { type: 'message_start', message: { usage: { input_tokens: input, output_tokens: 1, cache_creation_input_tokens: null, cache_read_input_tokens: null } } };
      yield start;
      for (const text of words) yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
      if (fail) throw fail;
      const end = { type: 'message_delta', usage: { output_tokens: output } };
      yield end;
    },
    finalMessage: async () => ({ stop_reason: 'end_turn' }),
  };
}

async function readAll(stream: StreamLike, stopAfter = Infinity): Promise<string> {
  let text = '';
  let seen = 0;
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta') text += ev.delta?.text ?? '';
    if (++seen >= stopAfter) break;
  }
  return text;
}

describe('the writer\'s tokens on the sample inbox', () => {
  it('add up for each address and for the day, and stop at either cap', () => {
    const m = new MeterCore({ ...CAPS, claudePerDay: 1_000, claudePerAddress: 600 });
    expect(m.claude('1.2.3.4', 500, '2026-11-26')).toEqual({ allowed: true, total: 500 });
    expect(m.claude('1.2.3.4', 100, '2026-11-26')).toEqual({ allowed: true, total: 600 });
    expect(m.claude('1.2.3.4', 1, '2026-11-26')).toEqual({ allowed: false, total: 601 });
    // Another address has its own share, until the day's total runs out for everyone.
    expect(m.claude('5.6.7.8', 399, '2026-11-26')).toEqual({ allowed: true, total: 1_000 });
    expect(m.claude('9.9.9.9', 1, '2026-11-26')).toEqual({ allowed: false, total: 1_001 });
    // A new day starts both over; the day's total survives the object waking, the shares start over with it.
    expect(m.claude('1.2.3.4', 10, '2026-11-27')).toEqual({ allowed: true, total: 10 });
    m.restoreClaude('2026-11-28', 995);
    expect(m.claude('1.2.3.4', 10, '2026-11-28')).toEqual({ allowed: false, total: 1_005 });
  });

  it('are no cap at all when none is given', () => {
    const m = new MeterCore(CAPS);
    expect(m.claude('1.2.3.4', 1e12, '2026-11-26')).toEqual({ allowed: true, total: 1e12 });
  });
});

describe('what one writer\'s request spent', () => {
  it('is told once it is written out: its input, and its output five times over, as an output token is priced', async () => {
    const told: number[] = [];
    const text = await readAll(counted(spending(780, 40, ['Mia ', 'is waiting.']), (t) => told.push(t)));
    expect(text).toBe('Mia is waiting.');
    expect(OUTPUT_WEIGHT).toBe(5);
    expect(told).toEqual([780 + 5 * 40]);
  });

  it('is told when the reader stops early, with what had been reported by then', async () => {
    const told: number[] = [];
    await readAll(counted(spending(780, 40, ['Mia ', 'is waiting.']), (t) => told.push(t)), 2);
    expect(told).toEqual([780 + 5 * 1]);
  });

  it('is told when the request fails, and the failure still reaches the reader', async () => {
    const told: number[] = [];
    await expect(readAll(counted(spending(780, 40, ['Mia'], new Error('overloaded')), (t) => told.push(t)))).rejects.toThrow('overloaded');
    expect(told).toEqual([780 + 5 * 1]);
  });

  it('counts the cached input too, and a request that reported nothing spent nothing', async () => {
    const cached: StreamLike = {
      async *[Symbol.asyncIterator]() {
        const start = { type: 'message_start', message: { usage: { input_tokens: 100, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 1 } } };
        yield start;
        const end = { type: 'message_delta', usage: { input_tokens: 100, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 7 } };
        yield end;
      },
      finalMessage: async () => ({ stop_reason: 'end_turn' }),
    };
    const told: number[] = [];
    await readAll(counted(cached, (t) => told.push(t)));
    const silent: StreamLike = { async *[Symbol.asyncIterator]() { yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } }; }, finalMessage: async () => ({ stop_reason: 'end_turn' }) };
    await readAll(counted(silent, (t) => told.push(t)));
    expect(told).toEqual([420 + 5 * 7, 0]);
  });
});

describe('the key an address counts under', () => {
  it('is an IPv6 address\'s first 64 bits, however it is written', () => {
    const key = '2001:db8:1:2::/64';
    expect(addressKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe(key);
    expect(addressKey('2001:0DB8:0001:0002::1')).toBe(key);
    expect(addressKey('2001:db8:1:2::')).toBe(key);
    expect(addressKey('2001:db8:1:2:0:0:0:9')).toBe(key);
    expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(addressKey('fe80::1%en0')).toBe('fe80:0:0:0::/64');
    expect(addressKey('2001:db8:1:3::1')).not.toBe(key);
  });

  it('is an IPv4 address itself, also written inside IPv6, and anything else as it is', () => {
    expect(addressKey('203.0.113.7')).toBe('203.0.113.7');
    expect(addressKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(addressKey('local')).toBe('local');
    expect(addressKey('2001:db8::1::2')).toBe('2001:db8::1::2');
    expect(addressKey('1:2:3:4:5:6:7:8:9')).toBe('1:2:3:4:5:6:7:8:9');
  });
});

describe('the Jev tokens of the sample inbox', () => {
  it('give each address its share of the day, and stop at the share or the day\'s total', () => {
    const m = new MeterCore({ ...CAPS, jevPerDay: 1_000, jevPerAddress: 400 });
    expect(m.jev('203.0.113.7', 400, '2026-11-26')).toEqual({ allowed: true, total: 400 });
    expect(m.jev('203.0.113.7', 1, '2026-11-26')).toEqual({ allowed: false, total: 401 });
    // The address's share is spent; another's is not.
    expect(m.jev('198.51.100.2', 399, '2026-11-26')).toEqual({ allowed: true, total: 800 });
    expect(m.jev('192.0.2.9', 200, '2026-11-26')).toEqual({ allowed: true, total: 1_000 });
    expect(m.jev('192.0.2.10', 1, '2026-11-26')).toEqual({ allowed: false, total: 1_001 });
    // A new day starts both over.
    expect(m.jev('203.0.113.7', 400, '2026-11-27')).toEqual({ allowed: true, total: 400 });
  });

  it('count every address of one IPv6 /64 as one, and another /64 apart', () => {
    const m = new MeterCore({ ...CAPS, jevPerDay: 10_000, jevPerAddress: 400 });
    expect(m.jev('2001:db8:1:2::1', 300, '2026-11-26').allowed).toBe(true);
    expect(m.jev('2001:db8:1:2:ffff::9', 101, '2026-11-26').allowed).toBe(false);
    expect(m.jev('2001:db8:1:3::1', 400, '2026-11-26').allowed).toBe(true);
    expect(m.share('jev', '2001:db8:1:2::abcd')).toBe(401);
  });

  it('keep each address\'s share across the object waking, as storage held it', () => {
    const before = new MeterCore({ ...CAPS, jevPerDay: 10_000, jevPerAddress: 400 });
    before.jev('2001:db8:1:2::1', 350, '2026-11-26');
    const kept = { total: 350, key: addressKey('2001:db8:1:2::1'), share: before.share('jev', '2001:db8:1:2::1') };
    const after = new MeterCore({ ...CAPS, jevPerDay: 10_000, jevPerAddress: 400 });
    after.restore('2026-11-26', kept.total);
    after.restoreShare('jev', '2026-11-26', kept.key, kept.share);
    after.restoreShare('jev', '2026-11-25', '198.51.100.2', 399);   // another day's share is left out
    expect(after.jev('2001:db8:1:2::77', 51, '2026-11-26')).toEqual({ allowed: false, total: 401 });
    expect(after.jev('198.51.100.2', 2, '2026-11-26')).toEqual({ allowed: true, total: 403 });
  });
});

describe('a session from this machine (wrangler dev)', () => {
  it('is 127.0.0.1, or no address at all, and nothing else', () => {
    for (const a of ['127.0.0.1', '127.1.2.3', '::1', '::ffff:127.0.0.1', 'local', ' LOCAL ']) expect(onThisMachine(a)).toBe(true);
    for (const a of ['203.0.113.7', '128.0.0.1', '10.0.0.1', '2001:db8::1', '::2', '1127.0.0.1']) expect(onThisMachine(a)).toBe(false);
  });

  it('counts toward the day\'s totals only: the only address there, it takes no share of a day', () => {
    const m = new MeterCore({ ...CAPS, jevPerDay: 1_000, jevPerAddress: 100, audioPerAddress: 10, audioPerDay: 1_000, claudePerDay: 1_000, claudePerAddress: 100 });
    expect(m.jev('127.0.0.1', 900, '2026-11-26')).toEqual({ allowed: true, total: 900 });
    expect(m.claude('local', 900, '2026-11-26')).toEqual({ allowed: true, total: 900 });
    expect(m.audio('::1', 900, '2026-11-26')).toEqual({ allowed: true, total: 900 });
    expect(m.share('jev', '127.0.0.1')).toBe(0);
    expect(m.spent('127.0.0.1', '2026-11-26')).toBe(false);
    expect(m.jev('127.0.0.1', 101, '2026-11-26')).toEqual({ allowed: false, total: 1_001 });
    expect(m.spent('127.0.0.1', '2026-11-26')).toBe(true);
  });

  it('still holds its places and its opens a minute', () => {
    const m = new MeterCore({ ...CAPS, sessionsPerAddress: 1 });
    expect(m.open('127.0.0.1', 0, 'a')).toBe(true);
    expect(m.open('127.0.0.1', 1, 'b')).toBe(false);
  });
});

describe('the other caps by address', () => {
  it('count an IPv6 /64 as one address for opening sessions and for audio', () => {
    const m = new MeterCore({ ...CAPS, opensPerMinute: 3, audioPerAddress: 100, audioPerDay: 10_000 });
    for (let i = 1; i <= 3; i += 1) expect(m.open(`2001:db8:1:2::${i}`, 1_000 + i)).toBe(true);
    expect(m.open('2001:db8:1:2::99', 2_000)).toBe(false);
    expect(m.open('2001:db8:1:3::1', 2_000)).toBe(true);
    expect(m.audio('2001:db8:1:2::1', 60, '2026-11-26').allowed).toBe(true);
    expect(m.audio('2001:db8:1:2::2', 41, '2026-11-26').allowed).toBe(false);
  });
});

describe('a spent day', () => {
  const caps = { ...CAPS, jevPerDay: 1_000, jevPerAddress: 400, audioPerAddress: 100, audioPerDay: 1_000, claudePerDay: 1_000, claudePerAddress: 400 };

  it('is any of the address\'s shares at its cap, for that address only, and only that day', () => {
    for (const spend of ['jev', 'audio', 'claude'] as const) {
      const m = new MeterCore(caps);
      const share = spend === 'audio' ? 100 : 400;
      m.add(spend, '2001:db8:1:2::1', share - 1, '2026-11-26');
      expect(m.spent('2001:db8:1:2::9', '2026-11-26')).toBe(false);
      m.add(spend, '2001:db8:1:2::1', 1, '2026-11-26');
      expect(m.spent('2001:db8:1:2::9', '2026-11-26')).toBe(true);
      expect(m.spent('2001:db8:1:3::1', '2026-11-26')).toBe(false);
      expect(m.spent('2001:db8:1:2::9', '2026-11-27')).toBe(false);
    }
  });

  it('is any of the day\'s totals at its cap, for everyone', () => {
    const m = new MeterCore(caps);
    m.restoreClaude('2026-11-26', 1_000);
    expect(m.spent('203.0.113.7', '2026-11-26')).toBe(true);
    expect(m.spent('203.0.113.7', '2026-11-27')).toBe(false);
    const n = new MeterCore(caps);
    for (const address of ['192.0.2.1', '192.0.2.2', '192.0.2.3']) n.jev(address, 333, '2026-11-26');
    expect(n.spent('192.0.2.4', '2026-11-26')).toBe(false);
    n.jev('192.0.2.4', 1, '2026-11-26');
    expect(n.spent('192.0.2.5', '2026-11-26')).toBe(true);
  });
});

describe('the sessions an address holds open', () => {
  const caps = { ...CAPS, sessionsPerAddress: 6 };

  it('are six at most: the seventh is refused until one closes, and a refused open holds no place', () => {
    const m = new MeterCore(caps);
    for (let i = 1; i <= 6; i += 1) expect(m.open('203.0.113.7', 1_000 * i, `s${i}`)).toBe(true);
    expect(m.open('203.0.113.7', 7_000, 's7')).toBe(false);
    expect(m.open('198.51.100.2', 7_000, 'other')).toBe(true);
    m.closed('s7');   // it never held a place: nothing changes
    expect(m.open('203.0.113.7', 8_000, 's8')).toBe(false);
    m.closed('s3');
    m.closed('s3');
    expect(m.open('203.0.113.7', 9_000, 's9')).toBe(true);
    expect(m.open('203.0.113.7', 10_000, 's10')).toBe(false);
  });

  it('count an IPv6 /64 as one address', () => {
    const m = new MeterCore({ ...CAPS, sessionsPerAddress: 2 });
    expect(m.open('2001:db8:1:2::1', 1, 'a')).toBe(true);
    expect(m.open('2001:db8:1:2::2', 2, 'b')).toBe(true);
    expect(m.open('2001:db8:1:2::3', 3, 'c')).toBe(false);
    expect(m.open('2001:db8:1:3::1', 4, 'd')).toBe(true);
  });

  it('let the bench play four scenes at a time from one address, each closing as the next opens', () => {
    const m = new MeterCore({ ...caps, opensPerMinute: 1_000 });
    const open: string[] = [];
    for (let scene = 0; scene < 4; scene += 1) {
      expect(m.open('127.0.0.1', scene, `scene${scene}`)).toBe(true);
      open.push(`scene${scene}`);
    }
    for (let scene = 4; scene < 200; scene += 1) {
      // the next scene's socket may open a moment before the last one's close reaches the meter
      expect(m.open('127.0.0.1', scene * 1_000, `scene${scene}`)).toBe(true);
      m.closed(open.shift()!);
      open.push(`scene${scene}`);
    }
  });

  it('let go of a place whose close never came once it is three hours old', () => {
    const m = new MeterCore({ ...CAPS, sessionsPerAddress: 1 });
    expect(m.open('203.0.113.7', 0, 'lost')).toBe(true);
    expect(m.open('203.0.113.7', PLACE_LIFE_MS, 'next')).toBe(false);
    expect(m.open('203.0.113.7', PLACE_LIFE_MS + 1, 'next')).toBe(true);
  });

  it('still count against opens a minute, and an open with no ticket holds no place', () => {
    const m = new MeterCore({ ...CAPS, opensPerMinute: 2, sessionsPerAddress: 6 });
    expect(m.open('203.0.113.7', 0, 'a')).toBe(true);
    expect(m.open('203.0.113.7', 1, 'b')).toBe(true);
    expect(m.open('203.0.113.7', 2, 'c')).toBe(false);
    m.closed('a');
    expect(m.open('203.0.113.7', 60_001, 'd')).toBe(true);
    const n = new MeterCore({ ...CAPS, sessionsPerAddress: 1 });
    expect(n.open('203.0.113.7', 0)).toBe(true);
    expect(n.open('203.0.113.7', 1)).toBe(true);
  });
});

describe('a var the server is not given', () => {
  it('falls back on the value wrangler.jsonc configures, in every object that reads one', () => {
    const server = join(import.meta.dirname, '..');
    // wrangler.jsonc holds whole-line comments only
    const config = JSON.parse(readFileSync(join(server, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> };
    const fallbacks = ['src/session-do.ts', 'src/meter-do.ts'].flatMap((file) =>
      [...readFileSync(join(server, file), 'utf8').matchAll(/numberVar\(env\.([A-Z_]+), ([\d_.]+)\)/g)].map((m) => ({ file, name: m[1], fallback: Number(m[2].replaceAll('_', '')) })));
    expect(fallbacks.length).toBeGreaterThanOrEqual(14);
    for (const f of fallbacks) expect({ ...f, configured: Number(config.vars[f.name]) }).toEqual({ ...f, configured: f.fallback });
    expect(fallbacks.find((f) => f.name === 'CALL_BUDGET')?.fallback).toBe(9000);
    expect(fallbacks.find((f) => f.name === 'STT_SILENCE_SECS')?.fallback).toBe(0.3);
  });
});
