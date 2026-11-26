// A new message with its reply ready, while the conversation goes on around it: the wearer's talk that is not for Fidget
// leaves the reply be, and a held or typed line, or a line of his that takes over, still wins over it.

import { describe, expect, it } from 'vitest';
import { parseClientMessage, type ServerEvent } from '@fidget/shared';
import type { Arrival, Inbox, InboxMessage } from '../src/inbox/types';
import { Session, type SessionDeps } from '../src/engine/session';
import { NOW, fakeClock, flush, jevFetch, recorder, recordingInbox, type InboxScript, type JevScript } from './fakes';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';

/** One writer request: its words as they grow, held until release(), its stop reason, and a look it ends in. */
type Line = { words: string[]; hold?: boolean; stop?: string; look?: { name: string; what: string } };
type Options = JevScript & {
  hello?: Record<string, unknown>; inbox?: InboxScript; suggest?: boolean;
  lines?: Partial<Record<WriteJob['kind'], Line[]>>;   // by kind of job, taken in order (the last repeats); a promise is Skip. unless given
  wrapInbox?: (i: Inbox) => Inbox;
};

const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' };
const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
const typed = (text: string) => JSON.stringify({ t: 'say', text });
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);

const ARRIVAL = 'I got us the table by the window.';
const REPLY = 'Perfect, see you there!';
const WRITTEN = `answers: 12\n${REPLY}`;   // the reply as its writer gives it, after the line naming what it answers
const CHITCHAT = { for_fidget: 0.05, verb: 'none' as const, person: 'none' };
const KINDS: WriteJob['kind'][] = ['pledge', 'reply', 'tell', 'ask', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'promises', 'nudge', 'confirm'];

/** A writer's client that answers by the kind of job, its system prompt. */
function byKind(lines: Options['lines'] = {}) {
  const used: Partial<Record<string, number>> = {};
  const calls: { kind: string; params: Record<string, unknown> }[] = [];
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
      if (line.look) yield { type: 'content_block_start', content_block: { type: 'tool_use' } };
    },
    finalMessage: async () => ({
      stop_reason: line.stop ?? (line.look ? 'tool_use' : 'end_turn'),
      content: [
        ...(line.words.length > 0 ? [{ type: 'text', text: line.words.at(-1) ?? '' }] : []),
        ...(line.look ? [{ type: 'tool_use', id: `look${calls.length}`, name: 'look', input: line.look }] : []),
      ],
    }),
  });
  const client: AnthropicLike & { calls: typeof calls; release(): void } = {
    calls,
    release: () => { const w = waiting; waiting = []; w.forEach((go) => go()); },
    beta: {
      messages: {
        stream: (params, options) => {
          const kind = KINDS.find((k) => params.system === systemFor(k)) ?? 'unknown';
          calls.push({ kind, params });
          const list = lines[kind as WriteJob['kind']];
          if (!list || list.length === 0) return stream(kind === 'pledge' ? { words: ['Skip.'] } : { words: [] }, options?.signal);
          const i = Math.min(used[kind] ?? 0, list.length - 1);
          used[kind] = (used[kind] ?? 0) + 1;
          return stream(list[i], options?.signal);
        },
      },
    },
  };
  return client;
}

async function rig(given: Options = {}) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = byKind(script.lines);
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true,
    makeInbox: (h) => {
      const base = recordingInbox(clock.now, script.inbox ?? {}, { ...(h.arrived ? { arrived: h.arrived } : {}), ...(h.arrive ? { arrive: h.arrive } : {}) });
      return script.wrapInbox ? script.wrapInbox(base) : base;
    },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    ...(script.suggest === false ? {} : { suggestOnArrival: true }),
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ ...HELLO, ...script.hello }));
  const calls = (kind: WriteJob['kind']) => anthropic.calls.filter((c) => c.kind === kind);
  const after = (t: ServerEvent['t'] = 'incoming') => events.slice(events.findIndex((e) => e.t === t) + 1);
  // script: the judge's answers may be changed between lines
  return { session, events, clock, fetch, anthropic, calls, after, script };
}

/** Mia's first new message (20 s after ready), with the reply he suggests for it held until release(). */
async function arrived(given: Options = {}) {
  const s = await rig({ lines: { reply: [{ words: [WRITTEN], hold: true }] }, ...given });
  await s.clock.advance(20_000);
  expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([ARRIVAL]);
  expect(s.calls('reply')).toHaveLength(1);
  return s;
}

describe('the wearer\'s talk around a new message leaves the reply he suggests be', () => {
  const lines: [string, (s: Awaited<ReturnType<typeof arrived>>) => Promise<void>][] = [
    ['a line to a friend', async (s) => { await s.session.onText(heard('Yeah, the second half of that film was so much better.')); }],
    ['the same line as speech, its words coming in first', async (s) => {
      await s.session.heard('Yeah the', false, 'self');
      await s.session.heard('Yeah the second half was so much better', true, 'self');
    }],
    ['a one-word "Hmm."', async (s) => { await s.session.onText(heard('Hmm.')); }],
    ['a single partial "Uh" that never becomes a line', async (s) => { await s.session.heard('Uh', false, 'self'); }],
  ];
  for (const [name, play] of lines) {
    it(`${name}: the reply still comes under her message, from one writer call`, async () => {
      const s = await arrived({ judge: CHITCHAT });
      await play(s);
      await flush();
      s.anthropic.release();
      await flush();
      expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ arrived: true, suggested: true, text: REPLY })]);
      expect(s.calls('reply')).toHaveLength(1);
      // nothing of the line's own: it was not for him
      expect(kinds(s.after()).filter((k) => k !== 'words' && k !== 'judged')).toEqual(['replying', 'draft']);
    });
  }

  it('a held press still drops it at once, and so does a typed line', async () => {
    const s = await arrived({ judge: CHITCHAT });
    await s.session.onText(JSON.stringify({ t: 'hold', on: true }));
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'draft')).toEqual([]);
    expect(of(s.events, 'replying')).toEqual([]);

    const t = await arrived({ judge: CHITCHAT });
    await t.session.onText(typed('Hmm, let me think.'));
    t.anthropic.release();
    await flush();
    expect(of(t.events, 'draft')).toEqual([]);
  });

  it('the wearer\'s own answer to her still wins over it: his line takes over, and his words are the draft', async () => {
    const own = 'On my way, see you in ten!';
    const s = await arrived({
      lines: { reply: [{ words: [WRITTEN], hold: true }], tell: [{ words: [`answers: 12\n${own}`] }] },
      judge: { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 },
    });
    await s.session.onText(heard(own));
    await flush();
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'draft').map((d) => d.text)).toEqual([own]);
    expect(of(s.events, 'draft')[0]).not.toHaveProperty('arrived');
  });

  it('a question for him said in that time takes over too: the reply goes, and his answer comes', async () => {
    const s = await arrived({
      lines: { reply: [{ words: [WRITTEN], hold: true }], chat: [{ words: ['About 384,400 km.'] }] },
      judge: { for_fidget: 0.95, verb: 'ask', person: 'none', about: 'world', named: 0.9 },
    });
    await s.session.onText(heard('Fidget, how far away is the moon?'));
    await flush();
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'answer').map((a) => a.text)).toEqual(['About 384,400 km.']);
    expect(of(s.events, 'draft')).toEqual([]);
  });

  it('another voice\'s line leaves it be, as before', async () => {
    const s = await arrived({ judge: CHITCHAT });
    await s.session.onText(heard('Yeah the second half was better.', 'other'));
    await flush();
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ arrived: true })]);
  });
});

describe('the wearer\'s answer to the new message on the lens answers that message', () => {
  const OWN = 'On my way, see you in ten!';
  const ANSWERS = { for_fidget: 0.1, verb: 'none' as const, person: 'none', replies: 0.9 };
  const told = (s: Awaited<ReturnType<typeof rig>>) => JSON.stringify(s.calls('tell').at(-1)?.params.messages);
  const LINE = 'They said it as their answer to the new message from «Mia Korhonen», number 11 in the chat below.';

  it('its writer is told which message it answers, and the draft answers it, even when the writer named only an older one', async () => {
    const s = await rig({ suggest: false, lines: { tell: [{ words: [`answers: 10\n${OWN}`] }] }, judge: ANSWERS });
    await s.clock.advance(20_000);
    expect(of(s.events, 'incoming')).toHaveLength(1);
    await s.session.onText(heard(OWN));
    await flush();
    expect(told(s)).toContain(LINE);
    // her new message is the newest it answers, so the card over it keeps it; the older one it also answers comes after
    expect(of(s.events, 'replying')).toEqual([expect.objectContaining({
      message: expect.objectContaining({ text: ARRIVAL }), more: [expect.objectContaining({ text: 'Are you on your way?' })],
    })]);
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ text: OWN, answers: expect.objectContaining({ text: ARRIVAL }) })]);
  });

  it('while his suggestion for it waits, the wearer\'s own answer is told the same message, and answers it', async () => {
    const own = 'Ha, you star, see you in five!';
    const s = await rig({
      lines: { reply: [{ words: [WRITTEN] }], tell: [{ words: [`answers: none\n${own}`] }] },
      judge: { for_fidget: 0.1, verb: 'none', person: 'none', own_reply: 0.9 },
    });
    await s.clock.advance(20_000);
    expect(of(s.events, 'draft')).toHaveLength(1);
    await s.session.onText(heard(own));
    await flush();
    expect(told(s)).toContain(LINE);
    expect(of(s.events, 'draft').at(-1)).toMatchObject({ text: own, answers: { text: ARRIVAL } });
    expect(of(s.events, 'draft').at(-1)).not.toHaveProperty('more');
  });

  it('a chat read that does not hold her message yet gets it, so the writer still reads it and is told its number', async () => {
    const s = await rig({
      suggest: false, lines: { tell: [{ words: [`answers: none\n${OWN}`] }] }, judge: ANSWERS,
      // an account's chat can lag its live event: the read leaves the new message out
      wrapInbox: (base) => ({ ...base, sample: base.sample, messages: async (chat, limit, before) => (await base.messages(chat, limit, before)).filter((m) => m.text !== ARRIVAL) }),
    });
    await s.clock.advance(20_000);
    await s.session.onText(heard(OWN));
    await flush();
    expect(told(s)).toContain(LINE);
    expect(told(s)).toContain(`11. «Mia Korhonen»`);
    expect(of(s.events, 'draft').at(-1)).toMatchObject({ text: OWN, answers: { text: ARRIVAL } });
  });

  it('a message to someone else said over it is told nothing of her message', async () => {
    const s = await rig({
      suggest: false, lines: { tell: [{ words: ["answers: none\nI'm on my way."] }] },
      judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna', named: 0.9 },
    });
    await s.clock.advance(20_000);
    await s.session.onText(heard("Fidget, tell Anna I'm on my way."));
    await flush();
    expect(s.calls('tell')).toHaveLength(1);
    expect(told(s)).not.toContain('their answer to the new message');
    expect(of(s.events, 'draft').at(-1)).toMatchObject({ person: expect.objectContaining({ chat: 's_anna' }) });
    expect(of(s.events, 'draft').at(-1)).not.toHaveProperty('answers');
  });
});

describe('a reply he suggests that comes to nothing leaves nothing on the lens', () => {
  const LOOK = { name: 'Sophia Lind', what: 'Where is the party?' };

  it('a look that ends in Nothing to suggest. is closed: the looking step, then the dismiss, and nothing else', async () => {
    const s = await rig({ lines: { reply: [{ words: ['answers: 10\n'], look: LOOK }, { words: ['answers: 10\nuses: none\nNothing to suggest.'] }] } });
    await s.clock.advance(20_000);
    expect(s.after()).toEqual([{ t: 'step', step: 'looking', name: 'Sophia Lind' }, { t: 'dismiss', why: 'not_for_fidget' }]);
  });

  it('a write that fails after its look is closed the same way', async () => {
    const s = await rig({ lines: { reply: [{ words: ['answers: 10\n'], look: LOOK }, { words: [], stop: 'refusal' }] } });
    await s.clock.advance(20_000);
    expect(kinds(s.after())).toEqual(['step', 'dismiss']);
  });

  it('a reply that comes is not closed, and one that showed nothing sends nothing at all', async () => {
    const s = await rig({ lines: { reply: [{ words: ['answers: 10\n'], look: LOOK }, { words: [`answers: 10\nuses: none\n${REPLY}`] }] } });
    await s.clock.advance(20_000);
    expect(kinds(s.after()).filter((k) => k !== 'words')).toEqual(['step', 'replying', 'draft']);
    const t = await rig({ lines: { reply: [{ words: ['answers: 10\nNothing to suggest.'] }] } });
    await t.clock.advance(20_000);
    expect(t.after()).toEqual([]);
  });

  it('a press while it is still written stops it: what of it reached the lens is closed, and nothing of it comes after', async () => {
    const s = await rig({ lines: { reply: [{ words: ['answers: 10\n'], look: LOOK }, { words: [`answers: 10\nuses: none\n${REPLY}`], hold: true }] } });
    await s.clock.advance(20_000);
    expect(kinds(s.after())).toEqual(['step']);
    await s.session.onText(JSON.stringify({ t: 'hold', on: true }));
    s.anthropic.release();
    await flush();
    expect(kinds(s.after())).toEqual(['step', 'dismiss']);
    expect(of(s.events, 'draft')).toEqual([]);
    // one not begun goes with no word: nothing of it was on the lens
    const t = await arrived();
    await t.session.onText(JSON.stringify({ t: 'hold', on: true }));
    t.anthropic.release();
    await flush();
    expect(t.after()).toEqual([]);
  });

  it('a reply stopped by a line of the wearer\'s that takes over is not closed: that line\'s card is on the lens', async () => {
    const own = 'On my way, see you in ten!';
    const s = await rig({
      lines: { reply: [{ words: ['answers: 10\n'], look: LOOK }, { words: ['answers: 10\nuses: none\nNothing to suggest.'], hold: true }], tell: [{ words: [`answers: 11\n${own}`] }] },
      judge: { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 },
    });
    await s.clock.advance(20_000);
    await s.session.onText(heard(own));
    await flush();
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'dismiss')).toEqual([]);
    expect(of(s.events, 'draft').map((d) => d.text)).toEqual([own]);
  });
});

describe('a reply he suggests that the lens never showed is let go', () => {
  const QUESTION = 'What year did the Berlin wall fall?';
  const KNOWS = { for_fidget: 0.2, verb: 'none' as const, person: 'none', answerable: 0.9 };
  const LEO = { chat: 's_leo', text: 'Are you still up for squash at five?', afterMs: 34_000 };

  it('one whose first word comes after her card has had its time goes with no word: a question is whispered and the next new message comes', async () => {
    const s = await rig({ hello: { arrive: LEO }, lines: { reply: [{ words: [WRITTEN], hold: true }], whisper: [{ words: ['1989.'] }] }, judge: KNOWS });
    await s.clock.advance(20_000);
    expect(of(s.events, 'incoming')).toHaveLength(1);
    await s.clock.advance(12_000);   // a slow writer: her card's time to read (about 9 s) is over, the lens is dark
    s.anthropic.release();
    await flush();
    expect(kinds(s.after())).toEqual([]);   // no replying, no words, no draft
    await s.session.onText(heard(QUESTION));
    await flush();
    await s.clock.advance(4_000);
    expect(of(s.events, 'whisper')).toHaveLength(1);
    await s.clock.advance(6_000);
    expect(of(s.events, 'incoming').map((e) => e.person.name)).toEqual(['Mia Korhonen', 'Leo Salminen']);
  });

  it('one the lens says it never showed goes, and only it: a question is whispered, the next new message comes, and its send is refused', async () => {
    const s = await rig({ hello: { arrive: LEO }, lines: { reply: [{ words: [WRITTEN] }], whisper: [{ words: ['1989.'] }] }, judge: KNOWS });
    await s.clock.advance(20_000);
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ id: 'd1', arrived: true })]);
    await s.clock.advance(12_000);
    await s.session.onText(JSON.stringify({ t: 'unseen', draft: 'd1' }));
    await s.session.onText(heard(QUESTION));
    await flush();
    await s.clock.advance(4_000);
    expect(of(s.events, 'whisper')).toHaveLength(1);
    await s.clock.advance(6_000);
    expect(of(s.events, 'incoming').map((e) => e.person.name)).toEqual(['Mia Korhonen', 'Leo Salminen']);
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(of(s.events, 'sending')).toEqual([]);
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
  });

  it('without that word, the same reply keeps the lens busy: the question is not whispered (the control)', async () => {
    const s = await rig({ hello: { arrive: LEO }, lines: { reply: [{ words: [WRITTEN] }], whisper: [{ words: ['1989.'] }] }, judge: KNOWS });
    await s.clock.advance(32_000);
    await s.session.onText(heard(QUESTION));
    await flush();
    await s.clock.advance(4_000);
    expect(of(s.events, 'whisper')).toEqual([]);
  });

  it('unseen for another draft changes nothing, and it leaves who is on the lens: an answer said to her still goes to her', async () => {
    const own = 'On my way, see you in ten!';
    const s = await rig({ lines: { reply: [{ words: [WRITTEN] }], tell: [{ words: [`answers: 11\n${own}`] }] }, judge: { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 } });
    await s.clock.advance(20_000);
    await s.session.onText(JSON.stringify({ t: 'unseen', draft: 'd9' }));
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(of(s.events, 'sending')).toEqual([{ t: 'sending', id: 'd1' }]);

    const t = await rig({ lines: { reply: [{ words: [WRITTEN] }], tell: [{ words: [`answers: 11\n${own}`] }] }, judge: { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 } });
    await t.clock.advance(20_000);
    await t.session.onText(JSON.stringify({ t: 'unseen', draft: 'd1' }));
    await t.session.onText(heard(own));
    await flush();
    expect(of(t.events, 'draft').at(-1)).toMatchObject({ id: 'd2', text: own, person: expect.objectContaining({ chat: 's_mia' }), answers: { text: ARRIVAL } });
  });
});

describe('the lens\'s word that it never showed a reply, on the wire', () => {
  it('is a draft id of 1 to 64 characters; anything else is dropped', () => {
    expect(parseClientMessage('{"t":"unseen","draft":"d1"}')).toEqual({ t: 'unseen', draft: 'd1' });
    expect(parseClientMessage('{"t":"unseen","draft":"d1","extra":true}')).toEqual({ t: 'unseen', draft: 'd1' });
    for (const bad of ['{"t":"unseen"}', '{"t":"unseen","draft":""}', '{"t":"unseen","draft":7}', `{"t":"unseen","draft":"${'x'.repeat(65)}"}`]) {
      expect(parseClientMessage(bad)).toBeNull();
    }
  });
});

describe('a newer message in the chat of the reply he suggests replaces it', () => {
  const LATER = 'Actually wait, I can only make it at seven now, is that ok?';
  const FRESH = 'Seven works, see you then!';
  const MIA_AGAIN = { chat: 's_mia', text: LATER, afterMs: 25_000 };
  const order = (events: ServerEvent[]) => events.filter((e) => ['incoming', 'draft', 'sending', 'sent', 'dismiss'].includes(e.t))
    .map((e) => (e.t === 'incoming' ? `incoming: ${e.message.text.slice(0, 12)}` : e.t === 'draft' ? `draft ${e.id}: ${e.text.slice(0, 12)}` : e.t));

  it('while it waits untouched: her newer message takes the card at once, the old reply goes, and a fresh one is written from both', async () => {
    const s = await rig({ hello: { arrive: MIA_AGAIN }, lines: { reply: [{ words: [WRITTEN] }, { words: [`answers: 12\n${FRESH}`] }] } });
    await s.clock.advance(25_000);
    await flush();
    expect(order(s.events)).toEqual([`incoming: ${ARRIVAL.slice(0, 12)}`, `draft d1: ${REPLY.slice(0, 12)}`, `incoming: ${LATER.slice(0, 12)}`, `draft d2: ${FRESH.slice(0, 12)}`]);
    // the fresh reply's writer read the chat with both of her messages, and it answers the newer one
    const read = JSON.stringify(s.calls('reply')[1].params.messages);
    expect(read).toContain(ARRIVAL);
    expect(read).toContain(LATER);
    expect(of(s.events, 'draft')[1]).toMatchObject({ arrived: true, answers: { text: LATER } });
    // the old reply can no longer be sent; the fresh one can
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd2' }));
    expect(of(s.events, 'sending')).toEqual([{ t: 'sending', id: 'd2' }]);
  });

  it('while it is still written: the same, and nothing of the old one comes after', async () => {
    const s = await rig({ hello: { arrive: MIA_AGAIN }, lines: { reply: [{ words: [WRITTEN], hold: true }, { words: [`answers: 12\n${FRESH}`] }] } });
    await s.clock.advance(25_000);
    await flush();
    s.anthropic.release();
    await flush();
    expect(order(s.events)).toEqual([`incoming: ${ARRIVAL.slice(0, 12)}`, `incoming: ${LATER.slice(0, 12)}`, `draft d1: ${FRESH.slice(0, 12)}`]);
    expect(of(s.events, 'replying').map((e) => e.message.text)).toEqual([LATER]);
  });

  it('never while a send is out: her newer message comes after it, on a card of its own', async () => {
    const queued = { status: 'queued' as const, certain: false };
    const s = await rig({
      hello: { arrive: MIA_AGAIN }, inbox: { deliveries: [queued, queued, queued, { status: 'sent', certain: true }] },
      lines: { reply: [{ words: [WRITTEN] }, { words: [`answers: 12\n${FRESH}`] }] },
    });
    await s.clock.advance(24_500);
    void s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    await s.clock.advance(1_000);   // her newer message has come (25 s): the send is still out
    expect(of(s.events, 'incoming')).toHaveLength(1);
    await s.clock.advance(4_000);
    expect(order(s.events).slice(0, 5)).toEqual([`incoming: ${ARRIVAL.slice(0, 12)}`, `draft d1: ${REPLY.slice(0, 12)}`, 'sending', 'sent', `incoming: ${LATER.slice(0, 12)}`]);
  });

  it('not while the wearer\'s "Send it." holds it: once its window is over with no send, her newer message replaces it', async () => {
    const s = await rig({
      hello: { arrive: MIA_AGAIN }, lines: { reply: [{ words: [WRITTEN] }, { words: [`answers: 12\n${FRESH}`] }], confirm: [{ words: ['Send.'] }] },
      judge: { for_fidget: 0.9, verb: 'none', person: 'none', sends: 0.9 },
    });
    await s.clock.advance(24_500);
    await s.session.onText(heard('Send it.'));
    await flush();
    expect(of(s.events, 'sendit')).toEqual([{ t: 'sendit', id: 'd1' }]);
    await s.clock.advance(1_000);   // her newer message has come (25 s): the lens's two seconds may be running
    expect(of(s.events, 'incoming')).toHaveLength(1);
    await s.clock.advance(2_600);   // no send came: the window was stopped
    expect(order(s.events).slice(-2)).toEqual([`incoming: ${LATER.slice(0, 12)}`, `draft d2: ${FRESH.slice(0, 12)}`]);
  });

  it('not while a line of the wearer\'s is worked on: once it ends, her newer message comes', async () => {
    const s = await rig({
      hello: { arrive: MIA_AGAIN }, lines: { reply: [{ words: [WRITTEN] }, { words: [`answers: 12\n${FRESH}`] }] },
      judge: CHITCHAT, holdLine: 'think about it',
    });
    await s.clock.advance(24_500);
    void s.session.onText(heard('Let me think about it for a second.'));
    await s.clock.advance(1_500);
    expect(of(s.events, 'incoming')).toHaveLength(1);
    s.fetch.release();
    await flush();
    await s.clock.advance(100);
    expect(order(s.events).slice(-2)).toEqual([`incoming: ${LATER.slice(0, 12)}`, `draft d2: ${FRESH.slice(0, 12)}`]);
  });

  it('a message of another chat leaves it waiting, as before', async () => {
    const s = await rig({ hello: { arrive: { chat: 's_leo', text: 'Are you still up for squash at five?', afterMs: 25_000 } }, lines: { reply: [{ words: [WRITTEN] }] } });
    await s.clock.advance(40_000);
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([ARRIVAL]);
    expect(new Set(of(s.events, 'draft').map((d) => d.id))).toEqual(new Set(['d1']));
  });
});

describe('a newer message in the chat of the wearer\'s own draft never waits behind it', () => {
  const CLOSE = 'Actually they close at 7, can you make it by 6:30?';
  const TWENTY = "I'm about twenty minutes away.";
  const ARRIVE = { arrived: true, arrive: { chat: 's_mia', text: CLOSE, afterMs: 6_000 } };
  const TELL = { for_fidget: 0.97, verb: 'tell' as const, person: 's_mia', sends: 0.9 };
  const DICTATED = { tell: [{ words: [`answers: 10\n${TWENTY}`] }] };

  it('the same draft comes again at once with her message above it, never as what it answers, and no card of its own', async () => {
    const s = await rig({ hello: ARRIVE, lines: DICTATED, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await flush();
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ id: 'd1', text: TWENTY, answers: expect.objectContaining({ text: 'Are you on your way?' }) })]);
    await s.clock.advance(6_000);
    const drafts = of(s.events, 'draft');
    expect(drafts).toHaveLength(2);
    expect(drafts[1]).toEqual({ ...drafts[0], newer: [expect.objectContaining({ text: CLOSE, mine: false })] });
    expect(of(s.events, 'incoming')).toEqual([]);
    // its minute is the one it had: it still goes 60 s after it was written
    await s.clock.advance(55_000);
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
  });

  it('it goes into what decides a "Send it.": confirm reads her message, and may ask', async () => {
    const s = await rig({ hello: ARRIVE, lines: { ...DICTATED, confirm: [{ words: ['Ask.'] }] }, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(6_000);
    await s.session.onText(heard('Send it.'));
    await flush();
    const read = JSON.stringify(s.calls('confirm')[0].params.messages);
    expect(read).toContain('«Mia Korhonen» wrote again after it was written');
    expect(read).toContain(CLOSE);
    expect(of(s.events, 'unsure')).toEqual([{ t: 'unsure', id: 'd1' }]);
    expect(of(s.events, 'sendit')).toEqual([]);
  });

  it('a "Send it." read before her message came asks instead of sending', async () => {
    const s = await rig({ hello: ARRIVE, lines: { ...DICTATED, confirm: [{ words: ['Send.'], hold: true }] }, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(5_500);
    void s.session.onText(heard('Send it.'));
    await flush();
    expect(s.calls('confirm')).toHaveLength(1);
    expect(JSON.stringify(s.calls('confirm')[0].params.messages)).not.toContain(CLOSE);
    await s.clock.advance(500);   // her message goes on the draft while confirm still reads the line
    expect(of(s.events, 'draft').at(-1)).toHaveProperty('newer');
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'sendit')).toEqual([]);
    expect(of(s.events, 'unsure')).toEqual([{ t: 'unsure', id: 'd1' }]);
  });

  it('a "Send it." after it, read in its light, sends as any does', async () => {
    const s = await rig({ hello: ARRIVE, lines: { ...DICTATED, confirm: [{ words: ['Send.'] }] }, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(6_000);
    await s.session.onText(heard('Send it.'));
    await flush();
    expect(of(s.events, 'sendit')).toEqual([{ t: 'sendit', id: 'd1' }]);
  });

  it('never while a send is out: her message comes after it, as a card of its own', async () => {
    const queued = { status: 'queued' as const, certain: false };
    const s = await rig({ hello: ARRIVE, inbox: { deliveries: [queued, queued, queued, { status: 'sent', certain: true }] }, lines: DICTATED, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(5_500);
    void s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    await s.clock.advance(1_000);
    expect(of(s.events, 'draft')).toHaveLength(1);
    await s.clock.advance(4_000);
    expect(s.events.filter((e) => ['draft', 'sending', 'sent', 'incoming'].includes(e.t)).map((e) => e.t)).toEqual(['draft', 'sending', 'sent', 'incoming']);
    expect(of(s.events, 'incoming')[0].message.text).toBe(CLOSE);
  });

  it('a new message of another chat does not go on it', async () => {
    const s = await rig({ hello: { arrived: true, arrive: { chat: 's_leo', text: 'Are you still up for squash at five?', afterMs: 6_000 } }, lines: DICTATED, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(7_000);
    expect(of(s.events, 'draft')).toHaveLength(1);
    expect(of(s.events, 'incoming')).toEqual([]);
  });
});

/** An inbox that lets a test write a message into a chat, and bring its live event then or later, as a Chesly stream may. */
function writable(base: Inbox) {
  let on: ((a: Arrival) => void) | null = null;
  const extra = new Map<string, InboxMessage[]>();
  let n = 0;
  const inbox = {
    ...base,
    sample: base.sample,
    async messages(chat: string, limit: number, before?: string) {
      const rest = await base.messages(chat, limit, before);
      const added = (extra.get(chat) ?? []).filter((m) => before === undefined || m.at < before);
      return [...added, ...rest].sort((x, y) => y.at.localeCompare(x.at)).slice(0, limit);
    },
    watch(cb: (a: Arrival) => void, life: Parameters<Inbox['watch']>[1]) {
      on = cb;
      base.watch(cb, life);
    },
    /** A message of theirs in that chat, written at `at`; announced: its live event comes at once. */
    async write(chat: string, text: string, at: Date, announced = true): Promise<InboxMessage> {
      n += 1;
      const person = (await base.recent(50)).find((p) => p.chat === chat)!;
      const m: InboxMessage = { id: `${chat}_w${n}`, mine: false, from: person.name, text, at: at.toISOString() };
      extra.set(chat, [...(extra.get(chat) ?? []), m]);
      if (announced) inbox.announce(chat, m);
      return m;
    },
    /** The live event of a message already in the chat. */
    announce(chat: string, m: InboxMessage): void {
      void base.recent(50).then((people) => {
        const person = people.find((p) => p.chat === chat)!;
        on?.({ person: { ...person, lastAt: m.at, unread: person.unread + 1 }, message: { ...m } });
      });
    },
  };
  return inbox;
}

describe('the reply he suggests is tied to the message on the lens', () => {
  const LONG = 'Hey! About Sunday: I am thinking we start a bit earlier this time, maybe five instead of six, so we can fit in two games before the food.';
  const SHORT = 'Let me know if five works for you!';
  const FIVE = 'Five works for me, see you Sunday!';

  it('a follow-up written while the first message\'s gist was written comes in its place, the reply answers it, and nothing comes back after the send', async () => {
    let inbox: ReturnType<typeof writable> | null = null;
    const s = await rig({
      hello: { arrived: true },
      wrapInbox: (base) => (inbox = writable(base)),
      lines: { gist: [{ words: ['Wants game night to start at five.'], hold: true }], reply: [{ words: [`answers: none\n${FIVE}`] }] },
    });
    await inbox!.write('s_leo', LONG, s.clock.now());
    await flush();
    await inbox!.write('s_leo', SHORT, new Date(s.clock.now().getTime() + 1_000));
    await flush();
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([SHORT]);
    const drafts = of(s.events, 'draft');
    expect(drafts).toEqual([expect.objectContaining({ text: FIVE, answers: expect.objectContaining({ text: SHORT }) })]);
    // the reply's writer read both
    const read = JSON.stringify(s.calls('reply')[0].params.messages);
    expect(read).toContain(LONG.slice(0, 40));
    expect(read).toContain(SHORT);
    await s.session.onText(JSON.stringify({ t: 'send', draft: drafts[0].id }));
    await s.clock.advance(4_000);
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([SHORT]);
  });

  it('it answers the message on the lens, not one the chat read holds that is newer still', async () => {
    let inbox: ReturnType<typeof writable> | null = null;
    const s = await rig({ hello: { arrived: true }, wrapInbox: (base) => (inbox = writable(base)), lines: { reply: [{ words: [`answers: none\n${REPLY}`] }] } });
    const shownAt = s.clock.now();
    await inbox!.write('s_mia', ARRIVAL, shownAt);
    // a newer message the read holds whose own live event has not come yet
    await inbox!.write('s_mia', 'Also, bring a scarf, it is windy.', new Date(shownAt.getTime() + 500), false);
    await flush();
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([ARRIVAL]);
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ answers: expect.objectContaining({ text: ARRIVAL }) })]);
  });

  it('a send lets go of a message of that chat that waits and is no newer than what the draft answered; a newer one still comes', async () => {
    for (const later of [false, true]) {
      let inbox: ReturnType<typeof writable> | null = null;
      const s = await rig({
        hello: { arrived: true }, wrapInbox: (base) => (inbox = writable(base)),
        lines: { reply: [{ words: ['answers: 11\nOn my way!'] }] }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia', open_reply: 0.9 },
      });
      // her message is in the chat, its live event late: the reply the wearer asks for answers it before that event comes
      const m = await inbox!.write('s_mia', ARRIVAL, s.clock.now(), false);
      await s.session.onText(typed('Reply to Mia.'));
      await flush();
      expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ id: 'd1', answers: expect.objectContaining({ text: ARRIVAL }) })]);
      inbox!.announce('s_mia', m);
      await flush();
      // it does not go on the draft as newer: the draft's writer read it
      expect(of(s.events, 'draft')).toHaveLength(1);
      if (later) {
        void s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
        await inbox!.write('s_mia', 'See you soon then!', new Date(s.clock.now().getTime() + 100));
      } else {
        await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
      }
      await s.clock.advance(4_000);
      expect([later, of(s.events, 'incoming').map((e) => e.message.text)]).toEqual([later, later ? ['See you soon then!'] : []]);
    }
  });
});

describe('who wrote while a draft waits is named on its card, after its time to read', () => {
  const TWENTY = "I'm about twenty minutes away.";
  const SQUASH = 'Are you still up for squash at five?';
  const READ = 9_000;   // the draft's time to read (8 s for these words) and the lens's second
  const TELL = { for_fidget: 0.97, verb: 'tell' as const, person: 's_mia', sends: 0.9 };
  const DICTATED = { tell: [{ words: [`answers: 10\n${TWENTY}`] }] };
  const leoAt = (ms: number) => ({ arrived: true, arrive: { chat: 's_leo', text: SQUASH, afterMs: ms } });
  const wrote = (s: Awaited<ReturnType<typeof rig>>) => of(s.events, 'draft').map((d) => (d.wrote ?? []).map((p) => p.name));

  it('the same draft again naming Leo, once its time to read is over; his message comes when it goes, never before', async () => {
    const s = await rig({ hello: leoAt(3_000), lines: DICTATED, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(READ - 100);
    expect(wrote(s)).toEqual([[]]);
    await s.clock.advance(100);
    expect(wrote(s)).toEqual([[], ['Leo Salminen']]);
    const [first, again] = of(s.events, 'draft');
    expect(again).toEqual({ ...first, wrote: [{ name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 }] });
    await s.clock.advance(30_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'drop' }));
    await s.clock.advance(2_300);
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([SQUASH]);
  });

  it('a message that comes after its time to read is named at once', async () => {
    const s = await rig({ hello: leoAt(20_000), lines: DICTATED, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(19_999);
    expect(wrote(s)).toEqual([[]]);
    await s.clock.advance(1);
    expect(wrote(s)).toEqual([[], ['Leo Salminen']]);
  });

  it('each person once, and a second one makes it name both, in the order they wrote', async () => {
    let inbox: ReturnType<typeof writable> | null = null;
    const s = await rig({ hello: { arrived: true }, wrapInbox: (base) => (inbox = writable(base)), lines: DICTATED, judge: TELL });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await inbox!.write('s_leo', SQUASH, s.clock.now());
    await s.clock.advance(READ);
    await inbox!.write('s_leo', 'Or six?', s.clock.now());
    await flush();
    await inbox!.write('s_sophia', 'Did you water the plants?', s.clock.now());
    await flush();
    expect(wrote(s)).toEqual([[], ['Leo Salminen'], ['Leo Salminen', 'Sophia Lind']]);
  });

  it('not while a line of the wearer\'s is worked on, nor while his "Send it." holds it, nor while a send is out', async () => {
    const busy = await rig({ hello: leoAt(3_000), lines: DICTATED, judge: TELL, holdLine: 'think about it' });
    await busy.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await busy.clock.advance(8_000);
    void busy.session.onText(heard('Let me think about it for a second.'));
    await busy.clock.advance(3_000);   // its time to read is over while the line is still judged
    expect(wrote(busy)).toEqual([[]]);

    const queued = { status: 'queued' as const, certain: false };
    const out = await rig({ hello: leoAt(3_000), inbox: { deliveries: [queued, queued, queued, queued, queued, { status: 'sent', certain: true }] }, lines: DICTATED, judge: TELL });
    await out.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await out.clock.advance(8_500);
    void out.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    await out.clock.advance(1_500);
    expect(wrote(out)).toEqual([[]]);

    const voiced = await rig({ hello: leoAt(3_000), lines: { ...DICTATED, confirm: [{ words: ['Send.'] }] }, judge: TELL });
    await voiced.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await voiced.clock.advance(8_500);
    await voiced.session.onText(heard('Send it.'));
    await flush();
    expect(of(voiced.events, 'sendit')).toHaveLength(1);
    await voiced.clock.advance(1_000);
    expect(wrote(voiced)).toEqual([[]]);
  });

  it('on the reply he suggests for a new message too', async () => {
    const s = await rig({ hello: { arrive: { chat: 's_leo', text: SQUASH, afterMs: 22_000 } }, lines: { reply: [{ words: [WRITTEN] }] } });
    await s.clock.advance(20_000 + READ + 500);
    expect(wrote(s)).toEqual([[], ['Leo Salminen']]);
    expect(of(s.events, 'draft')[1]).toMatchObject({ arrived: true, suggested: true });
    expect(of(s.events, 'incoming')).toHaveLength(1);
  });
});

describe('her newer message on the wearer\'s draft stays with it when a line of his writes that draft again', () => {
  const CLOSE = 'Actually they close at 7, can you make it by 6:30?';
  const TWENTY = "I'm about twenty minutes away.";
  const WINE = "I'm about twenty minutes away, I'll bring the wine.";
  const ARRIVE = { arrived: true, arrive: { chat: 's_mia', text: CLOSE, afterMs: 6_000 } };
  const TELL = { for_fidget: 0.97, verb: 'tell' as const, person: 's_mia' };
  const SENDS = { for_fidget: 0.9, verb: 'none' as const, person: 'none', sends: 0.9 };
  type Draft = Extract<ServerEvent, { t: 'draft' }>;
  const newer = (d: Draft) => d.newer?.map((m) => m.text) ?? null;
  const shown = (s: Awaited<ReturnType<typeof rig>>) => of(s.events, 'draft').map((d) => [d.id, d.text, newer(d)]);

  /** "Tell Mia I'm about twenty minutes away.", her newer message on its draft, then a line the judge reads with this. */
  async function again(written: string, judge: Options['judge'], given: Options = {}, line = "Also say I'll bring the wine.") {
    const s = await rig({
      hello: ARRIVE, judge: TELL, ...given,
      // A line read as a change of the draft that waits goes to confirm first, which says Change.; a "Send it." after it, Send.
      lines: { tell: [{ words: [`answers: 10\n${TWENTY}`] }, { words: [written] }], confirm: [{ words: ['Change.'] }, { words: ['Send.'] }] },
    });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(6_000);
    expect(shown(s)).toEqual([['d1', TWENTY, null], ['d1', TWENTY, [CLOSE]]]);
    s.script.judge = judge;
    await s.session.onText(typed(line));
    await flush();
    return s;
  }

  it('a change: the changed draft comes again at once with her message above it, and a "Send it." is read in its light', async () => {
    const s = await again(`answers: 10\n${WINE}`, { ...TELL, edits: 0.92 });
    expect(shown(s).slice(2)).toEqual([['d2', WINE, null], ['d2', WINE, [CLOSE]]]);
    expect(of(s.events, 'draft').at(-1)).toMatchObject({ answers: { text: 'Are you on your way?' } });
    expect(of(s.events, 'incoming')).toEqual([]);
    s.script.judge = SENDS;
    await s.session.onText(heard('Send it.'));
    await flush();
    expect(JSON.stringify(s.calls('confirm').at(-1)?.params.messages)).toContain(CLOSE);
    expect(of(s.events, 'sendit')).toEqual([{ t: 'sendit', id: 'd2' }]);
  });

  it('a change the judge does not take: the old words come back with her message still above them', async () => {
    const s = await again(`answers: 10\n${WINE}`, { ...TELL, edits: 0.92 }, { rewritten: { [WINE]: 0.1 } });
    // The old draft itself comes back, as it was shown: the same id and words, her message above them.
    expect(shown(s).slice(2)).toEqual([['d1', TWENTY, [CLOSE]]]);
    expect(of(s.events, 'draft').at(-1)).toHaveProperty('age');
  });

  it('a change that names nothing it answers carries her message all the same', async () => {
    const s = await again(`answers: none\n${WINE}`, { ...TELL, edits: 0.92 });
    expect(shown(s).slice(2)).toEqual([['d2', WINE, null], ['d2', WINE, [CLOSE]]]);
  });

  it('a new message to her in its place carries it too; one that answers it carries nothing, since it is what that draft answers', async () => {
    const s = await again(`answers: 10\n${WINE}`, TELL);
    expect(shown(s).slice(2)).toEqual([['d2', WINE, null], ['d2', WINE, [CLOSE]]]);
    const t = await again(`answers: 10 11\nI can make it by 6:30, and I'll bring the wine.`, { ...TELL, edits: 0.92 });
    expect(of(t.events, 'draft').slice(2)).toEqual([expect.objectContaining({ id: 'd2', answers: expect.objectContaining({ text: CLOSE }) })]);
    expect(of(t.events, 'draft').at(-1)).not.toHaveProperty('newer');
  });

  it('a draft to someone else in its place carries nothing of hers', async () => {
    const s = await again(`answers: none\nI'll bring the wine.`, { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, {}, "Tell Anna I'll bring the wine.");
    expect(shown(s).slice(2)).toEqual([['d2', "I'll bring the wine.", null]]);
  });
});

describe('a line begun before the reply he suggests was on the lens never sends it by voice', () => {
  const SENDS = { for_fidget: 0.9, verb: 'none' as const, person: 'none', sends: 0.9 };
  const HELD_REPLY = { reply: [{ words: [WRITTEN], hold: true }], confirm: [{ words: ['Send.'] }] };

  it('"Send it." begun while the reply was still written: nothing is read for a send, and the reply still waits for a tap', async () => {
    const s = await arrived({ lines: HELD_REPLY, judge: SENDS });
    await s.session.heard('Send', false, 'self');
    await flush();
    s.anthropic.release();   // the reply lands while he is still saying the line
    await flush();
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ id: 'd1', arrived: true })]);
    await s.session.heard('Send it.', true, 'self');
    await flush();
    expect(s.calls('confirm')).toEqual([]);
    expect(of(s.events, 'sendit')).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(of(s.events, 'sending')).toEqual([{ t: 'sending', id: 'd1' }]);
  });

  it('one begun once the reply waited sends it, as before', async () => {
    const s = await arrived({ lines: HELD_REPLY, judge: SENDS });
    s.anthropic.release();
    await flush();
    await s.session.heard('Send', false, 'self');
    await s.session.heard('Send it.', true, 'self');
    await flush();
    expect(of(s.events, 'sendit')).toEqual([{ t: 'sendit', id: 'd1' }]);
  });

  it('nor is such a line read for a drop: the reply stays', async () => {
    const s = await arrived({ lines: { reply: [{ words: [WRITTEN], hold: true }], confirm: [{ words: ['Drop.'] }] }, judge: { for_fidget: 0.2, verb: 'none', person: 'none', drops: 0.9 } });
    await s.session.heard('No, don', false, 'self');
    s.anthropic.release();
    await flush();
    await s.session.heard("No, don't.", true, 'self');
    await flush();
    expect(s.calls('confirm')).toEqual([]);
    expect(of(s.events, 'dismiss')).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(of(s.events, 'sending')).toEqual([{ t: 'sending', id: 'd1' }]);
  });

  it('the wearer\'s own draft keeps its send by voice for a line begun while it was written', async () => {
    const s = await rig({
      lines: { tell: [{ words: ['answers: 10\nOn my way.'], hold: true }], confirm: [{ words: ['Send.'] }] },
      judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' },
    });
    void s.session.onText(typed('Tell Mia I am on my way.'));
    await flush();
    s.script.judge = SENDS;
    await s.session.heard('Send', false, 'self');
    s.anthropic.release();
    await flush();
    expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ id: 'd1', text: 'On my way.' })]);
    await s.session.heard('Send it.', true, 'self');
    await flush();
    expect(of(s.events, 'sendit')).toEqual([{ t: 'sendit', id: 'd1' }]);
  });
});
