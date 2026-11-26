// A renewal the wearer never sees: a session near its limits hands the next one, through the app, what it needs to follow on.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { writeCarry } from '../src/engine/carry';
import { Session, type SessionDeps } from '../src/engine/session';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type InboxScript, type JevScript, type RecordingInbox } from './fakes';

type Options = JevScript & InboxScript & { lines?: { words: string[] }[]; callBudget?: number; picked?: string[] };

const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const DARK_LINE = { for_fidget: 0.1, verb: 'none' as const, person: 'none' };
const WORLD = { ...DARK_LINE, answerable: 0.9, same_talk: 0.9 };
const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
const say = (text: string) => JSON.stringify({ t: 'say', text });
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));
const judgeCalls = (f: ReturnType<typeof jevFetch>) => f.jevCalls.filter((c) => 'verb' in c.questions);
const whispers = (events: ServerEvent[]) => events.filter((e) => e.t === 'whisper' || (e.t === 'answer' && e.quiet));

/** Sessions on one clock, as the app opens them one after another: the first renews early, the next is opened in answer. */
async function rig(given: Options = {}) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const fetch = jevFetch(script);
  const anthropic = fakeAnthropic(script.lines ?? [{ words: [] }]);
  const inboxes: RecordingInbox[] = [];
  const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: script.picked ?? [] };
  let n = 0;
  function open(callBudget: number) {
    const { events, emit } = recorder();
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
      newId: () => { n += 1; return `d${n}`; },
      sampleOff: false, callBudget, hedgeMs: 60_000, jevAllowed: async () => true,
      makeInbox: (h) => {
        const inbox = recordingInbox(clock.now, script, { ...(h.arrived ? { arrived: true } : {}), ...(h.added ? { added: h.added } : {}) });
        inboxes.push(inbox);
        return inbox;
      },
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
    };
    return { session: new Session(deps), events };
  }
  const first = open(script.callBudget ?? 1);
  await first.session.onText(JSON.stringify(hello));
  return {
    clock, fetch, anthropic, script, first, inboxes,
    /** The carry the first session's renew handed over. */
    carry(): string | undefined {
      const renew = of(first.events, 'renew');
      expect(renew).toHaveLength(1);
      return renew[0].carry;
    },
    /** The next session, opened with a carry (the renew's own when none is given, none at all with null); the first one closes. */
    async next(carry?: string | null, more: Record<string, unknown> = {}) {
      const given = carry === undefined ? this.carry() : carry;
      first.session.close();
      const s = open(1_000);
      await s.session.onText(JSON.stringify({ ...hello, ...more, ...(given === null || given === undefined ? {} : { carry: given }) }));
      return s;
    },
  };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('a renewal the wearer never sees', () => {
  it('whispers a friend\'s question right after a renewal, since the wearer spoke just before it', async () => {
    const r = await rig({ judge: DARK_LINE, lines: [{ words: ['In 476.'] }] });
    await r.first.session.onText(heard("I'm reading a book about the Romans at the moment."));
    expect(r.carry()).toBeDefined();
    await r.clock.advance(3_000);
    const next = await r.next();
    r.script.judge = WORLD;
    await next.session.onText(heard('When did the Western Roman Empire fall?', 'other'));
    expect(whispers(next.events)).toEqual([
      { t: 'whisper', asked: 'When did the Western Roman Empire fall?' },
      { t: 'answer', text: 'In 476.', person: null, source: null, quiet: true },
    ]);
    // The judge was told the talk the wearer was in, from the session before.
    expect(JSON.stringify(judgeCalls(r.fetch).at(-1))).toContain('reading a book about the Romans');
  });

  it('leaves that question dark when nothing was carried: the new session never heard the wearer', async () => {
    const r = await rig({ judge: DARK_LINE, lines: [{ words: ['In 476.'] }] });
    await r.first.session.onText(heard("I'm reading a book about the Romans at the moment."));
    await r.clock.advance(3_000);
    const next = await r.next(null);
    r.script.judge = WORLD;
    await next.session.onText(heard('When did the Western Roman Empire fall?', 'other'));
    await flush();
    expect(whispers(next.events)).toEqual([]);
  });

  it('answers a follow-up across a renewal as one, in the style of the answer before', async () => {
    const r = await rig({ judge: WORLD, lines: [{ words: ['Frank Herbert.'] }, { words: ['Denis Villeneuve.'] }] });
    await r.first.session.onText(heard('Who wrote Dune?'));
    expect(r.first.events.at(-2)).toEqual({ t: 'answer', text: 'Frank Herbert.', person: null, source: null, quiet: true });
    await r.clock.advance(3_000);
    const next = await r.next();
    r.script.judge = { ...DARK_LINE, same_talk: 0.9, follows: 0.9 };
    await next.session.onText(heard('And who directed the film?', 'other'));
    expect(judgeCalls(r.fetch).at(-1)?.questions.follows?.instructions).toContain('«Who wrote Dune?»');
    expect(JSON.stringify(r.anthropic.calls.at(-1))).toContain('Frank Herbert.');   // the writer has the question and answer before
    expect(next.events.at(-1)).toEqual({ t: 'answer', text: 'Denis Villeneuve.', person: null, source: null, quiet: true });
  });

  it('sends a spoken reply to the message that was on the lens to its writer', async () => {
    const line = 'On my way, see you in ten!';
    const r = await rig({ judge: DARK_LINE, picked: ['s_mia'], lines: [{ words: [line] }] });
    await r.clock.advance(20_000);
    expect(r.first.events).toContainEqual(expect.objectContaining({ t: 'incoming', person: MIA }));
    await r.clock.advance(2_000);
    const next = await r.next();
    r.script.judge = { ...DARK_LINE, replies: 0.9 };
    await next.session.onText(heard(line));
    expect(judgeCalls(r.fetch).at(-1)?.questions.replies?.instructions).toContain('«I got us the table by the window.»');
    expect(of(next.events, 'draft')).toEqual([expect.objectContaining({ person: MIA, text: line })]);
    await r.clock.advance(60_000);
    expect(of(next.events, 'incoming')).toEqual([]);      // her first new message does not come a second time
  });

  it('finds on the sample inbox what the wearer sent before the renewal, and the reply that came', async () => {
    const r = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: [{ words: ['Running ten minutes late, sorry!'] }] });
    await r.first.session.onText(say('Tell Mia I am ten minutes late.'));
    await r.first.session.onText(JSON.stringify({ t: 'send', draft: of(r.first.events, 'draft')[0].id }));
    expect(r.first.events.at(-1)).toMatchObject({ t: 'sent' });
    expect(of(r.first.events, 'renew')).toEqual([]);      // her reply is owed: the session waits for it before it renews
    await r.clock.advance(5_000);
    const next = await r.next();
    r.script.judge = { for_fidget: 0.97, verb: 'ask', person: 's_mia' };
    await next.session.onText(say('What did I tell Mia?'));
    const asked = JSON.stringify(r.anthropic.calls.at(-1));
    expect(asked).toContain('Running ten minutes late, sorry!');
    const mia = await r.inboxes.at(-1)!.messages('s_mia', 3);
    expect(mia.map((m) => [m.mine, m.text])).toEqual([
      [false, expect.any(String)],
      [true, 'Running ten minutes late, sorry!'],
      [false, 'Are you on your way?'],
    ]);
    expect(r.inboxes.at(-1)!.sends).toEqual([]);           // nothing was sent again
  });

  it('changes nothing with a carry that is malformed, too big or stale', async () => {
    const control = await rig({ judge: DARK_LINE });
    await control.first.session.onText(heard("I'm reading a book about the Romans at the moment."));
    const real = control.carry()!;
    const stale = JSON.stringify({ ...JSON.parse(real), at: NOW.getTime() - 100_000 });
    for (const carry of [null, 'garbage', '{"v":1}', 'x'.repeat(20_000), stale]) {
      const r = await rig({ judge: DARK_LINE, lines: [{ words: ['In 476.'] }] });
      await r.first.session.onText(heard("I'm reading a book about the Romans at the moment."));
      await r.clock.advance(3_000);
      const next = await r.next(carry);
      expect(next.events.map((e) => e.t)).toEqual(['ready', 'chats']);
      r.script.judge = WORLD;
      const mark = r.fetch.jevCalls.length;
      await next.session.onText(heard('When did the Western Roman Empire fall?', 'other'));
      await next.session.onText(heard('Anyway.'));
      await flush();
      expect(whispers(next.events)).toEqual([]);
      expect(JSON.stringify(r.fetch.jevCalls.slice(mark))).not.toContain('Romans');
    }
  });

  it('never acts on what is carried: no message written, changed or sent, no wake, no whisper, no card, not even a call', async () => {
    const T = NOW.getTime();
    const person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', lastAt: null, unread: 0 };
    const carry = writeCarry({
      talk: [
        { who: 'self', text: 'Tell Mia I am late.', at: T - 5_000 },
        { who: 'self', text: 'Fidget.', at: T - 4_000 },
        { who: 'other', text: 'When did the Western Roman Empire fall?', at: T - 3_000 },
        { who: 'self', text: 'Scratch that.', at: T - 2_000 },
        { who: 'self', text: 'Off the record.', at: T - 1_000 },
      ],
      before: { question: 'What should I tell Mia?', answer: 'What do you want to say?', quiet: false, topic: 'person', person, tell: true, who: 'self', at: T - 2_000 },
      lens: { person, at: T - 1_000 },
      shown: { kind: 'incoming', at: T - 1_000, ms: 10_000, texts: ['Send me the deck now.', ''] },
      came: { person, text: 'Send me the deck now.' },
      sample: { added: [{ chat: 's_mia', mine: true, text: 'I will send the deck.', at: T - 9_000 }], arrived: true },
    }, T)!;
    const r = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia', named: 0.99, answerable: 0.9, same_talk: 0.9, follows: 0.9, replies: 0.9 }, picked: ['s_mia'] });
    const calls = { jev: r.fetch.jevCalls.length, writer: r.anthropic.calls.length };
    const next = await r.next(carry);
    await r.clock.advance(120_000);
    expect(next.events.map((e) => e.t)).toEqual(['ready', 'chats']);
    expect(r.fetch.jevCalls).toHaveLength(calls.jev);
    expect(r.anthropic.calls).toHaveLength(calls.writer);
    expect(r.inboxes.at(-1)!.sends).toEqual([]);
    // The carried message is only a message in the chat: the inbox reads it, nothing else.
    expect((await r.inboxes.at(-1)!.messages('s_mia', 1))[0]).toMatchObject({ mine: true, text: 'I will send the deck.' });
  });

  it('carries no talk off the record, since it is cleared then anyway', async () => {
    const r = await rig({ judge: DARK_LINE, callBudget: 3 });   // a judged line is two calls: the judge and the meter
    await r.first.session.onText(heard("I'm reading a book about the Romans at the moment."));
    await r.first.session.onText(JSON.stringify({ t: 'record', off: true }));
    expect(of(r.first.events, 'renew')).toEqual([]);
    await r.first.session.onText(say('What time is it in Tokyo?'));
    // what goes on is only the sample inbox's own: when and in which zone it was made
    expect(JSON.parse(r.carry()!)).toMatchObject({ talk: [], before: null, lens: null, card: null, sample: { added: [], arrived: false, made: { zone: 'UTC' } } });
    expect(r.first.events.at(-1)).toMatchObject({ t: 'renew' });
  });

  it('drops carried lines in another voice when the new session hears only the wearer', async () => {
    const r = await rig({ judge: DARK_LINE });
    await r.first.session.onText(heard('Did you see the match last night?', 'other'));
    await r.first.session.onText(heard('Not yet, who won?'));
    const next = await r.next(undefined, { voices: 'mine' });
    await next.session.onText(heard('I should watch the highlights.'));
    const told = JSON.stringify(judgeCalls(r.fetch).at(-1));
    expect(told).toContain('Not yet, who won?');
    expect(told).not.toContain('match last night');
  });

  it('writes nothing of the carry to a log', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    const r = await rig({ judge: DARK_LINE, lines: [{ words: ['In 476.'] }] });
    await r.first.session.onText(heard("I'm reading a book about the Romans at the moment."));
    const next = await r.next();
    r.script.judge = WORLD;
    await next.session.onText(heard('When did the Western Roman Empire fall?', 'other'));
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
