// The meter's caps for the hosted server: the writer's tokens by address and for the day, and what one writer's request spent.

import { describe, expect, it } from 'vitest';
import { MeterCore, OUTPUT_WEIGHT, counted } from '../src/meter';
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
