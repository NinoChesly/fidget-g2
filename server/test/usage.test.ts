// What a test server keeps of its models' use: the running totals and the rows they are stored as, the speed a request's
// params ask for, the two vars read strictly, what one writer request reports beside its one weighted number, and the answer
// GET /usage gives.

import { describe, expect, it } from 'vitest';
import { OUTPUT_WEIGHT, counted } from '../src/meter';
import { UsageTotals, keepsUsage, speedOf, standardSpeed, usageAnswer, type Usage, type WriterUse } from '../src/usage';
import type { StreamLike } from '../src/writer/claude';

const NONE: Usage = {
  jev: { calls: 0, tokens: 0 },
  writer: {
    standard: { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    fast: { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  },
};

/** A writer's stream of these events, then its end. */
function streamOf(events: unknown[]): StreamLike {
  return {
    async *[Symbol.asyncIterator]() {
      for (const ev of events) yield ev as { type: string };
    },
    finalMessage: async () => ({ stop_reason: 'end_turn' }),
  };
}

async function tellsOf(events: unknown[], stopAfter = Infinity): Promise<[number, WriterUse][]> {
  const told: [number, WriterUse][] = [];
  let seen = 0;
  for await (const _ev of counted(streamOf(events), (tokens, use) => told.push([tokens, use]))) {
    if (++seen >= stopAfter) break;
  }
  return told;
}

describe('the usage a test server keeps', () => {
  it('starts at nothing, in the shape GET /usage answers', () => {
    expect(new UsageTotals().read()).toEqual(NONE);
    expect(JSON.stringify(new UsageTotals().read())).toBe(
      '{"jev":{"calls":0,"tokens":0},"writer":{"standard":{"requests":0,"input":0,"output":0,"cacheRead":0,"cacheWrite":0},"fast":{"requests":0,"input":0,"output":0,"cacheRead":0,"cacheWrite":0}}}',
    );
  });

  it('counts each answer of Jev\'s and adds its tokens', () => {
    const u = new UsageTotals();
    expect(u.jev(1_200)).toEqual([['jev.calls', 1], ['jev.tokens', 1_200]]);
    expect(u.jev(800)).toEqual([['jev.calls', 2], ['jev.tokens', 2_000]]);
    // An answer that reported no tokens is still a call.
    expect(u.jev(0)).toEqual([['jev.calls', 3], ['jev.tokens', 2_000]]);
    expect(u.read()).toEqual({ ...NONE, jev: { calls: 3, tokens: 2_000 } });
  });

  it('counts each writer request under the speed it was sent at, with its tokens each kind by itself', () => {
    const u = new UsageTotals();
    expect(u.writer('fast', { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 })).toEqual([
      ['writer.fast.requests', 1], ['writer.fast.input', 700], ['writer.fast.output', 40], ['writer.fast.cacheRead', 60], ['writer.fast.cacheWrite', 20],
    ]);
    u.writer('fast', { input: 300, output: 10, cacheRead: 0, cacheWrite: 0 });
    u.writer('standard', { input: 500, output: 25, cacheRead: 5, cacheWrite: 1 });
    // A request stopped before it reported anything is a request with no tokens.
    u.writer('standard', { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
    expect(u.read()).toEqual({
      jev: { calls: 0, tokens: 0 },
      writer: {
        standard: { requests: 2, input: 500, output: 25, cacheRead: 5, cacheWrite: 1 },
        fast: { requests: 2, input: 1_000, output: 50, cacheRead: 60, cacheWrite: 20 },
      },
    });
  });

  it('goes on from what storage held, and never adds a number that is none', () => {
    const u = new UsageTotals();
    u.restore([{ name: 'jev.calls', total: 7 }, { name: 'jev.tokens', total: 9_000 }, { name: 'writer.fast.requests', total: 3 }, { name: 'writer.fast.output', total: 120 }]);
    expect(u.jev(1_000)).toEqual([['jev.calls', 8], ['jev.tokens', 10_000]]);
    u.writer('fast', { input: Number.NaN, output: -5, cacheRead: Infinity, cacheWrite: 2 } as WriterUse);
    expect(u.read().writer.fast).toEqual({ requests: 4, input: 0, output: 120, cacheRead: 0, cacheWrite: 2 });
    expect(u.read().jev).toEqual({ calls: 8, tokens: 10_000 });
  });

  it('is on only for USAGE "1", and standard speed only for WRITER_SPEED "standard"', () => {
    expect(keepsUsage('1')).toBe(true);
    for (const v of [undefined, '', '0', 'true', ' 1']) expect(keepsUsage(v), String(v)).toBe(false);
    expect(standardSpeed('standard')).toBe(true);
    for (const v of [undefined, '', 'fast', '1', 'Standard']) expect(standardSpeed(v), String(v)).toBe(false);
  });

  it('reads a request as fast only when its params say so', () => {
    expect(speedOf({ model: 'm', speed: 'fast' })).toBe('fast');
    expect(speedOf({ model: 'm' })).toBe('standard');
    expect(speedOf({ model: 'm', speed: 'standard' })).toBe('standard');
  });

  it('is answered as JSON that no cache keeps', async () => {
    const u = new UsageTotals();
    u.jev(1_200);
    u.writer('standard', { input: 500, output: 25, cacheRead: 5, cacheWrite: 1 });
    const res = usageAnswer(u.read());
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual(u.read());
  });
});

describe('what one writer request reports for the usage', () => {
  it('is its tokens as the provider counts them, each kind by itself, beside the one weighted number', async () => {
    const told = await tellsOf([
      { type: 'message_start', message: { usage: { input_tokens: 700, output_tokens: 1, cache_creation_input_tokens: 20, cache_read_input_tokens: 60 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Mia is waiting.' } },
      { type: 'message_delta', usage: { output_tokens: 40 } },
    ]);
    expect(told).toEqual([[780 + OUTPUT_WEIGHT * 40, { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 }]]);
  });

  it('takes the later counts as running totals of the whole request, never added twice', async () => {
    const told = await tellsOf([
      { type: 'message_start', message: { usage: { input_tokens: 700, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 60 } } },
      { type: 'message_delta', usage: { input_tokens: 700, output_tokens: 12, cache_read_input_tokens: 60 } },
      { type: 'message_delta', usage: { input_tokens: 900, output_tokens: 40, cache_read_input_tokens: 60, cache_creation_input_tokens: 30 } },
    ]);
    expect(told).toEqual([[990 + OUTPUT_WEIGHT * 40, { input: 900, output: 40, cacheRead: 60, cacheWrite: 30 }]]);
  });

  it('is what had been reported by then when the request is stopped early, and nothing when it reported nothing', async () => {
    const events = [
      { type: 'message_start', message: { usage: { input_tokens: 700, output_tokens: 1, cache_creation_input_tokens: null, cache_read_input_tokens: null } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Mia ' } },
      { type: 'message_delta', usage: { output_tokens: 40 } },
    ];
    expect(await tellsOf(events, 2)).toEqual([[700 + OUTPUT_WEIGHT * 1, { input: 700, output: 1, cacheRead: 0, cacheWrite: 0 }]]);
    expect(await tellsOf([{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Mia ' } }])).toEqual([[0, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }]]);
  });
});
