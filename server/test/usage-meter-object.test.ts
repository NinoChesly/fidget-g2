// The meter object's storage, on a real SQLite: with USAGE unset it holds the three daily tables and nothing else, whatever
// it is told; with USAGE "1" it also holds the running totals, which go on across the object waking and across days, while
// the daily caps count as they do without it. And the Worker's GET /usage: the totals on such a server, a plain 404 on any other.

import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(readonly ctx: unknown, readonly env: unknown) {}
  },
}));
vi.mock('../src/session-do', () => ({ SessionDO: class {} }));
vi.mock('../src/memory/memory-do', () => ({ MemoryDO: class {} }));
vi.mock('../src/embedder-do', () => ({ Embedder: class {} }));

import type { Env } from '../src/env';
import { MeterDO } from '../src/meter-do';
import worker from '../src/worker';

const CAPS = { CLAUDE_SAMPLE_TOKENS_PER_DAY: '1000', CLAUDE_SAMPLE_TOKENS_PER_ADDRESS: '5000', JEV_SAMPLE_TOKENS_PER_DAY: '5000', JEV_SAMPLE_TOKENS_PER_ADDRESS: '5000' };
const USE = { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 };

/** A meter object's storage on a SQLite in memory, with what it holds: every table, and every row of each. */
function storage() {
  const db = new DatabaseSync(':memory:');
  const ctx = { storage: { sql: { exec: (query: string, ...bindings: (string | number)[]) => { const rows = db.prepare(query).all(...bindings); return { toArray: () => rows }; } } } };
  const tables = (): string[] => (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((t) => t.name);
  const holds = (): Record<string, unknown[]> => Object.fromEntries(tables().map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all().map((row) => ({ ...row }))]));
  return { ctx, holds };
}

const meterOn = (s: ReturnType<typeof storage>, vars: Record<string, string>): MeterDO => new MeterDO(s.ctx as unknown as DurableObjectState, { ...CAPS, ...vars } as unknown as Env);

/** A day of a meter's work: the caps asked as sessions ask them, and the usage told as a server that keeps it is told. */
function work(meter: MeterDO): boolean[] {
  const allowed = [meter.jev('203.0.113.7', 1_200), meter.claude('203.0.113.7', 980), meter.audio('203.0.113.7', 12)];
  meter.usedJev(1_200);
  meter.usedWriter('fast', USE);
  meter.usedWriter('standard', { input: 500, output: 25, cacheRead: 5, cacheWrite: 1 });
  allowed.push(meter.claude('203.0.113.7', 30));   // past the day's 1,000
  return allowed;
}

afterEach(() => { vi.useRealTimers(); });

describe('the meter object with USAGE unset', () => {
  it('stores the day\'s three totals and nothing else, also when it is told of usage', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T10:00:00Z'));
    const s = storage();
    const meter = meterOn(s, {});
    expect(work(meter)).toEqual([true, true, true, false]);
    expect(s.holds()).toEqual({
      audio: [{ day: '2026-11-28', total: 12 }],
      claude: [{ day: '2026-11-28', total: 1_010 }],
      jev: [{ day: '2026-11-28', total: 1_200 }],
    });
    expect(meter.usage()).toBeNull();
  });
});

describe('the meter object with USAGE "1"', () => {
  it('counts the daily caps the same, and keeps the running totals beside them', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T10:00:00Z'));
    const plain = storage();
    const kept = storage();
    const meter = meterOn(kept, { USAGE: '1' });
    expect(work(meter)).toEqual(work(meterOn(plain, {})));
    const { usage, ...daily } = kept.holds();
    expect(daily).toEqual(plain.holds());
    expect(usage).toEqual([
      { name: 'jev.calls', total: 1 }, { name: 'jev.tokens', total: 1_200 },
      { name: 'writer.fast.cacheRead', total: 60 }, { name: 'writer.fast.cacheWrite', total: 20 }, { name: 'writer.fast.input', total: 700 },
      { name: 'writer.fast.output', total: 40 }, { name: 'writer.fast.requests', total: 1 },
      { name: 'writer.standard.cacheRead', total: 5 }, { name: 'writer.standard.cacheWrite', total: 1 }, { name: 'writer.standard.input', total: 500 },
      { name: 'writer.standard.output', total: 25 }, { name: 'writer.standard.requests', total: 1 },
    ]);
    expect(meter.usage()).toEqual({
      jev: { calls: 1, tokens: 1_200 },
      writer: { standard: { requests: 1, input: 500, output: 25, cacheRead: 5, cacheWrite: 1 }, fast: { requests: 1, input: 700, output: 40, cacheRead: 60, cacheWrite: 20 } },
    });
  });

  it('goes on from its totals when the object wakes, and across midnight UTC, where the daily caps start over', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T23:59:00Z'));
    const s = storage();
    const first = meterOn(s, { USAGE: '1' });
    first.usedJev(1_200);
    first.usedWriter('fast', USE);
    expect(first.claude('203.0.113.7', 990)).toBe(true);
    vi.setSystemTime(new Date('2026-11-29T00:01:00Z'));
    const woken = meterOn(s, { USAGE: '1' });
    woken.usedJev(800);
    woken.usedWriter('fast', USE);
    expect(woken.claude('203.0.113.7', 20)).toBe(true);   // a new day's cap
    expect(woken.usage()).toEqual({
      jev: { calls: 2, tokens: 2_000 },
      writer: { standard: { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, fast: { requests: 2, input: 1_400, output: 80, cacheRead: 120, cacheWrite: 40 } },
    });
    // A server started later without the var keeps what was stored, adds nothing to it and gives none of it.
    const off = meterOn(s, {});
    off.usedJev(500);
    expect(off.usage()).toBeNull();
    expect(meterOn(s, { USAGE: '1' }).usage()?.jev).toEqual({ calls: 2, tokens: 2_000 });
  });
});

describe('GET /usage', () => {
  /** The Worker's env over one meter object, with the names the Worker asked its namespace for. */
  function envOf(vars: Record<string, string>) {
    const asked: string[] = [];
    const meter = meterOn(storage(), vars);
    const env = { ...vars, METER: { getByName: (name: string) => { asked.push(name); return meter; } } } as unknown as Env;
    return { env, meter, asked };
  }
  const get = (env: Env, path: string, method = 'GET') => worker.fetch(new Request(`https://fidget.test${path}`, { method }) as never, env);

  it('answers the totals on a server started with USAGE "1"', async () => {
    const { env, meter, asked } = envOf({ USAGE: '1' });
    meter.usedJev(1_200);
    meter.usedWriter('fast', USE);
    const res = await get(env, '/usage');
    expect(res.status).toBe(200);
    expect(asked).toEqual(['meter']);
    expect(await res.json()).toEqual({
      jev: { calls: 1, tokens: 1_200 },
      writer: { standard: { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, fast: { requests: 1, input: 700, output: 40, cacheRead: 60, cacheWrite: 20 } },
    });
  });

  it('is a plain 404 on any other server, as any path it does not know, and the meter is never asked', async () => {
    for (const vars of [{}, { USAGE: '0' }, { USAGE: 'true' }] as Record<string, string>[]) {
      const { env, asked } = envOf(vars);
      const res = await get(env, '/usage');
      const unknown = await get(env, '/nothing-here');
      expect(res.status).toBe(404);
      expect(await res.text()).toBe(await unknown.text());
      expect(asked).toEqual([]);
    }
  });

  it('is only a GET', async () => {
    const { env } = envOf({ USAGE: '1' });
    expect((await get(env, '/usage', 'POST')).status).toBe(404);
  });
});
