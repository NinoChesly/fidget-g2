// A new message that comes with its reply ready: he suggests one when the chat or the talk holds it, through the same path as
// a reply left to him; nothing more when nothing does. The wearer always wins, and nothing is ever sent by itself.

import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import type { Arrive } from '../src/inbox/types';
import { Session, type SessionDeps } from '../src/engine/session';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';
import type { StreamLike } from '../src/writer/claude';
import { systemFor } from '../src/writer/prompts';

type Line = { words: string[]; hold?: boolean; stop?: string };
type Options = JevScript & { lines?: Line[]; hello?: Record<string, unknown>; suggest?: boolean; confirm?: () => string | undefined };

const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: ['s_mia'] };
const say = (text: string) => JSON.stringify({ t: 'say', text });
const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const ARRIVAL = 'I got us the table by the window.';
const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const SUGGESTION = 'Perfect, thank you! Stuck in traffic, twenty minutes at least.';
const WRITTEN = `answers: none\n${SUGGESTION}`;   // the suggestion as its writer gives it, after the line naming what it answers

/** The scripted writer, but a promise read from the new message is always Skip.: it takes none of the scripted lines. */
function skippingPledges(inner: ReturnType<typeof fakeAnthropic>): ReturnType<typeof fakeAnthropic> {
  const skip: StreamLike = {
    async *[Symbol.asyncIterator]() { yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Skip.' } }; },
    finalMessage: async () => ({ stop_reason: 'end_turn' }),
  };
  return { ...inner, beta: { messages: { stream: (params, options) => (params.system === systemFor('pledge') ? skip : inner.beta.messages.stream(params, options)) } } };
}

async function rig(given: Options = {}) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = skippingPledges(fakeAnthropic(script.lines ?? [{ words: [WRITTEN] }], script.confirm));
  let n = 0;
  const made: { arrive?: Arrive; mode: string }[] = [];
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true,
    makeInbox: (h) => {
      made.push({ mode: h.mode, ...(h.arrive ? { arrive: h.arrive } : {}) });
      return recordingInbox(clock.now, {}, { ...(h.arrived ? { arrived: h.arrived } : {}), ...(h.arrive ? { arrive: h.arrive } : {}) });
    },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    ...(script.suggest === false ? {} : { suggestOnArrival: true }),
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ ...HELLO, ...script.hello }));
  const replies = () => anthropic.calls.filter((c) => c.system === systemFor('reply'));
  return { session, events, clock, fetch, anthropic, script, made, replies };
}

const judgeCalls = (f: ReturnType<typeof jevFetch>) => f.jevCalls.filter((c) => 'verb' in c.questions);

describe('a new message with its reply ready', () => {
  it('asks the writer of a reply left to him once, with the chat holding the new message, and sends exactly replying, words and the draft', async () => {
    const s = await rig();
    await s.clock.advance(20_000);
    await flush();
    const at = s.events.findIndex((e) => e.t === 'incoming');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(s.replies()).toHaveLength(1);
    expect(JSON.stringify(s.replies()[0])).toContain(ARRIVAL);
    expect(JSON.stringify(s.replies()[0])).toContain('just came in, and nobody asked you to answer it');
    const after = s.events.slice(at + 1);
    expect(kinds(after).filter((k) => k !== 'words')).toEqual(['replying', 'draft']);
    expect(after[0]).toEqual({ t: 'replying', person: MIA, message: expect.objectContaining({ text: ARRIVAL, mine: false }) });
    expect(of(after, 'draft')).toEqual([{
      t: 'draft', id: 'd1', person: MIA, text: SUGGESTION, answers: expect.objectContaining({ text: ARRIVAL }), suggested: true, arrived: true,
    }]);
    // nothing of a line's card: no catch, no person, no step
    expect(kinds(after).some((k) => ['catch', 'person', 'step', 'heard'].includes(k))).toBe(false);
  });

  it('with nothing to suggest, nothing more: the new message stays as it came', async () => {
    const s = await rig({ lines: [{ words: ['Nothing to suggest.'] }] });
    await s.clock.advance(20_000);
    await flush();
    const at = s.events.findIndex((e) => e.t === 'incoming');
    expect(s.replies()).toHaveLength(1);
    expect(s.events.slice(at + 1)).toEqual([]);
  });

  it('a failed write is silent too: nobody asked', async () => {
    const s = await rig({ lines: [{ words: [], stop: 'refusal' }] });
    await s.clock.advance(20_000);
    await flush();
    const at = s.events.findIndex((e) => e.t === 'incoming');
    expect(s.events.slice(at + 1)).toEqual([]);
  });

  it('suggests nothing when the server is set not to, or the session said suggest: false', async () => {
    for (const s of [await rig({ suggest: false }), await rig({ hello: { suggest: false } })]) {
      await s.clock.advance(20_000);
      await flush();
      expect(of(s.events, 'incoming')).toHaveLength(1);
      expect(s.replies()).toEqual([]);
      expect(of(s.events, 'draft')).toEqual([]);
    }
  });

  it('the suggestion waits as any draft: never sent by itself, only by the lens\'s send', async () => {
    const s = await rig();
    await s.clock.advance(20_000);
    await flush();
    await s.clock.advance(59_000);
    await flush();
    expect(of(s.events, 'sendit')).toEqual([]);
    expect(of(s.events, 'sending')).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(kinds(s.events).slice(-2)).toEqual(['sending', 'sent']);
  });

  it('a line of the wearer\'s that starts before the suggestion\'s first word cancels it, typed or heard', async () => {
    for (const start of ['typed', 'partial'] as const) {
      const s = await rig({ lines: [{ words: [SUGGESTION], hold: true }, { words: ['answers: 11\nOn my way, see you in ten!'] }], judge: { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 } });
      await s.clock.advance(20_000);
      await flush();
      expect(s.replies()).toHaveLength(1);
      if (start === 'typed') await s.session.onText(heard('On my way, see you in ten!'));
      else {
        await s.session.heard('On my', false);
        await s.session.heard('On my way, see you in ten!', true);
      }
      s.anthropic.release();
      await flush();
      const drafts = of(s.events, 'draft');
      expect(drafts).toEqual([expect.objectContaining({ text: 'On my way, see you in ten!', person: MIA, answers: expect.objectContaining({ text: ARRIVAL }) })]);
      expect(drafts[0]).not.toHaveProperty('arrived');
      expect(drafts[0]).not.toHaveProperty('suggested');
    }
  });

  it('another voice\'s line does not cancel it', async () => {
    const s = await rig({ lines: [{ words: [WRITTEN], hold: true }] });
    await s.clock.advance(20_000);
    await flush();
    await s.session.onText(heard('Is that Mia writing?', 'other'));
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ text: SUGGESTION, arrived: true })]);
  });

  it('a swipe on the new message before the suggestion came cancels it; once it waits, a swipe puts it away with the message', async () => {
    const s = await rig({ lines: [{ words: [SUGGESTION], hold: true }] });
    await s.clock.advance(20_000);
    await flush();
    await s.session.onText('{"t":"closed"}');
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'draft')).toEqual([]);
    expect(of(s.events, 'replying')).toEqual([]);

    const t = await rig();
    await t.clock.advance(20_000);
    await flush();
    expect(of(t.events, 'draft')).toHaveLength(1);
    await t.session.onText('{"t":"closed"}');
    await t.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(of(t.events, 'sending')).toEqual([]);
  });

  it('while it waits, the wearer\'s own answer out loud replaces it with their words, answering the same message', async () => {
    const own = 'Ha, you star, see you in five!';
    const s = await rig({ lines: [{ words: [WRITTEN] }, { words: [`answers: 11\n${own}`] }], judge: { for_fidget: 0.1, verb: 'none', person: 'none', own_reply: 0.9, edits: 0.8 } });
    await s.clock.advance(20_000);
    await flush();
    await s.session.onText(heard(own));
    await flush();
    const q = judgeCalls(s.fetch).at(-1)!.questions.own_reply;
    expect(q.instructions).toContain(`«${ARRIVAL}»`);
    expect(q.instructions).toContain(`«${SUGGESTION}»`);
    const drafts = of(s.events, 'draft');
    expect(drafts).toHaveLength(2);
    expect(drafts[1]).toMatchObject({ person: MIA, text: own, answers: { text: ARRIVAL } });
    expect(drafts[1]).not.toHaveProperty('suggested');
    // the tell writer got the wearer's words as a message, not as a change to the suggestion
    expect(JSON.stringify(s.anthropic.calls.at(-1))).not.toContain(SUGGESTION);
  });

  it('while it waits, a change changes it', async () => {
    const shorter = 'Perfect, twenty minutes late.';
    const s = await rig({ lines: [{ words: [WRITTEN] }, { words: [shorter] }], judge: { for_fidget: 0.1, verb: 'none', person: 'none', own_reply: 0.1, edits: 0.9 } });
    await s.clock.advance(20_000);
    await flush();
    await s.session.onText(heard('Make it shorter.'));
    await flush();
    expect(JSON.stringify(s.anthropic.calls.at(-1))).toContain(SUGGESTION);
    expect(of(s.events, 'draft').at(-1)).toMatchObject({ person: MIA, text: shorter });
  });

  it('another voice is never asked whether it answers her, and never changes the suggestion', async () => {
    const s = await rig({ judge: { for_fidget: 0.1, verb: 'none', person: 'none', own_reply: 0.9, edits: 0.9, replies: 0.9 } });
    await s.clock.advance(20_000);
    await flush();
    await s.session.onText(heard('Tell her I said hi!', 'other'));
    await flush();
    for (const c of judgeCalls(s.fetch)) expect(c.questions.own_reply).toBeUndefined();
    expect(of(s.events, 'draft')).toHaveLength(1);
  });

  it('comes only when nothing of the wearer\'s is going on: a new message that waits for a draft to go gets none while it waits', async () => {
    const s = await rig({ lines: [{ words: ["I'm on the bus."] }, { words: [SUGGESTION] }], judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' } });
    await s.session.onText(say("Tell Anna I'm on the bus."));
    await s.clock.advance(25_000);
    await flush();
    expect(of(s.events, 'incoming')).toEqual([]);
    expect(s.replies()).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'drop' }));
    await s.clock.advance(5_000);
    await flush();
    expect(of(s.events, 'incoming')).toHaveLength(1);
    expect(s.replies()).toHaveLength(1);
  });
});

describe('one more new message, asked for on hello', () => {
  it('comes from that sample chat that long after ready, lights the lens when that person may reach it, and has its reply ready', async () => {
    const arrive = { chat: 's_leo', text: 'Where are you meeting Jonas before the match?', afterMs: 25_000 };
    const s = await rig({ hello: { arrive, picked: ['s_leo'], arrived: true } });
    expect(s.made).toEqual([{ mode: 'sample', arrive }]);
    await s.clock.advance(24_999);
    await flush();
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.clock.advance(1);
    await flush();
    expect(of(s.events, 'incoming')).toEqual([expect.objectContaining({ person: expect.objectContaining({ chat: 's_leo' }), message: expect.objectContaining({ text: arrive.text }) })]);
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ arrived: true, suggested: true })]);
  });

  it('never for a chat that is not picked', async () => {
    const s = await rig({ hello: { arrive: { chat: 's_leo', text: 'Hi', afterMs: 0 }, picked: ['s_mia'], arrived: true } });
    await s.clock.advance(60_000);
    await flush();
    expect(of(s.events, 'incoming')).toEqual([]);
  });
});
