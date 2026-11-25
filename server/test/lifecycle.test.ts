// A session's life: how it opens when the wearer's inbox is down for a moment. Fakes only: nothing here touches the network.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { createCheslyInbox } from '../src/inbox/chesly';
import { Session, type SessionDeps } from '../src/engine/session';
import { fake } from './fake-fetch';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder } from './fakes';

const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const CHATS = { chats: [
  { id: 'chat_mia', network: 'telegram', name: 'Mia Korhonen', type: 'dm', last_message_at: '2026-11-24T15:00:00Z', is_archived: false, is_message_request: false },
  { id: 'chat_leo', network: 'discord', name: 'Leo Salminen', type: 'dm', last_message_at: '2026-11-23T10:00:00Z', is_archived: false, is_message_request: false },
], next_cursor: null };
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));

afterEach(() => {
  vi.useRealTimers();
});

/** The Chesly API as a session meets it: /v1/chats answers from `chats` in order (the last repeats); the event stream waits until it ends. */
function cheslyApi(chats: { status: number; json?: unknown }[]) {
  const asked: string[] = [];
  const queue = [...chats];
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    asked.push(url);
    if (url.includes('/v1/events/stream')) {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
      });
    }
    const a = queue.length > 1 ? queue.shift()! : queue[0];
    return new Response(a.json === undefined ? null : JSON.stringify(a.json), { status: a.status, headers: { 'content-type': 'application/json' } });
  };
  return { fetch: f as typeof fetch, asked, names: () => asked.filter((u) => u.endsWith('/v1/chats?sort=recent&limit=50')).length };
}

/** A session opened on an account, whose inbox is the Chesly one over `api`, as the server builds it, with its waits recorded. */
async function accountSession(api: ReturnType<typeof cheslyApi>) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const waits: number[] = [];
  const deps: SessionDeps = {
    anthropic: fakeAnthropic([{ words: [] }]), jevKey: 'jk_test', fetch: jevFetch({}, api.fetch), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => 'd1', sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true,
    makeInbox: (h, counted) => createCheslyInbox({ key: h.cheslyKey ?? '', fetch: counted, wait: async (ms) => { waits.push(ms); } }),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef0123', listen: 'always', zone: 'Europe/Helsinki' }));
  await flush();
  return { session, events, waits, clock };
}

describe('the names a session opens with', () => {
  const recorded = () => {
    const waits: number[] = [];
    return { waits, wait: async (ms: number) => { waits.push(ms); } };
  };

  it('are asked for again after a moment of downtime', async () => {
    const w = recorded();
    const { fetch, calls } = fake([{ status: 503 }, { status: 200, json: CHATS }]);
    expect(await createCheslyInbox({ key: 'k', fetch, wait: w.wait }).names()).toEqual(['Mia Korhonen', 'Leo Salminen']);
    expect(calls).toHaveLength(2);
    expect(w.waits).toEqual([500]);
  });

  it('are given up after three tries, 500 and 1,500 ms apart, for any failure that may pass', async () => {
    const w = recorded();
    const { fetch, calls } = fake([{ status: 503 }, { throws: true }, { status: 502 }]);
    await expect(createCheslyInbox({ key: 'k', fetch, wait: w.wait }).names()).rejects.toMatchObject({ kind: 'down' });
    expect(calls).toHaveLength(3);
    expect(w.waits).toEqual([500, 1_500]);
  });

  it('wait as long as a limit asks, up to five seconds, and are given up at once on a longer one', async () => {
    const w = recorded();
    const short = fake([{ status: 429, json: { code: 'rate_limited', retry_after: 2 } }, { status: 200, json: CHATS }]);
    expect(await createCheslyInbox({ key: 'k', fetch: short.fetch, wait: w.wait }).names()).toHaveLength(2);
    expect(w.waits).toEqual([2_000]);
    const v = recorded();
    const long = fake([{ status: 429, json: { code: 'rate_limited', retry_after: 30 } }]);
    await expect(createCheslyInbox({ key: 'k', fetch: long.fetch, wait: v.wait }).names()).rejects.toMatchObject({ kind: 'limit', retryIn: 30 });
    expect(long.calls).toHaveLength(1);
    expect(v.waits).toEqual([]);
  });

  it('are never asked for again with a refused key, a missing plan or a scope it lacks', async () => {
    for (const [status, kind] of [[401, 'key'], [402, 'plan'], [403, 'scope']] as const) {
      const w = recorded();
      const { fetch, calls } = fake([{ status }]);
      await expect(createCheslyInbox({ key: 'k', fetch, wait: w.wait }).names()).rejects.toMatchObject({ kind });
      expect(calls).toHaveLength(1);
      expect(w.waits).toEqual([]);
    }
  });

  it('wait on a timer when no wait is given', async () => {
    vi.useFakeTimers();
    const { fetch, calls } = fake([{ status: 503 }, { status: 200, json: CHATS }]);
    const names = createCheslyInbox({ key: 'k', fetch }).names();
    await vi.advanceTimersByTimeAsync(499);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(2);
    expect(await names).toHaveLength(2);
  });

  it('are the only call tried again: a turn\'s reads and sends fail at once, as before', async () => {
    const w = recorded();
    const { fetch, calls } = fake([{ status: 503 }, { status: 503 }, { status: 503 }, { status: 503 }]);
    const inbox = createCheslyInbox({ key: 'k', fetch, wait: w.wait });
    await expect(inbox.people('Mia')).rejects.toMatchObject({ kind: 'down' });
    await expect(inbox.recent(8)).rejects.toMatchObject({ kind: 'down' });
    await expect(inbox.messages('chat_mia', 10)).rejects.toMatchObject({ kind: 'down' });
    await expect(inbox.send('chat_mia', 'On my way.', 'd1')).rejects.toMatchObject({ kind: 'down' });
    expect(calls).toHaveLength(4);
    expect(w.waits).toEqual([]);
  });
});

describe('a session that opens while the inbox is down for a moment', () => {
  it('opens once the names come on a later try: ready, the chats for the phone, and no error', async () => {
    const api = cheslyApi([{ status: 503 }, { status: 200, json: CHATS }]);
    const s = await accountSession(api);
    expect(s.events.map((e) => e.t)).toEqual(['ready', 'chats']);
    expect(of(s.events, 'ready')[0]).toMatchObject({ mode: 'account' });
    expect(api.names()).toBe(2);
    expect(s.waits).toEqual([500]);
    s.session.close();
  });

  it('says chesly_down, as before, only when every try failed', async () => {
    const api = cheslyApi([{ status: 503 }]);
    const s = await accountSession(api);
    expect(s.events).toEqual([{ t: 'error', kind: 'chesly_down' }]);
    expect(api.names()).toBe(3);
    expect(s.waits).toEqual([500, 1_500]);
    s.session.close();
  });
});
