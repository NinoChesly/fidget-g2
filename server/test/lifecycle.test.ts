// A session's life: how it opens when the wearer's inbox is down for a moment, a card the wearer keeps, the menu's Off the
// record, a hush told again after a ready, and when it asks to be renewed. Fakes only: nothing here touches the network.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseClientMessage, type ServerEvent } from '@fidget/shared';
import { createCheslyInbox } from '../src/inbox/chesly';
import { SESSION_LIFE_MS, Session, type SessionDeps } from '../src/engine/session';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { systemFor } from '../src/writer/prompts';
import { fake } from './fake-fetch';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const say = (text: string) => JSON.stringify({ t: 'say', text });
const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
const RECORD_OFF = JSON.stringify({ t: 'record', off: true });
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

/** A request's words as they grow; hold: they wait for release(). */
type Line = { words: string[]; hold?: boolean };
const KINDS = ['pledge', 'reply', 'tell', 'ask', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'promises', 'nudge', 'confirm'] as const;

/** A writer client whose requests answer by the kind of job (its system prompt), each kind's lines in order, the last repeating. */
function byKind(lines: Partial<Record<(typeof KINDS)[number], Line[]>>) {
  const used: Record<string, number> = {};
  const calls: { kind: string }[] = [];
  let waiting: (() => void)[] = [];
  const stream = (line: Line, signal?: AbortSignal): StreamLike => ({
    async *[Symbol.asyncIterator]() {
      if (line.hold) await new Promise<void>((resolve) => waiting.push(resolve));
      let sent = '';
      for (const w of line.words) {
        if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: w.slice(sent.length) } };
        sent = w;
      }
    },
    finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: line.words.at(-1) ?? '' }] }),
  });
  const client: AnthropicLike & { calls: { kind: string }[]; release(): void } = {
    calls,
    release: () => { const w = waiting; waiting = []; w.forEach((go) => go()); },
    beta: {
      messages: {
        stream: (params, options) => {
          const kind = KINDS.find((k) => params.system === systemFor(k)) ?? 'unknown';
          calls.push({ kind });
          const list = lines[kind as (typeof KINDS)[number]];
          if (!list || list.length === 0) return stream({ words: kind === 'pledge' ? ['Skip.'] : [] }, options?.signal);
          const i = Math.min(used[kind] ?? 0, list.length - 1);
          used[kind] = (used[kind] ?? 0) + 1;
          return stream(list[i], options?.signal);
        },
      },
    },
  };
  return client;
}

/** A session on the sample inbox, whose first new message has come, on a clock that moves only when the test moves it. */
async function sampleSession(given: JevScript & { hello?: Record<string, unknown>; lines?: Parameters<typeof byKind>[0]; callBudget?: number } = {}) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = byKind(script.lines ?? {});
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: script.callBudget ?? 1000, hedgeMs: 60_000, jevAllowed: async () => true,
    makeInbox: (h) => recordingInbox(clock.now, {}, { ...(h.arrived ? { arrived: true } : {}), ...(h.arrive ? { arrive: h.arrive } : {}) }),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', arrived: true, ...script.hello }));
  return { session, events, clock, anthropic, script, calls: (kind: string) => anthropic.calls.filter((c) => c.kind === kind) };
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

describe('a card the wearer keeps', () => {
  const ASKED = 'What did Sophia say the cabin wifi password is?';
  const scene = () => sampleSession({
    hello: { arrive: { chat: 's_leo', text: 'Squash at five?', afterMs: 3_000 } },
    judge: { for_fidget: 0.9, verb: 'ask', person: 's_sophia' },
    scan: { 'The wifi password at the cabin is pinecone42': 0.9 },
    lines: { ask: [{ words: ['from: 2\nThe wifi password is pinecone42.'] }] },
  });

  /** When, after `from`, Leo's message takes the lens; -1 when it has not within 30 s. */
  async function leoAt(s: Awaited<ReturnType<typeof scene>>, from: number): Promise<number> {
    for (let i = 0; i < 120; i += 1) {
      if (of(s.events, 'incoming').length > 0) return s.clock.now().getTime() - from;
      await s.clock.advance(250);
    }
    return -1;
  }

  it('holds a waiting new message back for the kept card\'s new time to read, not its first', async () => {
    const s = await scene();
    const t0 = s.clock.now().getTime();
    await s.session.onText(say(ASKED));
    await flush();
    expect(of(s.events, 'answer')).toEqual([expect.objectContaining({ text: 'The wifi password is pinecone42.' })]);
    await s.clock.advance(6_000);                        // Leo wrote at 3 s: he waits for the answer's time to read
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'keep' })); // the wearer taps at 6 s: 8 s to read and the lens's 1 s, from then
    expect(await leoAt(s, t0)).toBe(15_000);
    expect(of(s.events, 'incoming')[0]).toMatchObject({ person: { chat: 's_leo' }, message: { text: 'Squash at five?' } });
  });

  it('control: with no tap, Leo\'s message comes when the answer\'s first time to read ends', async () => {
    const s = await scene();
    const t0 = s.clock.now().getTime();
    await s.session.onText(say(ASKED));
    await flush();
    expect(await leoAt(s, t0)).toBe(8_000);
  });
});

describe('the menu\'s Off the record', () => {
  /** The events after the session said it went off the record. */
  const afterOff = (events: ServerEvent[]) => events.slice(events.findIndex((e) => e.t === 'offrecord') + 1);

  it('stops a whisper overheard just before: no whisper and no answer light the lens after it', async () => {
    const s = await sampleSession({
      judge: { for_fidget: 0.2, verb: 'none', person: 'none', answerable: 0.9 },
      lines: { whisper: [{ words: ['1989.'], hold: true }] },
    });
    void s.session.onText(heard('What year did the Berlin wall fall?'));
    await flush();
    expect(s.calls('whisper')).toHaveLength(1);
    await s.session.onText(RECORD_OFF);
    s.anthropic.release();
    await s.clock.advance(10_000);
    expect(of(s.events, 'offrecord')).toEqual([{ t: 'offrecord', off: true }]);
    expect(afterOff(s.events).filter((e) => e.t === 'whisper' || e.t === 'words' || e.t === 'answer')).toEqual([]);
  });

  it('stops an overheard question about someone\'s messages that is being written: no card answer after it', async () => {
    const s = await sampleSession({
      judge: { for_fidget: 0.9, verb: 'ask', person: 's_sophia' },
      scan: { 'The wifi password at the cabin is pinecone42': 0.9 },
      lines: { ask: [{ words: ['from: 2\nThe wifi password is pinecone42.'], hold: true }] },
    });
    void s.session.onText(heard('What did Sophia say the cabin wifi password is?'));
    await flush();
    expect(s.calls('ask')).toHaveLength(1);
    await s.session.onText(RECORD_OFF);
    s.anthropic.release();
    await s.clock.advance(10_000);
    expect(of(afterOff(s.events), 'answer')).toEqual([]);
    expect(of(afterOff(s.events), 'words')).toEqual([]);
  });

  it('stops a typed question being answered too, as the spoken command does', async () => {
    const s = await sampleSession({
      judge: { for_fidget: 0.9, verb: 'ask', person: 's_sophia' },
      scan: { 'The wifi password at the cabin is pinecone42': 0.9 },
      lines: { ask: [{ words: ['from: 2\nThe wifi password is pinecone42.'], hold: true }] },
    });
    void s.session.onText(say('What did Sophia say the cabin wifi password is?'));
    await flush();
    await s.session.onText(RECORD_OFF);
    s.anthropic.release();
    await s.clock.advance(10_000);
    expect(of(afterOff(s.events), 'answer')).toEqual([]);
  });

  it('control: a promise overheard the same way is dropped, as before', async () => {
    const s = await sampleSession({
      judge: { for_fidget: 0.2, verb: 'none', person: 'none', pledge: 0.9 },
      lines: { pledge: [{ words: ['Send Leo the deck.\nwho: Leo\ndue: none\nowed: them'], hold: true }] },
    });
    void s.session.onText(heard('I will send Leo the deck tonight.'));
    await flush();
    await s.session.onText(RECORD_OFF);
    s.anthropic.release();
    await s.clock.advance(10_000);
    expect(afterOff(s.events).filter((e) => e.t === 'pledging' || e.t === 'pledge')).toEqual([]);
  });

  it('stops nothing when it comes again off the record, as the app says it after every ready: a typed question is still answered', async () => {
    const s = await sampleSession({
      judge: { for_fidget: 0.9, verb: 'ask', person: 's_sophia' },
      scan: { 'The wifi password at the cabin is pinecone42': 0.9 },
      lines: { ask: [{ words: ['from: 2\nThe wifi password is pinecone42.'], hold: true }] },
    });
    await s.session.onText(RECORD_OFF);
    void s.session.onText(say('What did Sophia say the cabin wifi password is?'));
    await flush();
    await s.session.onText(RECORD_OFF);
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'answer')).toEqual([expect.objectContaining({ text: 'The wifi password is pinecone42.' })]);
  });
});

describe('a hush', () => {
  const BERLIN = 'What year did the Berlin wall fall?';
  const scene = () => sampleSession({
    judge: { for_fidget: 0.2, verb: 'none', person: 'none', answerable: 0.9 },
    lines: { whisper: [{ words: ['1989.'] }] },
  });
  const whispers = (events: ServerEvent[]) => events.filter((e) => e.t === 'whisper' || (e.t === 'answer' && e.quiet === true));

  it('ends when the wearer\'s hush ends, though a change of voices at 4 minutes brought a ready and the app told it again', async () => {
    const s = await scene();
    await s.session.onText(JSON.stringify({ t: 'hush' }));                      // the wearer swipes a whisper away: 5 minutes
    await s.clock.advance(4 * 60_000);
    await s.session.onText(JSON.stringify({ t: 'voices', mode: 'all' }));        // the phone page's voices switch
    expect(of(s.events, 'ready')).toHaveLength(2);
    await s.session.onText(JSON.stringify({ t: 'hush', forMs: 60_000 }));        // the app: what is left of the hush
    await s.clock.advance(2 * 60_000);                                          // 6 minutes after the swipe
    await s.session.onText(heard(BERLIN));
    await flush();
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: BERLIN },
      { t: 'answer', text: '1989.', person: null, source: null, quiet: true },
    ]);
  });

  it('keeps him quiet for what it says is left, and no longer', async () => {
    const s = await scene();
    await s.session.onText(JSON.stringify({ t: 'hush', forMs: 90_000 }));
    await s.clock.advance(80_000);
    await s.session.onText(heard(BERLIN));
    await s.clock.advance(5_000);
    expect(whispers(s.events)).toEqual([]);
    const t = await scene();
    await t.session.onText(JSON.stringify({ t: 'hush', forMs: 90_000 }));
    await t.clock.advance(95_000);
    await t.session.onText(heard(BERLIN));
    await flush();
    expect(whispers(t.events)).toHaveLength(2);
  });

  it('lasts five minutes when it says nothing more, as a swipe sends it', async () => {
    const s = await scene();
    await s.session.onText(JSON.stringify({ t: 'hush' }));
    await s.clock.advance(4 * 60_000 + 50_000);
    await s.session.onText(heard(BERLIN));
    await s.clock.advance(5_000);
    expect(whispers(s.events)).toEqual([]);
    const t = await scene();
    await t.session.onText(JSON.stringify({ t: 'hush' }));
    await t.clock.advance(5 * 60_000 + 10_000);
    await t.session.onText(heard(BERLIN));
    await flush();
    expect(whispers(t.events)).toHaveLength(2);
  });

  it('is read off the wire with its time left: more than nothing, five minutes at most, whole milliseconds', () => {
    expect(parseClientMessage('{"t":"hush"}')).toEqual({ t: 'hush' });
    expect(parseClientMessage('{"t":"hush","forMs":60000}')).toEqual({ t: 'hush', forMs: 60_000 });
    expect(parseClientMessage('{"t":"hush","forMs":1.2}')).toEqual({ t: 'hush', forMs: 2 });
    expect(parseClientMessage('{"t":"hush","forMs":86400000}')).toEqual({ t: 'hush', forMs: 300_000 });
    for (const bad of ['0', '-5', '"60000"', 'null', '1e999', '[60000]']) expect(parseClientMessage(`{"t":"hush","forMs":${bad}}`)).toBeNull();
  });
});

describe('a renewal', () => {
  const HOLD_ON = JSON.stringify({ t: 'hold', on: true });
  const HOLD_OFF = JSON.stringify({ t: 'hold', on: false });

  it('waits while the wearer holds the temple as the two hours run out, and comes once the hold\'s line is done', async () => {
    const s = await sampleSession({ hello: { listen: 'hold' } });
    await s.clock.advance(SESSION_LIFE_MS - 1_000);
    await s.session.onText(HOLD_ON);                     // he presses to ask something
    await s.clock.advance(2_000);                        // the first words are still on their way to speech to text
    expect(of(s.events, 'renew')).toEqual([]);
    await s.clock.advance(60_000);                       // a long press
    expect(of(s.events, 'renew')).toEqual([]);
    await s.session.onText(HOLD_OFF);
    await s.session.heard('What time is it in Tokyo?', true, 'self');   // the held line, judged dark here
    await flush();
    expect(of(s.events, 'renew')).toHaveLength(1);
  });

  it('waits while the line of a hold that just ended may still come, and comes when that wait is over', async () => {
    const s = await sampleSession({ hello: { listen: 'hold' } });
    await s.clock.advance(SESSION_LIFE_MS - 3_000);
    await s.session.onText(HOLD_ON);
    await s.clock.advance(1_000);
    await s.session.onText(HOLD_OFF);                    // released with nothing heard yet: its line may still come for 5 s
    await s.clock.advance(4_000);                        // the two hours are up meanwhile
    expect(of(s.events, 'renew')).toEqual([]);
    await s.clock.advance(1_000);
    expect(of(s.events, 'renew')).toHaveLength(1);
  });

  it('control: with no hold, it comes when the two hours are up', async () => {
    const s = await sampleSession({ hello: { listen: 'hold' } });
    await s.clock.advance(SESSION_LIFE_MS - 1);
    expect(of(s.events, 'renew')).toEqual([]);
    await s.clock.advance(1);
    expect(of(s.events, 'renew')).toHaveLength(1);
  });
});
