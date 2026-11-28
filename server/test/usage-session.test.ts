// A session on a server that keeps its usage: each answer of Jev's and each request sent to the writer is told, with the speed
// the request went at and its tokens, on the sample inbox and on the wearer's own key; a second request is told under standard
// speed, and the one it beat as a request that reported nothing. On a server that keeps none, nothing is told, and every
// request, event, cap count and outbound call is the same.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import type { Speed, WriterUse } from '../src/usage';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { NOW, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] };
const ACCOUNT = { ...HELLO, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef0123' };
const WORLD: JevScript['judge'] = { for_fidget: 0.2, verb: 'ask', person: 'none', about: 'world' };
const say = (text: string) => JSON.stringify({ t: 'say', text });
const answers = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'answer' ? [e.text] : []));
const USE = { input_tokens: 700, output_tokens: 1, cache_creation_input_tokens: 20, cache_read_input_tokens: 60 };
const NOTHING: WriterUse = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

type Told = ['jev', number] | ['writer', Speed, WriterUse];

/**
 * A writer whose requests report USE as they start, write `text` and report 40 output tokens as they end. A request waits
 * `wait(params)` ms before its first event, on setTimeout, and ends at once when it is stopped meanwhile.
 */
function reportingAnthropic(text: string, wait: (params: Record<string, unknown>) => number = () => 0): AnthropicLike & { calls: Record<string, unknown>[] } {
  const calls: Record<string, unknown>[] = [];
  return {
    calls,
    beta: {
      messages: {
        stream(params, options): StreamLike {
          calls.push(params);
          const signal = options?.signal;
          return {
            async *[Symbol.asyncIterator]() {
              const ms = wait(params);
              if (ms > 0) {
                await new Promise<void>((resolve) => {
                  const timer = setTimeout(resolve, ms);
                  signal?.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
                });
              }
              if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
              const start = { type: 'message_start', message: { usage: USE } };
              yield start;
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
              const end = { type: 'message_delta', usage: { output_tokens: 40 } };
              yield end;
            },
            finalMessage: async () => ({ stop_reason: 'end_turn' }),
          };
        },
      },
    },
  };
}

/** A session on real timers (a test's fake ones drive them), with what it told the caps and, when it keeps usage, the usage. */
async function rig(o: { usage: boolean; hello?: Record<string, unknown>; hedgeMs?: number; standardSpeed?: boolean; anthropic?: ReturnType<typeof reportingAnthropic> }) {
  const { events, emit } = recorder();
  const fetch = jevFetch({ judge: WORLD, tokens: 130 });
  const anthropic = o.anthropic ?? reportingAnthropic('About 330 metres tall.');
  const caps: ['jev' | 'writer', number][] = [];
  const told: Told[] = [];
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: () => new Date(NOW), setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 9000, hedgeMs: o.hedgeMs ?? 0, earlyCatch: false,
    jevAllowed: async (tokens) => { caps.push(['jev', tokens]); return true; },
    claudeAllowed: async (tokens) => { caps.push(['writer', tokens]); return true; },
    makeInbox: (h) => recordingInbox(() => new Date(NOW), {}, h.arrived ? { arrived: true } : {}),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
    ...(o.usage ? { usage: { jev: (tokens) => { told.push(['jev', tokens]); }, writer: (speed, use) => { told.push(['writer', speed, use]); } } } : {}),
    ...(o.standardSpeed ? { standardSpeed: true } : {}),
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify(o.hello ?? HELLO));
  /** The outbound calls the session has counted towards its budget. */
  const counted = (): number => (session as unknown as { calls: number }).calls;
  return { session, events, fetch, anthropic, caps, told, counted };
}

const writerTold = (told: Told[]) => told.flatMap((t) => (t[0] === 'writer' ? [[t[1], t[2]] as const] : []));
const jevTold = (told: Told[]) => told.flatMap((t) => (t[0] === 'jev' ? [t[1]] : []));

afterEach(() => { vi.useRealTimers(); });

describe('a session on a server that keeps its usage', () => {
  it('tells each answer of Jev\'s with its tokens, and the writer request with its speed and its tokens each kind by itself', async () => {
    const s = await rig({ usage: true });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.fetch.jevCalls.length).toBeGreaterThan(0);
    expect(jevTold(s.told)).toEqual(s.fetch.jevCalls.map(() => 130));
    expect(s.anthropic.calls).toHaveLength(1);
    expect(writerTold(s.told)).toEqual([['fast', { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 }]]);
  });

  it('tells the same on the wearer\'s own key, where no cap is asked', async () => {
    const s = await rig({ usage: true, hello: ACCOUNT });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.caps).toEqual([]);
    expect(jevTold(s.told)).toEqual(s.fetch.jevCalls.map(() => 130));
    expect(writerTold(s.told)).toEqual([['fast', { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 }]]);
  });

  it('tells a second request under standard speed, and the one it beat as a request that reported nothing', async () => {
    vi.useFakeTimers({ now: NOW });
    // In fast mode the writer says nothing for seven seconds; at standard speed it writes at once.
    const anthropic = reportingAnthropic('About 330 metres tall.', (params) => (params.speed === 'fast' ? 7_000 : 0));
    const s = await rig({ usage: true, hedgeMs: 900, anthropic });
    void s.session.onText(say('How tall is the Eiffel Tower?'));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(anthropic.calls.map((c) => c.speed ?? 'standard')).toEqual(['fast', 'standard']);
    expect(writerTold(s.told).sort((a, b) => a[0].localeCompare(b[0]))).toEqual([
      ['fast', NOTHING],
      ['standard', { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 }],
    ]);
  });

  it('tells every request under standard speed when the server sends them all so', async () => {
    const s = await rig({ usage: true, standardSpeed: true });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.anthropic.calls).toHaveLength(1);
    expect(s.anthropic.calls[0]).not.toHaveProperty('speed');
    expect(writerTold(s.told)).toEqual([['standard', { input: 700, output: 40, cacheRead: 60, cacheWrite: 20 }]]);
  });

  it('counts each telling as one more outbound call, and nothing else differs', async () => {
    const kept = await rig({ usage: true });
    const plain = await rig({ usage: false });
    for (const s of [kept, plain]) {
      await s.session.onText(say('How tall is the Eiffel Tower?'));
      await s.session.onText(say('How tall is Big Ben?'));
      await flush();
    }
    expect(kept.told.length).toBe(kept.fetch.jevCalls.length + 2);
    expect(kept.counted()).toBe(plain.counted() + kept.told.length);
    expect(kept.events).toEqual(plain.events);
    expect(kept.anthropic.calls).toEqual(plain.anthropic.calls);
    expect(kept.fetch.jevCalls).toEqual(plain.fetch.jevCalls);
    expect(kept.caps).toEqual(plain.caps);
  });
});

describe('a session on a server that keeps no usage', () => {
  it('tells nothing, sends its first request in fast mode, and asks the caps what it always asked', async () => {
    const s = await rig({ usage: false });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.told).toEqual([]);
    expect(s.anthropic.calls.map((c) => c.speed)).toEqual(['fast']);
    // The writer's cap: all its input, cached or not, and its output five times over; Jev's: each answer's tokens.
    expect(s.caps.filter((c) => c[0] === 'writer')).toEqual([['writer', 780 + 5 * 40]]);
    expect(s.caps.filter((c) => c[0] === 'jev')).toEqual(s.fetch.jevCalls.map(() => ['jev', 130]));
  });

  it('on the wearer\'s own key, takes no count of Jev\'s tokens at all', async () => {
    const s = await rig({ usage: false, hello: ACCOUNT });
    const before = s.counted();
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.told).toEqual([]);
    expect(s.caps).toEqual([]);
    // Only the requests themselves were counted: each one to Jev and the one to the writer.
    expect(s.counted() - before).toBe(s.fetch.jevCalls.length + 1);
  });
});
