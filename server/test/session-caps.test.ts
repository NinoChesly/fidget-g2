// The session's own bounds on the hosted server: how many writer requests one session may start, what each one spent, told to
// the sample inbox's meter once it is over (also when the socket closed while it ran), a sample hello on a day already spent,
// and taps and nudges spaced. And one socket's bound on its text frames, and its close once its session's renewal has had its time.

import { describe, expect, it } from 'vitest';
import type { Pledge, ServerEvent } from '@fidget/shared';
import { PRESS_GAP_MS, Session, type SessionDeps } from '../src/engine/session';
import { FrameGate, RenewGrace } from '../src/meter';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { NOW, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] };
const ACCOUNT = { ...HELLO, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef0123' };
const WORLD: JevScript['judge'] = { for_fidget: 0.2, verb: 'ask', person: 'none', about: 'world' };
const say = (text: string) => JSON.stringify({ t: 'say', text });
const errors = (events: ServerEvent[]) => events.filter((e) => e.t === 'error');
const answers = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'answer' ? [e.text] : []));
// A new message long enough to get a gist: from Leo, one of the sample's invented people.
const LONG = 'Hey, quick one before tonight: are we still on for dinner at eight, and should I bring the wine or the dessert? Let me know.';

/** A writer whose every request writes `text`, reporting `input` tokens as its message starts and `output` tokens as it ends. */
function spendingAnthropic(text: string, input: number, output: number): AnthropicLike & { calls: Record<string, unknown>[] } {
  const calls: Record<string, unknown>[] = [];
  return {
    calls,
    beta: {
      messages: {
        stream(params): StreamLike {
          calls.push(params);
          return {
            async *[Symbol.asyncIterator]() {
              const start = { type: 'message_start', message: { usage: { input_tokens: input, output_tokens: 1 } } };
              yield start;
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
              const end = { type: 'message_delta', usage: { output_tokens: output } };
              yield end;
            },
            finalMessage: async () => ({ stop_reason: 'end_turn' }),
          };
        },
      },
    },
  };
}

/** A writer whose every request reports `input` tokens as its message starts, then writes nothing until it is stopped. */
function holdingAnthropic(input: number): AnthropicLike & { calls: Record<string, unknown>[] } {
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
              const start = { type: 'message_start', message: { usage: { input_tokens: input, output_tokens: 1 } } };
              yield start;
              await new Promise<void>((resolve) => {
                if (signal?.aborted) resolve();
                else signal?.addEventListener('abort', () => resolve(), { once: true });
              });
              throw Object.assign(new Error('aborted'), { name: 'AbortError' });
            },
            finalMessage: async () => ({ stop_reason: 'end_turn' }),
          };
        },
      },
    },
  };
}

async function rig(o: {
  hello?: Record<string, unknown>; streamsMax?: number; claudeAllowed?: (tokens: number) => Promise<boolean>;
  anthropic?: AnthropicLike & { calls: Record<string, unknown>[] };
} = {}) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const script: JevScript = { judge: WORLD };
  const fetch = jevFetch(script);
  const anthropic = o.anthropic ?? spendingAnthropic('About 330 metres tall.', 780, 40);
  const told: number[] = [];
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 9000, hedgeMs: 60_000, jevAllowed: async () => true,
    claudeAllowed: o.claudeAllowed ?? (async (tokens) => { told.push(tokens); return true; }),
    ...(o.streamsMax !== undefined ? { streamsMax: o.streamsMax } : {}),
    makeInbox: (h) => recordingInbox(clock.now, {}, { ...(h.arrived ? { arrived: true } : {}), ...(h.arrive ? { arrive: h.arrive } : {}) }),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify(o.hello ?? HELLO));
  return { session, events, clock, fetch, anthropic, script, told };
}

describe('the writer requests one session may start', () => {
  it('end the session as a spent sample day does once one more would pass the bound, and that one never goes out', async () => {
    const s = await rig({ streamsMax: 2 });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await s.session.onText(say('How tall is Big Ben?'));
    expect(answers(s.events)).toHaveLength(2);
    expect(errors(s.events)).toEqual([]);
    await s.session.onText(say('How tall is the Space Needle?'));
    await flush();
    expect(s.anthropic.calls).toHaveLength(2);
    expect(errors(s.events)).toEqual([{ t: 'error', kind: 'off' }]);
    expect(answers(s.events)).toHaveLength(2);
    const judged = s.fetch.jevCalls.length;
    await s.session.onText(say('How tall is the CN Tower?'));
    expect(s.fetch.jevCalls).toHaveLength(judged);
    expect(s.anthropic.calls).toHaveLength(2);
  });

  it('bound a session on the wearer\'s own key too', async () => {
    const s = await rig({ hello: ACCOUNT, streamsMax: 1 });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await s.session.onText(say('How tall is Big Ben?'));
    await flush();
    expect(s.anthropic.calls).toHaveLength(1);
    expect(errors(s.events)).toEqual([{ t: 'error', kind: 'off' }]);
  });

  it('have no bound when none is given', async () => {
    const s = await rig();
    for (let i = 0; i < 5; i += 1) await s.session.onText(say(`How tall is tower number ${i + 1}?`));
    expect(s.anthropic.calls).toHaveLength(5);
    expect(errors(s.events)).toEqual([]);
  });
});

describe('what each writer request spent', () => {
  it('is told to the sample inbox\'s meter once the request is over: its input, and its output five times over', async () => {
    const s = await rig();
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.told).toEqual([780 + 5 * 40]);
  });

  it('is never waited for: the answer comes while the meter has not said a word', async () => {
    const asked: number[] = [];
    const s = await rig({ claudeAllowed: (tokens) => { asked.push(tokens); return new Promise<boolean>(() => {}); } });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await s.session.onText(say('How tall is Big Ben?'));
    expect(answers(s.events)).toHaveLength(2);
    expect(asked).toEqual([980, 980]);
  });

  it('ends the session once the meter says the writer\'s caps are reached', async () => {
    const s = await rig({ claudeAllowed: async () => false });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(errors(s.events)).toEqual([{ t: 'error', kind: 'off' }]);
    const judged = s.fetch.jevCalls.length;
    await s.session.onText(say('How tall is Big Ben?'));
    expect(s.fetch.jevCalls).toHaveLength(judged);
    expect(s.anthropic.calls).toHaveLength(1);
  });

  it('is told for a request still running when the socket closes: what it had reported by then', async () => {
    const anthropic = holdingAnthropic(780);
    const s = await rig({ anthropic });
    void s.session.onText('{"t":"now"}');
    await flush();
    expect(anthropic.calls).toHaveLength(1);
    expect(s.told).toEqual([]);
    s.session.close();   // what the session's object does once the socket ends
    await flush();
    expect(s.told).toEqual([780 + 5 * 1]);
  });

  it('is told for each request a hello\'s new message started, when the socket closes while they run', async () => {
    const anthropic = holdingAnthropic(780);
    const arrive = { chat: 's_leo', text: LONG, afterMs: 0 };
    const s = await rig({ anthropic, hello: { ...HELLO, picked: 'all', arrived: true, arrive } });
    await s.clock.advance(0);
    expect(anthropic.calls).toHaveLength(2);   // the promise reading of Leo's message, and its gist
    s.session.close();
    await flush();
    expect(s.told).toEqual([785, 785]);
    expect(s.events.filter((e) => e.t === 'error')).toEqual([]);
  });

  it('is told after the socket closed even when the meter then refuses, and the closed session says nothing more', async () => {
    const anthropic = holdingAnthropic(780);
    const asked: number[] = [];
    const s = await rig({ anthropic, claudeAllowed: async (tokens) => { asked.push(tokens); return false; } });
    void s.session.onText('{"t":"now"}');
    await flush();
    const said = s.events.length;
    s.session.close();
    await flush();
    expect(asked).toEqual([785]);
    expect(s.events).toHaveLength(said);
  });

  it('is never told on the wearer\'s own key', async () => {
    const s = await rig({ hello: ACCOUNT });
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await flush();
    expect(answers(s.events)).toEqual(['About 330 metres tall.']);
    expect(s.told).toEqual([]);
  });

  it('is never told on the wearer\'s own key, also for a request the socket\'s close stopped', async () => {
    const anthropic = holdingAnthropic(780);
    const s = await rig({ hello: ACCOUNT, anthropic });
    void s.session.onText('{"t":"now"}');
    await flush();
    expect(anthropic.calls).toHaveLength(1);
    s.session.close();
    await flush();
    expect(s.told).toEqual([]);
  });
});

describe('a sample hello on a spent day', () => {
  async function opened(spent: () => Promise<boolean>, hello: Record<string, unknown> = HELLO) {
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    const fetch = jevFetch({ judge: WORLD });
    const anthropic = spendingAnthropic('About 330 metres tall.', 780, 40);
    let asked = 0;
    let inboxes = 0;
    const session = new Session({
      anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear, newId: () => 'd1',
      sampleOff: false, callBudget: 9000, hedgeMs: 60_000, jevAllowed: async () => true,
      sampleSpent: () => { asked += 1; return spent(); },
      makeInbox: () => { inboxes += 1; return recordingInbox(clock.now); },
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
    });
    await session.onText(JSON.stringify(hello));
    return { session, events, fetch, anthropic, clock, asked: () => asked, inboxes: () => inboxes };
  }

  it('gets off at once, before any card: nothing is read, heard or judged, and nothing that follows is taken', async () => {
    const s = await opened(async () => true);
    expect(s.events).toEqual([{ t: 'error', kind: 'off' }]);
    expect(s.inboxes()).toBe(0);
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await s.session.onText('{"t":"now"}');
    await s.clock.advance(60_000);
    expect(s.events).toEqual([{ t: 'error', kind: 'off' }]);
    expect(s.fetch.jevCalls).toHaveLength(0);
    expect(s.anthropic.calls).toHaveLength(0);
  });

  it('is asked only of the sample inbox, and a day not spent, or a meter that cannot say, opens as before', async () => {
    const account = await opened(async () => true, ACCOUNT);
    expect(account.asked()).toBe(0);
    expect(account.events[0]).toMatchObject({ t: 'ready', mode: 'account' });
    const open = await opened(async () => false);
    expect(open.asked()).toBe(1);
    expect(open.events[0]).toMatchObject({ t: 'ready', mode: 'sample' });
    const broken = await opened(async () => { throw new Error('meter down'); });
    expect(broken.events[0]).toMatchObject({ t: 'ready', mode: 'sample' });
  });
});

describe('one socket\'s text frames', () => {
  it('pass up to the bound in any minute; past it they are dropped until the oldest is a minute old', () => {
    const gate = new FrameGate(120);
    for (let i = 0; i < 120; i += 1) expect(gate.allow(say(`Line ${i}`), 1_000 + i * 100)).toBe(true);
    expect(gate.allow(say('One too many'), 20_000)).toBe(false);
    expect(gate.allow('{"t":"drop"}', 60_999)).toBe(false);
    expect(gate.allow('{"t":"drop"}', 61_000)).toBe(true);
    expect(gate.allow('{"t":"drop"}', 61_001)).toBe(false);
  });

  it('never count nor drop one that says whose voice the audio is in, and count anything else, whatever it holds', () => {
    const gate = new FrameGate(2);
    expect(gate.allow('{"t":"hold","on":true}', 0)).toBe(true);
    expect(gate.allow('not json', 1)).toBe(true);
    for (let i = 0; i < 500; i += 1) expect(gate.allow(JSON.stringify({ t: 'voice', who: i % 2 === 0 ? 'other' : 'self' }), 2 + i)).toBe(true);
    expect(gate.allow('{"t":"hold","on":false}', 600)).toBe(false);
    expect(gate.allow(say('{"t":"voice","who":"other"}'), 601)).toBe(false);
    expect(gate.allow(`{"t":"voice","who":"other","x":"${'y'.repeat(80)}"}`, 602)).toBe(false);
  });
});

describe('taps and nudges', () => {
  const NOW_ASK = '{"t":"now"}';
  const ANNA = { name: 'Anna Virtanen', network: 'telegram', chat: 's_anna', others: 0 };
  const OWED: Pledge = { id: 'p1', text: 'Anna brings your charger back tomorrow.', mine: false, name: 'Anna', person: ANNA, due: '2026-11-25T09:00:00+02:00', at: '2026-11-24T17:00:00+02:00', from: 'message' };

  it('go to work at most once in two seconds: one that comes sooner waits for them, and then goes', async () => {
    const s = await rig();
    expect(PRESS_GAP_MS).toBe(2_000);
    await s.session.onText(NOW_ASK);
    expect(s.anthropic.calls).toHaveLength(1);
    await s.clock.advance(500);
    const second = s.session.onText(NOW_ASK);
    await s.clock.advance(1_499);
    expect(s.anthropic.calls).toHaveLength(1);
    await s.clock.advance(1);
    await second;
    expect(s.anthropic.calls).toHaveLength(2);
    expect(answers(s.events)).toHaveLength(2);
    await s.clock.advance(2_000);
    await s.session.onText(NOW_ASK);
    expect(s.anthropic.calls).toHaveLength(3);
  });

  it('in a burst reach the writer twice: the first at once, the newest once its gap is up, and none of the rest', async () => {
    const s = await rig();
    const taps: Promise<void>[] = [];
    for (let i = 0; i < 20; i += 1) {
      taps.push(s.session.onText(NOW_ASK));
      await s.clock.advance(50);
    }
    await s.clock.advance(5_000);
    expect(s.anthropic.calls).toHaveLength(2);
    expect(answers(s.events)).toHaveLength(2);
    await Promise.all(taps.slice(0, 1).concat(taps.slice(-1)));
  });

  it('never go once a drop came while they waited', async () => {
    const s = await rig();
    await s.session.onText(NOW_ASK);
    void s.session.onText(NOW_ASK);
    await s.clock.advance(100);
    await s.session.onText('{"t":"drop"}');
    await s.clock.advance(5_000);
    expect(s.anthropic.calls).toHaveLength(1);
  });

  it('share one gap: a nudge right after a tap waits for it, and still writes its draft', async () => {
    const s = await rig();
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [OWED] }));
    await s.session.onText(NOW_ASK);
    const nudge = s.session.onText(JSON.stringify({ t: 'nudge', id: 'p1' }));
    await flush();
    expect(s.anthropic.calls).toHaveLength(1);
    await s.clock.advance(PRESS_GAP_MS);
    await nudge;
    expect(s.anthropic.calls).toHaveLength(2);
    expect(s.events.filter((e) => e.t === 'draft')).toHaveLength(1);
  });

  it('that ask for nothing to be written are answered at once, gap or not', async () => {
    const s = await rig();
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [{ ...OWED, mine: true }] }));
    await s.session.onText(NOW_ASK);
    await s.session.onText(JSON.stringify({ t: 'nudge', id: 'p1' }));
    await s.session.onText(JSON.stringify({ t: 'nudge', id: 'p9' }));
    expect(s.events.filter((e) => e.t === 'dismiss')).toEqual([{ t: 'dismiss', why: 'dropped' }, { t: 'dismiss', why: 'dropped' }]);
  });
});

describe('a socket whose session asked to be renewed', () => {
  function grace() {
    const clock = fakeClock(NOW);
    let closes = 0;
    const g = new RenewGrace(45_000, { set: clock.set, clear: clock.clear }, () => { closes += 1; });
    return { g, clock, closes: () => closes };
  }

  it('closes 45 seconds after the renew, and nothing else starts the wait', async () => {
    const r = grace();
    for (const e of [{ t: 'ready' }, { t: 'answer' }, { t: 'error' }]) r.g.saw(e);
    await r.clock.advance(600_000);
    expect(r.closes()).toBe(0);
    r.g.saw({ t: 'renew' });
    await r.clock.advance(44_999);
    expect(r.closes()).toBe(0);
    r.g.saw({ t: 'renew' });   // a later renew does not start the wait over
    await r.clock.advance(1);
    expect(r.closes()).toBe(1);
    await r.clock.advance(600_000);
    expect(r.closes()).toBe(1);
  });

  it('is not closed again once the socket ended in the meantime, as the lens ends it on its new socket\'s ready', async () => {
    const r = grace();
    r.g.saw({ t: 'renew' });
    await r.clock.advance(1_500);
    r.g.end();
    await r.clock.advance(600_000);
    expect(r.closes()).toBe(0);
    expect(r.clock.pending()).toBe(0);
  });
});
