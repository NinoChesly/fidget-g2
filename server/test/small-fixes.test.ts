// The writer requests one session may start: the bound the hosted server is configured with, and a session on the wearer's
// own key that passes it, which is renewed and never told that the sample inbox is resting. And the sample's words: Sophia's
// dinner booking gives its hour as a time of day, never a number that could be the people at the table.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session } from '../src/engine/session';
import { createSampleInbox } from '../src/inbox/sample';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { NOW, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

const SERVER = join(import.meta.dirname, '..');
const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] };
const ACCOUNT = { ...HELLO, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef0123' };
const WORLD: JevScript['judge'] = { for_fidget: 0.2, verb: 'ask', person: 'none', about: 'world' };
const say = (text: string) => JSON.stringify({ t: 'say', text });

/** The bound wrangler.jsonc gives the hosted server (it holds whole-line comments only). */
function configuredBound(): number {
  const config = JSON.parse(readFileSync(join(SERVER, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> };
  return Number(config.vars.CLAUDE_STREAMS_PER_SESSION);
}

/** A writer whose every request writes the same short answer; calls: how many requests went out. */
function answering(): AnthropicLike & { calls: number } {
  const writer = {
    calls: 0,
    beta: {
      messages: {
        stream(): StreamLike {
          writer.calls += 1;
          return {
            async *[Symbol.asyncIterator]() {
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'About 330 metres tall.' } };
            },
            finalMessage: async () => ({ stop_reason: 'end_turn' }),
          };
        },
      },
    },
  };
  return writer;
}

async function session(hello: Record<string, unknown>, streamsMax: number) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const anthropic = answering();
  let n = 0;
  const s = new Session({
    anthropic, jevKey: 'jk_test', fetch: jevFetch({ judge: WORLD }), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1_000_000, hedgeMs: 60_000, jevAllowed: async () => true, claudeAllowed: async () => true, streamsMax,
    makeInbox: () => recordingInbox(clock.now),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
  });
  await s.onText(JSON.stringify(hello));
  return { s, events, anthropic };
}

const kinds = (events: ServerEvent[], t: ServerEvent['t']) => events.filter((e) => e.t === t);

describe('the writer requests one session may start', () => {
  it('are 1,000: wrangler.jsonc configures it, and the session object falls back on the same', () => {
    expect(configuredBound()).toBe(1000);
    expect(readFileSync(join(SERVER, 'src/session-do.ts'), 'utf8')).toContain('numberVar(env.CLAUDE_STREAMS_PER_SESSION, 1000)');
  });

  it('on the wearer\'s own key, a session goes past them with every question answered, asks to be renewed, and never says the sample inbox is resting', async () => {
    const bound = configuredBound();
    const { s, events, anthropic } = await session(ACCOUNT, bound);
    for (let i = 1; i <= bound; i += 1) await s.onText(say(`How tall is tower ${i}?`));
    expect(anthropic.calls).toBe(bound);
    expect(kinds(events, 'renew')).toEqual([]);
    await s.onText(say('How tall is the last tower?'));
    await flush();
    expect(anthropic.calls).toBe(bound + 1);
    expect(kinds(events, 'answer')).toHaveLength(bound + 1);
    expect(kinds(events, 'error')).toEqual([]);
    expect(kinds(events, 'renew')).toHaveLength(1);
    expect(events.findIndex((e) => e.t === 'renew')).toBeGreaterThan(events.findLastIndex((e) => e.t === 'answer'));
  });

  it('on the sample inbox, the one past them is never sent, and the session ends as the sample inbox resting', async () => {
    const bound = configuredBound();
    const { s, events, anthropic } = await session(HELLO, bound);
    for (let i = 1; i <= bound; i += 1) await s.onText(say(`How tall is tower ${i}?`));
    expect(kinds(events, 'error')).toEqual([]);
    await s.onText(say('How tall is the last tower?'));
    await flush();
    expect(anthropic.calls).toBe(bound);
    expect(kinds(events, 'answer')).toHaveLength(bound);
    expect(kinds(events, 'error')).toEqual([{ t: 'error', kind: 'off' }]);
  });
});

describe("Sophia's dinner", () => {
  it("is booked as a table for eight o'clock: the hour reads as the time, and no message says booked for eight alone", async () => {
    const inbox = createSampleInbox(() => NOW, { zone: 'Europe/Helsinki' });
    const sophia = (await inbox.recent(10)).find((p) => p.chat === 's_sophia');
    const texts = (await inbox.messages('s_sophia', 100)).map((m) => m.text);
    expect(sophia?.name).toBe('Sophia Lind');
    expect(texts).toContain("Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock");
    expect(texts.filter((t) => /booked for eight/i.test(t))).toEqual([]);
  });
});
