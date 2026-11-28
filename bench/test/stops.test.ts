import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ClientMessage } from '@fidget/shared';
import { Client, Off } from '../client.ts';
import { OFF_ERROR, playAll, playScene, report, tally, type PlayOptions } from '../conversation.ts';
import type { Scene } from '../scenes.ts';
import { openMeter, readLedger, type Get, type Usage } from '../spend.ts';
import { FakeServer, type Reply } from './fake-server.ts';

const EM_DASH = String.fromCharCode(0x2014);
let server: FakeServer | null = null;
let dir: string | null = null;
afterEach(async () => {
  await server?.close();
  server = null;
  if (dir !== null) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

const options = (url: string): PlayOptions => ({ url, quietMs: 150, tailMaxMs: 1_000, zone: 'UTC', openTries: 1 });
const scene = (id: string, say = 'How far away is the moon?'): Scene => ({ id, kind: 'A', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say, expect: { do: 'whisper', holds: [['384']] } }] });
const hellos = () => (server?.received ?? []).filter((m) => m.t === 'hello').length;
const says = () => (server?.received ?? []).filter((m) => m.t === 'say').length;

/** Whispers the moon's distance to every line said. */
function whispers(m: ClientMessage, reply: Reply): void {
  if (m.t !== 'say') return;
  reply({ t: 'whisper', asked: m.text }, 10);
  reply({ t: 'words', text: 'About 384,000 km.' }, 20);
  reply({ t: 'answer', text: 'About 384,000 km.', person: null, source: null, quiet: true }, 30);
}

describe('a server that says off', () => {
  it('is not asked again: opening a session fails at once with Off, after one hello', async () => {
    server = await FakeServer.start((m, reply) => { if (m.t === 'hello') reply({ t: 'error', kind: 'off' }); }, { greets: false });
    const began = performance.now();
    await expect(Client.open(server.url, { t: 'hello', v: 1, mode: 'sample', listen: 'hold', zone: 'UTC' })).rejects.toBeInstanceOf(Off);
    expect(performance.now() - began).toBeLessThan(2_000);
    expect(hellos()).toBe(1);
  });

  it('leaves any other refusal what it was: an error that names it, not an Off', async () => {
    server = await FakeServer.start((m, reply) => { if (m.t === 'hello') reply({ t: 'error', kind: 'busy' }); }, { greets: false });
    const failed = await Client.open(server.url, { t: 'hello', v: 1, mode: 'sample', listen: 'hold', zone: 'UTC' }, 1).catch((err: unknown) => err);
    expect(failed).toBeInstanceOf(Error);
    expect(failed).not.toBeInstanceOf(Off);
    expect((failed as Error).message).toContain('error busy');
  });

  it('ends a run of scenes at once, with the scenes played before it kept', async () => {
    let opened = 0;
    server = await FakeServer.start((m, reply) => {
      if (m.t === 'hello') {
        opened += 1;
        return reply(opened <= 2 ? { t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' } : { t: 'error', kind: 'off' });
      }
      whispers(m, reply);
    }, { greets: false });
    const began = performance.now();
    const { results, stopped } = await playAll([scene('a'), scene('b'), scene('c'), scene('d'), scene('e')], options(server.url), 1, () => {});
    expect(stopped).toBe("the server says the day's total is used up");
    expect(results.map((r) => [r.id, r.error, r.lines.length])).toEqual([['a', null, 1], ['b', null, 1], ['c', OFF_ERROR, 0]]);
    expect(results[2].off).toBe(true);
    expect(hellos()).toBe(3);            // d and e were never tried
    expect(performance.now() - began).toBeLessThan(5_000);
  });

  it('leaves a scene the server goes off in: no line after it is said, and the scene counts no line', async () => {
    server = await FakeServer.start((m, reply) => { if (m.t === 'say') reply({ t: 'error', kind: 'off' }, 20); });
    const two: Scene = { id: 'two', kind: 'A', half: 'tune', lines: [scene('x').lines[0], { voice: 'wearer', pause: 300, say: 'And the sun?', expect: { do: 'whisper', holds: [['150']] } }] };
    const began = performance.now();
    const r = await playScene(two, { ...options(server.url), quietMs: 5_000, tailMaxMs: 20_000 });
    expect(r).toMatchObject({ id: 'two', error: OFF_ERROR, off: true, lines: [], said: 1 });
    expect(says()).toBe(1);
    expect(performance.now() - began).toBeLessThan(2_000);   // not the quiet time, nor the tail
  });

  it('shows in the report as a scene that could not be played, not as lines missed', async () => {
    const text = report([{ id: 'c', kind: 'A', half: 'tune', error: OFF_ERROR, lines: [], off: true }], { url: 'ws://x', at: 'x', quietMs: 5000, stopped: "the server says the day's total is used up", chosen: 5 });
    expect(text).toContain("**Stopped early: the server says the day's total is used up.** 1 of 5 scenes were played, and the counts below hold only those.");
    expect(text).toContain(`Scenes that could not be played: c: ${OFF_ERROR}.`);
    expect(tally([{ id: 'c', kind: 'A', half: 'tune', error: OFF_ERROR, lines: [], off: true }]).tune.misses).toEqual([]);
    expect(text).not.toContain(EM_DASH);
  });
});

describe('a cap on a run of scenes', () => {
  /** A meter that has counted `perLine` fast output tokens for every line the fake server was told. */
  const metering = (perLine: number): Get => async () => {
    const n = says();
    const u: Usage = { jev: { calls: n, tokens: n * 1_000 }, writer: { standard: { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, fast: { requests: n, input: 0, output: n * perLine, cacheRead: 0, cacheWrite: 0 } } };
    return { status: 200, json: async () => u };
  };

  it('stops the run cleanly once the ledger and the run so far reach it: what was played is kept and marked', async () => {
    server = await FakeServer.start(whispers);
    dir = mkdtempSync(join(tmpdir(), 'fidget-cap-'));
    const ledger = join(dir, 'ledger.json');
    // 25,000 fast output tokens a line is $1 a line; the cap of $2.50 is reached after the third scene.
    const meter = await openMeter({ url: server.url, mode: 'scenes', tag: 'cap', ledger, caps: { claude: 2.5, jev: null }, get: metering(25_000) });
    let said = 0;
    const scenes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => scene(id));
    const { results, stopped } = await playAll(scenes, options(server.url), 1, (r) => {
      said += r.said ?? 0;
      return meter.check(said);
    });
    expect(stopped).toBe('the cap for Claude is reached: $3.0000 of $2.5000');
    expect(results.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(results.every((r) => r.error === null && r.lines[0].ok)).toBe(true);
    expect(says()).toBe(3);              // nothing was said after the cap
    const spend = await meter.end(said, stopped);
    expect(spend).toMatchObject({ lines: 3, usd: { claude: 3 } });
    expect(readLedger(ledger)).toEqual([expect.objectContaining({ tag: 'cap', mode: 'scenes', stopped, spend })]);
    const text = report(results, { url: server.url, at: 'x', quietMs: 150, stopped, chosen: scenes.length });
    expect(text).toContain('**Stopped early: the cap for Claude is reached: $3.0000 of $2.5000.** 3 of 6 scenes were played');
    // The next run does not start.
    await expect(openMeter({ url: server.url, mode: 'scenes', tag: null, ledger, caps: { claude: 2.5, jev: null }, get: metering(25_000) })).rejects.toThrow('no run starts');
  });

  it('lets the scenes that are playing end, and starts none after it, when several play at once', async () => {
    server = await FakeServer.start(whispers);
    const meter = await openMeter({ url: server.url, mode: 'scenes', tag: null, caps: { claude: 1.5, jev: null }, get: metering(25_000) });
    let said = 0;
    const scenes = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => scene(id));
    const { results, stopped } = await playAll(scenes, options(server.url), 2, (r) => {
      said += r.said ?? 0;
      return meter.check(said);
    });
    expect(stopped).toContain('the cap for Claude is reached');
    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results.length).toBeLessThanOrEqual(4);
    expect(results.every((r) => r.lines.length === 1)).toBe(true);
    expect(says()).toBe(results.length);
  });

  it('plays every scene when no cap is reached', async () => {
    server = await FakeServer.start(whispers);
    const meter = await openMeter({ url: server.url, mode: 'scenes', tag: null, caps: { claude: 100, jev: 100 }, get: metering(25_000) });
    let said = 0;
    const { results, stopped } = await playAll([scene('a'), scene('b')], options(server.url), 1, (r) => {
      said += r.said ?? 0;
      return meter.check(said);
    });
    expect(stopped).toBeNull();
    expect(results).toHaveLength(2);
  });
});
