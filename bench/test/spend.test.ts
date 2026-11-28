import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cost, ledgerText, ledgerTotal, openMeter, PRICES, reached, readLedger, readUsage, record, spendLine, spendOf, usage, usageUrl, type Get, type LedgerEntry, type Usage } from '../spend.ts';

const EM_DASH = String.fromCharCode(0x2014);
const none = { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const zero: Usage = { jev: { calls: 0, tokens: 0 }, writer: { standard: none, fast: none } };

/** A meter's totals: Jev's calls and tokens, and each speed's requests, input, output, cache read and cache write. */
function totals(jev: [number, number], standard: number[] = [0, 0, 0, 0, 0], fast: number[] = [0, 0, 0, 0, 0]): Usage {
  const speed = (n: number[]) => ({ requests: n[0], input: n[1], output: n[2], cacheRead: n[3], cacheWrite: n[4] });
  return { jev: { calls: jev[0], tokens: jev[1] }, writer: { standard: speed(standard), fast: speed(fast) } };
}

/** A server's meter for a test: every reading is the next of `readings` (the last one over and over), as a 200, or the status given. */
function meterOf(readings: (Usage | number)[]): { get: Get; asked: string[] } {
  const asked: string[] = [];
  let at = 0;
  const get: Get = async (url) => {
    asked.push(url);
    const r = readings[Math.min(at, readings.length - 1)];
    at += 1;
    return typeof r === 'number' ? { status: r, json: async () => ({}) } : { status: 200, json: async () => r };
  };
  return { get, asked };
}

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fidget-ledger-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the prices', () => {
  it('are the ones the campaign counts with, in USD per million tokens', () => {
    expect(PRICES).toEqual({ standard: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }, fast: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 }, jev: 0.042 });
  });

  it('price a million tokens of each kind at its own rate', () => {
    const m = 1_000_000;
    expect(cost(totals([0, 0], [1, m, 0, 0, 0])).claude).toBe(4);
    expect(cost(totals([0, 0], [1, 0, m, 0, 0])).claude).toBe(20);
    expect(cost(totals([0, 0], [1, 0, 0, m, 0])).claude).toBe(0.2);
    expect(cost(totals([0, 0], [1, 0, 0, 0, m])).claude).toBe(5);
    expect(cost(totals([0, 0], undefined, [1, m, 0, 0, 0])).claude).toBe(8);
    expect(cost(totals([0, 0], undefined, [1, 0, m, 0, 0])).claude).toBe(40);
    expect(cost(totals([0, 0], undefined, [1, 0, 0, m, 0])).claude).toBe(0.4);
    expect(cost(totals([0, 0], undefined, [1, 0, 0, 0, m])).claude).toBe(10);
    expect(cost(totals([7, m]))).toEqual({ claude: 0, jev: 0.042 });
  });

  it('add up a mixed use: requests cost nothing by themselves, tokens do', () => {
    // standard: 12,000 in ($0.048), 3,000 out ($0.06), 50,000 read ($0.01), 2,000 written ($0.01); fast: 8,000 in ($0.064), 1,500 out ($0.06)
    const u = totals([40, 250_000], [9, 12_000, 3_000, 50_000, 2_000], [4, 8_000, 1_500, 0, 0]);
    expect(cost(u)).toEqual({ claude: 0.252, jev: 0.0105 });
  });
});

describe('reading the meter', () => {
  it('asks /usage on the host the sessions open at', () => {
    expect(usageUrl('ws://127.0.0.1:8787/session')).toBe('http://127.0.0.1:8787/usage');
    expect(usageUrl('wss://fidget.example/session?x=1')).toBe('https://fidget.example/usage');
  });

  it('gives the totals of a server that meters', async () => {
    const u = totals([3, 900], [2, 100, 50, 10, 5], [1, 70, 20, 0, 0]);
    const { get, asked } = meterOf([u]);
    expect(await usage('ws://127.0.0.1:9/session', get)).toEqual(u);
    expect(asked).toEqual(['http://127.0.0.1:9/usage']);
  });

  it('gives null for a server with no meter: a 404, and an answer that is not the meter', async () => {
    expect(await usage('ws://x/session', meterOf([404]).get)).toBeNull();
    expect(await usage('ws://x/session', async () => ({ status: 200, json: async () => { throw new Error('a page, not JSON'); } }))).toBeNull();
    expect(readUsage({ jev: { calls: 1, tokens: 2 }, writer: { standard: none } })).toBeNull();
    expect(readUsage({ jev: { calls: -1, tokens: 2 }, writer: { standard: none, fast: none } })).toBeNull();
  });
});

describe('what a run spent', () => {
  it('is the difference between the reading before and the reading after, priced', () => {
    const before = totals([100, 50_000], [10, 1_000, 500, 0, 0], [20, 2_000, 800, 300, 100]);
    const after = totals([130, 80_000], [12, 1_500, 700, 0, 0], [29, 6_000, 2_800, 1_300, 600]);
    const s = spendOf(before, after, 25);
    expect(s).toMatchObject({ lines: 25, jev: { calls: 30, tokens: 30_000 }, writer: { standard: { requests: 2, input: 500, output: 200, cacheRead: 0, cacheWrite: 0 }, fast: { requests: 9, input: 4_000, output: 2_000, cacheRead: 1_000, cacheWrite: 500 } } });
    // standard 0.002 + 0.004; fast 0.032 + 0.08 + 0.0004 + 0.005
    expect(s.usd).toEqual({ claude: 0.1234, jev: 0.00126 });
  });

  it('is the later reading alone when the meter began anew in between', () => {
    const s = spendOf(totals([100, 50_000], [10, 1_000, 500, 0, 0]), totals([4, 2_000], [1, 300, 100, 0, 0]), 3);
    expect(s).toMatchObject({ jev: { calls: 4, tokens: 2_000 }, writer: { standard: { requests: 1, input: 300, output: 100 } } });
  });

  it('prints as one line with the lines, Jev, the writer by speed and the two prices', () => {
    // standard 0.0048 + 0.006; fast 0.0672 + 0.084 + 0.002 + 0.01
    const line = spendLine(spendOf(zero, totals([14, 9_120], [2, 1_200, 300, 0, 0], [7, 8_400, 2_100, 5_000, 1_000]), 12));
    expect(line).toBe('spend: 12 lines said. Jev: 14 calls, 9,120 tokens, $0.0004. Writer: 9 requests (2 standard: 1,200 in, 300 out; 7 fast: 8,400 in, 2,100 out, cache 5,000 read and 1,000 written), $0.1740 for Claude.');
    expect(line).not.toContain('\n');
    expect(line).not.toContain(EM_DASH);
  });

  it('prints "spend: not metered" for a server with no meter', () => {
    expect(spendLine(null)).toBe('spend: not metered');
  });
});

describe('the ledger', () => {
  const entry = (id: string, claude: number, jev: number, lines: number, more: Partial<LedgerEntry> = {}): LedgerEntry =>
    ({ id, at: '2026-11-28T18:00:00.000Z', tag: 'fix', mode: 'scenes', url: 'ws://x/session', spend: { lines, ...zero, usd: { claude, jev } }, ...more });

  it('keeps each run with its time, tag, mode and lines, appended to a JSON file', () => {
    const file = join(dir, 'deep', 'ledger.json');
    expect(readLedger(file)).toEqual([]);
    record(file, entry('a', 1.5, 0.01, 40));
    record(file, entry('b', 2.25, 0.02, 60));
    const kept = JSON.parse(readFileSync(file, 'utf8')) as LedgerEntry[];
    expect(kept.map((e) => e.id)).toEqual(['a', 'b']);
    expect(kept[0]).toMatchObject({ at: '2026-11-28T18:00:00.000Z', tag: 'fix', mode: 'scenes', spend: { lines: 40, usd: { claude: 1.5, jev: 0.01 } } });
    expect(ledgerTotal(readLedger(file))).toEqual({ runs: 2, lines: 100, claude: 3.75, jev: 0.03 });
  });

  it('writes a run again in its own place, so a run counted as it goes is counted once', () => {
    const file = join(dir, 'ledger.json');
    record(file, entry('a', 1, 0, 10, { running: true }));
    record(file, entry('b', 2, 0, 20));
    record(file, entry('a', 1.5, 0, 15));
    expect(readLedger(file).map((e) => [e.id, e.spend.usd.claude, e.running])).toEqual([['a', 1.5, undefined], ['b', 2, undefined]]);
  });

  it('refuses a file that is not a ledger, and leaves it as it is', () => {
    const file = join(dir, 'notes.json');
    writeFileSync(file, '{"mine": true}');
    expect(() => record(file, entry('a', 1, 0, 10))).toThrow('is not a ledger');
    expect(readFileSync(file, 'utf8')).toBe('{"mine": true}');
  });

  it('says which cap a total has reached: at the cap counts as reached', () => {
    expect(reached({ claude: 39.99, jev: 4.99 }, { claude: 40, jev: 5 })).toBeNull();
    expect(reached({ claude: 40, jev: 0 }, { claude: 40, jev: 5 })).toBe('the cap for Claude is reached: $40.0000 of $40.0000');
    expect(reached({ claude: 1, jev: 5.2 }, { claude: 40, jev: 5 })).toBe('the cap for Jev is reached: $5.2000 of $5.0000');
    expect(reached({ claude: 999, jev: 999 }, { claude: null, jev: null })).toBeNull();
  });

  it('prints its total and what is left under the caps given, or under the caps its newest capped run ran with', () => {
    const runs = [entry('a', 12.5, 0.4, 300, { caps: { claude: 40, jev: 5 } }), entry('b', 7.25, 0.1, 120, { running: true })];
    expect(ledgerText(runs, { claude: 30, jev: null })).toEqual([
      '2 runs, 420 lines said (1 not ended, counted as far as their last check).',
      'Claude: $19.7500 spent, $10.2500 left of $30.0000.',
      'Jev: $0.5000 spent, $4.5000 left of $5.0000.',
    ]);
    expect(ledgerText([entry('a', 3, 0, 9)], { claude: null, jev: null })).toEqual(['1 runs, 9 lines said.', 'Claude: $3.0000 spent, no cap.', 'Jev: $0.0000 spent, no cap.']);
    expect(ledgerText(runs, { claude: 10, jev: 5 })[1]).toBe('Claude: $19.7500 spent, $0.0000 left of $10.0000.');
  });
});

describe('a run\'s meter', () => {
  const m = 1_000_000;
  const open = (get: Get, more: { ledger?: string; claude?: number; jev?: number } = {}) =>
    openMeter({ url: 'ws://127.0.0.1:9/session', mode: 'scenes', tag: 'fix', caps: { claude: more.claude ?? null, jev: more.jev ?? null }, get, pause: async () => {}, now: () => new Date('2026-11-28T18:00:00.000Z'), ...(more.ledger ? { ledger: more.ledger } : {}) });

  it('gives the run\'s spend at its end and appends it to the ledger', async () => {
    const file = join(dir, 'ledger.json');
    const meter = await open(meterOf([totals([10, 1_000]), totals([16, 4_000], undefined, [3, 5_000, 1_000, 0, 0])]).get, { ledger: file });
    const spend = await meter.end(6, null);
    expect(spend).toMatchObject({ lines: 6, jev: { calls: 6, tokens: 3_000 }, usd: { claude: 0.08, jev: 0.000126 } });
    const kept = readLedger(file);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ at: '2026-11-28T18:00:00.000Z', tag: 'fix', mode: 'scenes', url: 'ws://127.0.0.1:9/session', spend });
    expect(kept[0].running).toBeUndefined();
    expect(kept[0].stopped).toBeUndefined();
  });

  it('goes on with nothing counted on a server with no meter', async () => {
    const file = join(dir, 'ledger.json');
    const meter = await open(meterOf([404]).get, { ledger: file });
    expect(meter.metered).toBe(false);
    expect(await meter.check(5)).toBeNull();
    expect(await meter.end(5, null)).toBeNull();
    expect(readLedger(file)).toEqual([]);
  });

  it('refuses to start when the ledger\'s total has reached a cap, before the server is asked anything', async () => {
    const file = join(dir, 'ledger.json');
    record(file, { id: 'a', at: 'x', tag: null, mode: 'scenes', url: 'ws://x', spend: { lines: 900, ...zero, usd: { claude: 40.5, jev: 0.2 } } });
    const { get, asked } = meterOf([zero]);
    await expect(open(get, { ledger: file, claude: 40 })).rejects.toThrow('no run starts');
    await expect(open(get, { ledger: file, jev: 0.2 })).rejects.toThrow('the cap for Jev is reached');
    expect(asked).toEqual([]);
    expect(await (await open(get, { ledger: file, claude: 41 })).check(0)).toBeNull();
  });

  it('refuses a cap on a server with no meter, where no cap could be held', async () => {
    await expect(open(meterOf([404]).get, { claude: 40 })).rejects.toThrow('a cap needs a server that meters');
  });

  it('says to stop once the ledger and the run so far reach the cap, and keeps the run in the ledger as it goes', async () => {
    const file = join(dir, 'ledger.json');
    record(file, { id: 'earlier', at: 'x', tag: null, mode: 'typed', url: 'ws://x', spend: { lines: 50, ...zero, usd: { claude: 1.5, jev: 0 } } });
    // Each reading adds 5,000 fast output tokens: $0.20 a step.
    const step = (n: number) => totals([n, 0], undefined, [n, 0, n * 5_000, 0, 0]);
    const meter = await open(meterOf([step(0), step(1), step(2), step(3), step(3)]).get, { ledger: file, claude: 2 });
    expect(await meter.check(1)).toBeNull();                      // 1.5 + 0.2
    expect(readLedger(file)[1]).toMatchObject({ running: true, spend: { lines: 1, usd: { claude: 0.2 } }, caps: { claude: 2, jev: null } });
    expect(await meter.check(2)).toBeNull();                      // 1.5 + 0.4
    expect(await meter.check(3)).toBe('the cap for Claude is reached: $2.1000 of $2.0000');   // 1.5 + 0.6
    const spend = await meter.end(3, 'the cap for Claude is reached: $2.1000 of $2.0000');
    expect(spend?.usd.claude).toBe(0.6);
    const kept = readLedger(file);
    expect(kept).toHaveLength(2);
    expect(kept[1]).toMatchObject({ stopped: 'the cap for Claude is reached: $2.1000 of $2.0000', spend: { lines: 3 } });
    expect(kept[1].running).toBeUndefined();
  });

  it('holds a cap on this run alone when no ledger is kept', async () => {
    const meter = await open(meterOf([zero, totals([5, 10 * m]), totals([9, 30 * m])]).get, { jev: 1 });
    expect(await meter.check(5)).toBeNull();                      // $0.42
    expect(await meter.check(9)).toBe('the cap for Jev is reached: $1.2600 of $1.0000');
  });

  it('stops a capped run whose spend can no longer be read, and keeps the last reading for its end', async () => {
    const meter = await open(meterOf([zero, totals([2, m]), 500]).get, { jev: 5 });
    expect(await meter.check(2)).toBeNull();
    expect(await meter.check(3)).toBe('the spend could not be read, so the cap cannot be held');
    expect(await meter.end(3, 'x')).toMatchObject({ lines: 3, jev: { calls: 2, tokens: m } });
  });
});
