// A provider that refuses the key or whose balance is spent: the writer's 400 with a billing error, 401 or 403, the judge's 402,
// speech to text's quota or auth error. The request is not tried again, the lens is told Fidget is resting, and the session asks
// no provider for a while. What may pass (a 5xx, a rate limit) keeps the cards it has. Fakes only. No network.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import type { SocketLike } from '../src/stt/scribe';
import { claudeStreams } from './fake-stream';
import { flush } from './fakes';
import { rig, say } from './session-rig';

const TELL = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } } as const;
const LINE = "Tell Mia I'm ten minutes late.";
const REST_MS = 5 * 60_000;
const errors = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'error' ? [e.kind] : []));

/** A writer whose every request fails as the real client throws it: a status, and the body's error type and message. */
function refusing(status: number, type: string, message: string): AnthropicLike & { calls: number } {
  const w = {
    calls: 0,
    beta: {
      messages: {
        stream(): StreamLike {
          w.calls += 1;
          const err = Object.assign(new Error(`${status} ${message}`), { status, error: { type: 'error', error: { type, message } } });
          return {
            async *[Symbol.asyncIterator]() { throw err; },
            finalMessage: () => Promise.reject(err),
          };
        },
      },
    },
  };
  return w;
}

async function typed(s: Awaited<ReturnType<typeof rig>>, text = LINE): Promise<void> {
  await s.session.onText(say(text));
  await flush();
  await s.clock.advance(5_000);
}

describe('the writer refuses the key or the balance is spent', () => {
  const cases: [string, () => AnthropicLike & { calls: number }][] = [
    ['400, the credit balance too low', () => refusing(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.')],
    ['400, a billing error', () => refusing(400, 'billing_error', 'There is an issue with your billing.')],
    ['401, the key unknown', () => refusing(401, 'authentication_error', 'invalid x-api-key')],
    ['402, payment needed', () => refusing(402, 'billing_error', 'Payment required.')],
    ['403, the key not allowed', () => refusing(403, 'permission_error', 'Your API key does not have permission.')],
  ];
  for (const [name, make] of cases) {
    it(`${name}: one request, and the lens is told Fidget is resting, not to say it again`, async () => {
      const anthropic = make();
      const s = await rig({ jev: TELL, anthropic });
      await typed(s);
      expect(anthropic.calls).toBe(1);
      expect(errors(s.events)).toEqual(['resting']);
    });
  }

  it('asks the writer nothing more for five minutes: each typed line meanwhile is told so at once; then one more try', async () => {
    const anthropic = claudeStreams([{ steps: [{ fail: 401 }] }]);
    const s = await rig({ jev: TELL, anthropic });
    await typed(s);
    expect(anthropic.calls.length).toBe(1);
    for (let i = 0; i < 5; i += 1) {
      await s.clock.advance(50_000);
      await typed(s);
    }
    expect(anthropic.calls.length).toBe(1);
    expect(errors(s.events)).toEqual(Array(6).fill('resting'));
    await s.clock.advance(REST_MS);
    await typed(s);
    expect(anthropic.calls.length).toBe(2);
    expect(errors(s.events)).toEqual(Array(7).fill('resting'));
  });

  it('asks the judge nothing either while it rests', async () => {
    const anthropic = claudeStreams([{ steps: [{ fail: 403 }] }]);
    const s = await rig({ jev: TELL, anthropic });
    await typed(s);
    const judged = s.fetch.jevCalls.length;
    await s.clock.advance(60_000);
    await typed(s);
    expect(s.fetch.jevCalls.length).toBe(judged);
  });
});

describe('what may pass keeps the cards it has', () => {
  it('a 500: a second request, and the engine card', async () => {
    const anthropic = claudeStreams([{ steps: [{ fail: 500 }] }]);
    const s = await rig({ jev: TELL, anthropic });
    await typed(s);
    expect(anthropic.calls.length).toBe(2);
    expect(errors(s.events)).toEqual(['engine']);
  });

  it('a 400 that is not about the key or the balance: the engine card, and the next line asks again', async () => {
    const anthropic = refusing(400, 'invalid_request_error', 'max_tokens: field required');
    const s = await rig({ jev: TELL, anthropic });
    await typed(s);
    expect(errors(s.events)).toEqual(['engine']);
    const before = anthropic.calls;
    await typed(s);
    expect(anthropic.calls).toBeGreaterThan(before);
  });

  it('a rate limit: tried once more, and the engine card', async () => {
    const anthropic = claudeStreams([{ steps: [{ fail: 429 }] }]);
    const s = await rig({ jev: TELL, anthropic });
    await typed(s);
    expect(errors(s.events)).toEqual(['engine']);
  });
});

describe('the judge says the credit is spent (402)', () => {
  it('a typed line is told Fidget is resting, and the writer is not asked', async () => {
    const anthropic = claudeStreams([{ steps: [{ text: "I'm ten minutes late." }] }]);
    let judge = 0;
    const credit = (async () => { judge += 1; return new Response(null, { status: 402 }); }) as unknown as typeof fetch;
    const s = await rig({ jev: TELL, anthropic, deps: { fetch: credit } });
    await typed(s);
    expect(errors(s.events)).toEqual(['resting']);
    const asked = judge;
    await s.clock.advance(60_000);
    await typed(s);
    expect(judge).toBe(asked);
    expect(anthropic.calls.length).toBe(0);
    expect(errors(s.events)).toEqual(['resting', 'resting']);
  });
});

describe('speech to text says the quota is spent or the key is refused', () => {
  for (const type of ['quota_exceeded', 'auth_error']) {
    it(`${type}: the lens is told Fidget is resting, and no new socket opens for five minutes`, async () => {
      let opens = 0;
      const connect = async (): Promise<SocketLike> => {
        opens += 1;
        const on: Record<string, ((e: { data?: unknown }) => void)[]> = {};
        const sock: SocketLike = {
          send: () => {},
          close: () => {},
          addEventListener: (t: string, fn: (e: { data?: unknown }) => void) => { (on[t] ??= []).push(fn); },
        };
        setTimeout(() => { for (const fn of on.message ?? []) fn({ data: JSON.stringify({ message_type: type, error: 'no' }) }); }, 0);
        return sock;
      };
      const s = await rig({ anthropic: claudeStreams([{ steps: [{ text: 'x' }] }]), connect });
      const frame = new Uint8Array(3200).fill(7);
      for (let ms = 0; ms < 120_000; ms += 500) {
        s.session.onAudio(frame);
        await s.clock.advance(500);
      }
      await flush();
      expect(opens).toBe(1);
      expect(errors(s.events)).toEqual(['resting']);
    });
  }
});
