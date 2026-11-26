// Who a line means: the namesakes a person may be taken for, and what is offered when no name is spelled close.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { InboxError, type Inbox, type InboxPerson } from '../src/inbox/types';
import type { Jev } from '../src/jev/client';
import { quoted } from '../src/quote';
import { userFor, type WriteJob } from '../src/writer/prompts';
import {
  NAMES, NOW, ZONE, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter,
  type InboxScript, type JevCall, type JevScript, type RecordingInbox, type WriteScript,
} from './fakes';

// recent: whom the judge picks when it is asked on its own which of the recent chats a line means (none when left out).
type RigOptions = JevScript & InboxScript & { words?: string[]; writes?: WriteScript[]; names?: string[]; wrap?: (inbox: Inbox) => Inbox; recent?: string };

/** The scripted judge, answering a person question asked on its own (the recent chats) with the rig's `recent` pick. */
function judge(opts: RigOptions) {
  const inner = scriptedJev(opts);
  const alone: JevCall[] = [];
  const jev: Jev = {
    async ask(state, questions) {
      const q = questions.person;
      if (Object.keys(questions).length !== 1 || q?.type !== 'choice') return inner.ask(state, questions);
      alone.push({ state, questions });
      const key = opts.recent !== undefined && opts.recent in q.criteria ? opts.recent : 'none';
      return { answers: { person: { choice: key, confidence: 0.9, probabilities: { [key]: 0.9 } } }, tokens: 100 };
    },
  };
  return Object.assign(jev, { calls: inner.calls, alone, release: inner.release });
}

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const jev = judge(opts);
  const writer = scriptedWriter(opts.writes ?? { words: opts.words });
  const recording = recordingInbox(() => NOW, opts);
  const inbox = opts.wrap ? opts.wrap(recording) : recording;
  let n = 0;
  const deps: TurnDeps = { inbox, jev, writer, emit, now: () => NOW, zone: ZONE, names: opts.names ?? NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, jev, inbox: recording };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, ...over });
const persons = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'person' ? [e.person] : []));
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const personOptions = (jev: ReturnType<typeof judge>) => {
  const q = jev.calls.find((c) => 'verb' in c.questions)?.questions.person;
  return q?.type === 'choice' ? Object.keys(q.criteria) : [];
};

describe('namesakes: only the people found for the same name heard count as another chat', () => {
  it('a message to Mia about Sophia offers no other chat, and other() changes nothing', async () => {
    const { deps, events, jev } = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, words: ["Sophia's train gets in tomorrow at 16:42."] });
    const turn = new Turn(deps, start());
    const first = await turn.final("Tell Mia when Sophia's train gets in.");
    expect(persons(events)).toEqual([{ name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 }]);
    expect(drafts(events)[0].person.others).toBe(0);
    // The judge is still offered everyone the line may mean.
    expect(personOptions(jev)).toEqual(['s_mia', 's_sophia', 's_sofia', 'none']);
    const mark = events.length;
    expect(await turn.other()).toEqual(first);
    expect(events).toHaveLength(mark);
  });

  it('a line naming Sophia alone keeps Sofia as another chat, and other() goes there and back', async () => {
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_sophia' }, writes: [{ words: ["I'm late."] }, { words: ["I'm late!"] }] });
    const turn = new Turn(deps, start());
    await turn.final("Tell Sophia I'm late.");
    expect(persons(events)).toEqual([{ name: 'Sophia Lind', network: 'telegram', chat: 's_sophia', others: 1 }]);
    const mark = events.length;
    expect(await turn.other()).toMatchObject({ kind: 'draft', person: { chat: 's_sofia' } });
    expect(persons(events.slice(mark))).toEqual([{ name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 }]);
    expect(writer.jobs[1]).toMatchObject({ kind: 'tell', to: 'Sofia Marin' });
    expect(await turn.other()).toMatchObject({ kind: 'draft', person: { chat: 's_sophia' } });
  });

  it("a name with an ending (Sophia's) still finds her namesake", async () => {
    const { deps, events } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sophia' }, scan: { 'My train gets in tomorrow at 16:42, platform 3': 0.95 }, words: ['Tomorrow at 16:42.'] });
    await new Turn(deps, start()).final("When does Sophia's train get in?");
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_sophia', others: 1 } });
  });

  it('a message to two people names neither as the other one\'s namesake', async () => {
    const { deps, events } = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' }, words: ["I'm running late."] });
    const turn = new Turn(deps, start());
    const first = await turn.final("Tell Jonas and Leo I'm running late.");
    expect(persons(events)).toEqual([{ name: 'Jonas Berg', network: 'telegram', chat: 's_jonas', others: 0 }]);
    expect(await turn.other()).toEqual(first);
  });

  it('two people one name finds are each other\'s namesakes, as an account\'s search gives them', async () => {
    const bobs: InboxPerson[] = [
      { name: 'Bob Stone', network: 'signal', chat: 'c_bob1', lastAt: '2026-11-24T15:00:00Z', unread: 0 },
      { name: 'Bob Rivers', network: 'slack', chat: 'c_bob2', lastAt: '2026-11-23T15:00:00Z', unread: 0 },
    ];
    const wrap = (inner: Inbox): Inbox => ({ ...inner, people: async (q) => (q === 'Bob' ? bobs : inner.people(q)), messages: async () => [] });
    const { deps, events } = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'c_bob1' }, words: ["I'm late."], wrap });
    const turn = new Turn(deps, start());
    await turn.final("Tell Bob I'm late.");
    expect(persons(events)).toEqual([{ name: 'Bob Stone', network: 'signal', chat: 'c_bob1', others: 1 }]);
    expect(await turn.other()).toMatchObject({ kind: 'draft', person: { chat: 'c_bob2' } });
  });

  it('an early pick from the words so far keeps the namesakes of the name it heard', async () => {
    const { deps, events } = rig({ partial: { for_fidget: 0.95, person: 's_sofia' }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_sofia' }, words: ["I'm late."] });
    const turn = new Turn(deps, start());
    turn.partial('Tell Sofia I');
    await turn.final("Tell Sofia I'm late.");
    expect(persons(events)).toEqual([{ name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 }]);
  });
});

// ---- a whole session on the sample inbox, with a scripted judge and writer ----

const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
const say = (text: string) => JSON.stringify({ t: 'say', text });

/**
 * How the stand-in judge answers whom else a line sends its words to: `pick` at `p` (0.98 when left out); `who`, the split between
 * the people it may be, when that is asked; held, the answer waits for release().
 */
interface AlsoScript { pick?: string; p?: number; who?: Record<string, number>; hold?: boolean }

type Criteria = Record<string, { criteria: Record<string, string> }>;

/** A Jev endpoint that answers whom else a line sends its words to as the script says, and everything else as jevFetch does. */
function alsoFetch(inner: typeof fetch, script: AlsoScript, asked: (line: string, questions: Criteria) => void, held: (() => void)[]): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { state?: { line?: string }; questions?: Criteria };
    const q = body.questions?.also;
    if (!q) return inner(input, init);
    asked(String(body.state?.line ?? ''), body.questions ?? {});
    if (script.hold) await new Promise<void>((resolve) => held.push(resolve));
    const key = script.pick !== undefined && script.pick in q.criteria ? script.pick : 'none';
    const p = script.p ?? 0.98;
    const answers: Record<string, unknown> = { also: { choice: key, confidence: p, probabilities: { [key]: p } } };
    const who = body.questions?.also_who;
    if (who && script.who) {
      const [top] = Object.entries(script.who).sort((a, b) => b[1] - a[1]);
      answers.also_who = { choice: top[0], confidence: top[1], probabilities: script.who };
    }
    return new Response(JSON.stringify({ model: 'jev-latest', answers, usage: { input_tokens: 100 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

type SessionScript = JevScript & InboxScript & { lines: { words: string[]; hold?: boolean }[]; wrap?: (inbox: Inbox) => Inbox; also?: string; alsoJudge?: AlsoScript; confirm?: string };

async function session(script: SessionScript) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const alsoAsked: string[] = [];
  const alsoQuestions: Criteria[] = [];
  const held: (() => void)[] = [];
  const fetch = alsoFetch(jevFetch(script), script.alsoJudge ?? { pick: script.also }, (line, questions) => {
    alsoAsked.push(line);
    alsoQuestions.push(questions);
  }, held);
  const anthropic = fakeAnthropic(script.lines, () => script.confirm);
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
    makeInbox: () => { inbox = recordingInbox(clock.now, script); return script.wrap ? script.wrap(inbox) : inbox; },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const s = new Session(deps);
  await s.onText(HELLO);
  const releaseAlso = () => held.splice(0).forEach((go) => go());
  return { s, events, clock, fetch, anthropic, alsoAsked, alsoQuestions, releaseAlso, get sends() { return inbox?.sends ?? []; } };
}

describe('namesakes on the lens', () => {
  it('a swipe up on the draft to Mia about Sophia\'s train brings no other chat, and the draft still sends', async () => {
    const t = await session({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: [{ words: ["answers: none\nSophia's train gets in tomorrow at 16:42."] }] });
    await t.s.onText(say("Tell Mia when Sophia's train gets in."));
    const [draft] = drafts(t.events);
    expect(draft.person).toMatchObject({ chat: 's_mia', others: 0 });
    const mark = t.events.length;
    await t.s.onText('{"t":"other"}');
    expect(t.events.slice(mark)).toEqual([]);
    await t.s.onText(JSON.stringify({ t: 'send', draft: draft.id }));
    expect(t.sends).toEqual([{ chat: 's_mia', text: "Sophia's train gets in tomorrow at 16:42.", key: draft.id }]);
  });
});

describe('a swipe up never loses the draft that waits', () => {
  const SOFIA_LATE = { judge: { for_fidget: 0.97, verb: 'tell' as const, person: 'none' } };

  it('when the next chat gives no draft, the draft that waited comes back as it was, and still sends', async () => {
    const t = await session({ ...SOFIA_LATE, lines: [{ words: ['answers: 39\nRunning late, sorry!'] }, { words: ['Nothing to send.'] }] });
    await t.s.onText(JSON.stringify({ t: 'say', text: 'Tell Sofia I am late', heard: true }));
    const [first] = drafts(t.events);
    expect(first.person).toMatchObject({ chat: 's_sophia', others: 1 });
    expect(first.answers).toMatchObject({ text: 'My train gets in tomorrow at 16:42, platform 3' });
    const mark = t.events.length;
    await t.s.onText('{"t":"other"}');
    const after = t.events.slice(mark);
    // Sofia's chat is tried and gives no words: a line the judge is sure asks him to write gets the question what to tell her, and
    // the draft to Sophia is on the lens again, whole, as it was first shown, with its age.
    expect(after.filter((e) => e.t === 'person')).toEqual([{ t: 'person', person: { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 } }]);
    expect(after.at(-2)).toMatchObject({ t: 'answer', text: 'What should I tell Sofia?' });
    expect(after.at(-1)).toEqual({ ...first, age: 0 });
    await t.s.onText(JSON.stringify({ t: 'send', draft: first.id }));
    expect(t.sends).toEqual([{ chat: 's_sophia', text: 'Running late, sorry!', key: first.id }]);
  });

  it('a typed line whose next chat gets only a question back brings the draft back too, and the next words are not its message', async () => {
    const t = await session({ ...SOFIA_LATE, lines: [{ words: ['answers: none\nRunning late, sorry!'] }, { words: ['Nothing to send.'] }, { words: ['answers: none\nOn my way.'] }] });
    await t.s.onText(say('Tell Sofia I am late'));
    const [first] = drafts(t.events);
    const mark = t.events.length;
    await t.s.onText('{"t":"other"}');
    const after = t.events.slice(mark);
    expect(after.some((e) => e.t === 'answer' && e.text === 'What should I tell Sofia?')).toBe(true);
    expect(after.at(-1)).toEqual({ ...first, age: 0 });
    // The question back left the lens with the draft's return: the words said next, a message naming nobody, go to the person on
    // the lens, Sophia, never to Sofia.
    await t.s.onText(say('On my way.'));
    expect(drafts(t.events.slice(mark)).filter((d) => d.person.chat === 's_sofia')).toEqual([]);
    expect(drafts(t.events).at(-1)).toMatchObject({ person: { chat: 's_sophia' }, text: 'On my way.' });
  });

  it('after the draft came back, the next swipe up goes on to the other chat, and the draft that waited is not written again', async () => {
    const t = await session({ ...SOFIA_LATE, lines: [{ words: ['answers: none\nRunning late, sorry!'] }, { words: ['Nothing to send.'] }, { words: ['answers: none\nLate, sorry!'] }] });
    await t.s.onText(JSON.stringify({ t: 'say', text: 'Tell Sofia I am late', heard: true }));
    const [first] = drafts(t.events);
    await t.s.onText('{"t":"other"}');
    expect(t.events.at(-1)).toEqual({ ...first, age: 0 });
    const mark = t.events.length;
    await t.s.onText('{"t":"other"}');
    const after = t.events.slice(mark);
    expect(after.flatMap((e) => (e.t === 'person' ? [e.person.chat] : []))).toEqual(['s_sofia']);
    expect(drafts(after)).toEqual([expect.objectContaining({ person: { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 }, text: 'Late, sorry!' })]);
    // From Sofia's draft, a swipe goes back to Sophia: the ring goes on from where the lens is.
    await t.s.onText('{"t":"other"}');
    expect(t.events.filter((e) => e.t === 'person').at(-1)).toMatchObject({ person: { chat: 's_sophia' } });
  });

  it('the draft that comes back keeps its minute', async () => {
    const t = await session({ ...SOFIA_LATE, lines: [{ words: ['answers: none\nRunning late, sorry!'] }, { words: ['Nothing to send.'] }] });
    await t.s.onText(JSON.stringify({ t: 'say', text: 'Tell Sofia I am late', heard: true }));
    const [first] = drafts(t.events);
    await t.clock.advance(30_000);
    await t.s.onText('{"t":"other"}');
    await t.clock.advance(31_000);
    await t.s.onText(JSON.stringify({ t: 'send', draft: first.id }));
    expect(t.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(t.sends).toEqual([]);
  });

  it('a drop while the next chat is written lets the draft go', async () => {
    const t = await session({ ...SOFIA_LATE, lines: [{ words: ['answers: none\nRunning late, sorry!'] }, { words: ['answers: none\nLate!'], hold: true }] });
    await t.s.onText(JSON.stringify({ t: 'say', text: 'Tell Sofia I am late', heard: true }));
    const [first] = drafts(t.events);
    const swipe = t.s.onText('{"t":"other"}');
    for (let i = 0; i < 20 && !t.events.some((e) => e.t === 'person' && e.person.chat === 's_sofia'); i += 1) await t.clock.advance(0);
    await t.s.onText('{"t":"drop"}');
    t.anthropic.release();
    await swipe;
    await t.clock.advance(0);
    expect(t.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(drafts(t.events)).toHaveLength(1);
    await t.s.onText(JSON.stringify({ t: 'send', draft: first.id }));
    expect(t.sends).toEqual([]);
  });
});

/** The inbox's first `times` people() calls fail as the Chesly API does when it is down for a moment; later ones work. */
function failsFirst(times: number) {
  return (inner: Inbox): Inbox => {
    let failed = 0;
    return {
      ...inner,
      async people(q) {
        if (failed < times) {
          failed += 1;
          throw new InboxError('down');
        }
        return inner.people(q);
      },
    };
  };
}

describe('a lookup that failed while the line came in', () => {
  it('is asked again by the whole line, which then finds Mia', async () => {
    const { deps, events } = rig({ partial: { for_fidget: 0.9, person: 's_mia' }, judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia' }, words: ["I'm running late."], wrap: failsFirst(1) });
    const turn = new Turn(deps, start({ held: true }));
    turn.partial('Tell Mia I am');
    expect(await turn.final('Tell Mia I am running late')).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: "I'm running late." });
    expect(events.some((e) => e.t === 'notfound')).toBe(false);
  });

  it('a second failure shows that Chesly is not answering, not that Mia is missing', async () => {
    const { deps, events } = rig({ partial: { for_fidget: 0.9, person: 's_mia' }, judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia' }, words: ["I'm running late."], wrap: failsFirst(2) });
    const turn = new Turn(deps, start({ held: true }));
    turn.partial('Tell Mia I am');
    expect(await turn.final('Tell Mia I am running late')).toEqual({ kind: 'nothing' });
    expect(events.at(-1)).toEqual({ t: 'error', kind: 'chesly_down' });
    expect(events.some((e) => e.t === 'notfound')).toBe(false);
  });

  /** The inbox's first people() call for this query fails as the Chesly API does when it is down for a moment; every other call works. */
  const failsOnceFor = (query: string) => (inner: Inbox): Inbox => {
    let failed = false;
    return {
      ...inner,
      async people(q) {
        if (q === query && !failed) {
          failed = true;
          throw new InboxError('down');
        }
        return inner.people(q);
      },
    };
  };

  it('one of two lookups failing leaves out neither person: the whole line asks both again, and the draft goes to whom the judge picks', async () => {
    for (const failing of ['Leo', 'Mia']) {
      const { deps, events, jev } = rig({
        partial: { for_fidget: 0.9, person: 's_mia' }, judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia' }, words: ['Leo is running late.'], wrap: failsOnceFor(failing),
      });
      const turn = new Turn(deps, start({ held: true }));
      turn.partial('Tell Mia that Leo is');
      const end = await turn.final('Tell Mia that Leo is running late');
      expect(personOptions(jev)).toEqual(['s_mia', 's_leo', 'none']);
      expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: 'Leo is running late.' });
      expect(drafts(events).map((d) => d.person.chat)).toEqual(['s_mia']);
    }
  });

  it('on the lens: a held line whose early lookup failed once becomes a draft to Mia', async () => {
    const t = await session({
      partial: { for_fidget: 0.9, person: 's_mia' }, judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia' },
      lines: [{ words: ["answers: none\nI'm running late."] }], wrap: failsFirst(1),
    });
    await t.s.onText(JSON.stringify({ t: 'hold', on: true }));
    await t.s.heard('Tell Mia I am', false, 'self');
    await t.clock.advance(0);
    await t.s.heard('Tell Mia I am running late', true, 'self');
    await t.clock.advance(0);
    expect(t.events.filter((e) => e.t === 'notfound')).toEqual([]);
    expect(drafts(t.events)).toEqual([expect.objectContaining({ text: "I'm running late.", person: expect.objectContaining({ chat: 's_mia' }) })]);
  });
});

describe('a name nobody in the inbox is spelled close to', () => {
  const offered = (jev: ReturnType<typeof judge>) => jev.alone.map((c) => { const q = c.questions.person; return q.type === 'choice' ? Object.keys(q.criteria) : []; });

  it('"Tell Ana I\'m on my way." is a draft to Anna, the judge picking her from the recent chats', async () => {
    const { deps, events, jev, inbox } = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', unlisted: 0.95 }, recent: 's_anna', words: ["I'm on my way."] });
    const end = await new Turn(deps, start()).final("Tell Ana I'm on my way.");
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_anna' }, text: "I'm on my way." });
    expect(persons(events)).toEqual([{ name: 'Anna Virtanen', network: 'telegram', chat: 's_anna', others: 0 }]);
    // The main judge call is as it was: nobody was spelled close, so it was offered nobody. The pick is a call of its own,
    // over the recent chats as the phone lists them, with the same line.
    expect(personOptions(jev)).toEqual(['none']);
    expect(offered(jev)).toEqual([['s_mia', 's_anna', 's_jonas', 's_sophia', 's_leo', 's_sofia', 'none']]);
    expect(jev.alone[0].state.line).toBe(quoted("Tell Ana I'm on my way."));
    expect(inbox.recents).toEqual([8]);
  });

  it('a question naming "Yonas" is answered from Jonas\'s chat', async () => {
    const { deps, events } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 'none', unlisted: 0.95 }, recent: 's_jonas',
      scan: { 'The client call moved to Thursday at 10': 0.95 }, words: ['Thursday at 10.'],
    });
    await new Turn(deps, start()).final('What did Yonas say about the client call?');
    expect(events.at(-1)).toMatchObject({ t: 'answer', text: 'Thursday at 10.', person: { chat: 's_jonas' }, source: { text: 'The client call moved to Thursday at 10' } });
  });

  it('a Finnish "Mialle" is a draft to Mia', async () => {
    const { deps } = rig({ judge: { for_fidget: 0.8, verb: 'tell', person: 'none', unlisted: 0.9 }, recent: 's_mia', words: ['Olen myöhässä.'] });
    expect(await new Turn(deps, start()).final('Sano Mialle että olen myöhässä.')).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
  });

  it('a friend\'s "Tell Ana I said hi" stays dark, and nobody is picked for it', async () => {
    const { deps, events, jev, writer } = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', same_talk: 0.9 }, recent: 's_anna', words: ['Hi from me!'] });
    const around = { talk: [{ who: 'self' as const, text: 'Say hi to everyone at home.', at: NOW.getTime() - 3000 }], shows: 'nothing' as const, spokeAgoMs: 3000, hushed: false, busy: false, before: null, incoming: null };
    expect(await new Turn(deps, start({ voice: 'other', around: () => around })).final('Tell Ana I said hi')).toEqual({ kind: 'nothing' });
    expect(events).toEqual([]);
    expect(jev.alone).toHaveLength(0);
    expect(writer.jobs).toHaveLength(0);
  });

  it('a name the recent chats do not hold ends as before: dark overheard, a card saying so when held', async () => {
    const heard = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', unlisted: 0.95 }, words: ['x'] });
    expect(await new Turn(heard.deps, start()).final("Tell Bob I'm on my way.")).toEqual({ kind: 'nothing' });
    expect(heard.events).toEqual([]);
    expect(heard.jev.alone).toHaveLength(1);
    const held = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', unlisted: 0.95 }, words: ['x'] });
    await new Turn(held.deps, start({ held: true })).final("Tell Bob I'm on my way.");
    expect(held.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Bob' });
  });

  it('nothing is picked for a question about the world, a name spelled close, or a line naming nobody', async () => {
    const world = rig({ judge: { for_fidget: 0.1, verb: 'ask', person: 'none', about: 'world', answerable: 0.95 }, recent: 's_leo', words: ['On 15 April 1452.'] });
    await new Turn(world.deps, start({ held: true })).final('When was Leonardo da Vinci born?');
    expect(world.jev.alone).toHaveLength(0);
    const close = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, recent: 's_anna', words: ['On my way.'] });
    expect(await new Turn(close.deps, start()).final("Tell Mia I'm on my way.")).toMatchObject({ person: { chat: 's_mia' } });
    expect(close.jev.alone).toHaveLength(0);
    const nobody = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none' }, recent: 's_anna', words: ['On my way.'] });
    expect(await new Turn(nobody.deps, start()).final("tell them I'm on my way")).toEqual({ kind: 'nothing' });
    expect(nobody.jev.alone).toHaveLength(0);
  });

  it('a question about the whole inbox picks nobody', async () => {
    const { deps, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'inbox' }, recent: 's_anna', words: ['Mia wrote last.'] });
    await new Turn(deps, start({ held: true })).final('Fidget, what did I miss in Paris?');
    expect(jev.alone).toHaveLength(0);
  });

  it('when the recent chats cannot be read, nobody is picked', async () => {
    const wrap = (inner: Inbox): Inbox => ({ ...inner, recent: async () => { throw new InboxError('down'); } });
    const { deps, events, jev } = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', unlisted: 0.95 }, recent: 's_anna', words: ['x'], wrap });
    await new Turn(deps, start({ held: true })).final("Tell Ana I'm on my way.");
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Ana' });
    expect(jev.alone).toHaveLength(0);
  });
});

describe('a question about one chat, when the line may mean more than one', () => {
  const VENUE = 'The venue is the old boathouse on Rantatie, doors at seven';
  /** Whose chat each scan read, in order, by the name its messages are written under. */
  const scannedChats = (jev: ReturnType<typeof judge>) => jev.calls.filter((c) => 'm0' in c.questions).map((c) => {
    const q = c.questions.m0;
    return NAMES.find((name) => q.instructions.includes(quoted(name))) ?? 'the wearer';
  });
  const steps = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'step' ? [e.step] : []));

  it('"What did Sofia say about the venue?" finds Sophia\'s message when that is where the answer is, never Not found', async () => {
    const { deps, events, writer, jev } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 's_sofia' }, scan: { [VENUE]: 0.95 }, words: ['The old boathouse on Rantatie, doors at seven.'],
    });
    const end = await new Turn(deps, start()).final('What did Sofia say about the venue?');
    expect(end).toEqual({ kind: 'answer', person: expect.objectContaining({ chat: 's_sophia' }) });
    // Sofia's chat holds nothing about a venue: the chat of the name she may be heard as is scanned, and the card turns to Sophia.
    expect(persons(events)).toEqual([
      { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 },
      { name: 'Sophia Lind', network: 'telegram', chat: 's_sophia', others: 1 },
    ]);
    expect(steps(events)).toEqual(['reading', 'further', 'writing']);
    expect(scannedChats(jev)).toEqual(['Sofia Marin', 'Sophia Lind']);
    expect(writer.jobs[0]).toMatchObject({ kind: 'ask', who: 'Sophia Lind' });
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_sophia', others: 1 }, source: { text: VENUE } });
    expect(events.some((e) => e.t === 'notfound')).toBe(false);
  });

  it('when the judge cannot tell which Sofia, both chats are scanned at once and the one with the answer is answered from', async () => {
    const { deps, events, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, scan: { [VENUE]: 0.95 }, words: ['The old boathouse on Rantatie.'] });
    await new Turn(deps, start()).final('What did Sofia say about the venue?');
    expect(scannedChats(jev).sort()).toEqual(['Sofia Marin', 'Sophia Lind']);
    expect(steps(events)).toEqual(['reading', 'writing']);
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_sophia' }, source: { text: VENUE } });
  });

  it('"What did Leo and Jonas say about Sunday?", with the judge reading neither, is answered from the chat whose hit is strongest', async () => {
    const { deps, events, writer } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 'none' },
      scan: { 'Is Leo still doing game night on Sunday? What time?': 0.7, 'Game night moved to Sunday, my place at six': 0.95 },
      words: ['Game night moved to Sunday, at his place at six.'],
    });
    await new Turn(deps, start()).final('What did Leo and Jonas say about Sunday?');
    // Jonas's chat is the newest, so the card names him first; Leo's message answers it best.
    expect(persons(events).map((p) => p.chat)).toEqual(['s_jonas', 's_leo']);
    expect(writer.jobs).toHaveLength(1);
    expect(writer.jobs[0]).toMatchObject({ kind: 'ask', who: 'Leo Salminen' });
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_leo', others: 0 }, source: { text: 'Game night moved to Sunday, my place at six' } });
  });

  const SUNDAY = { 'Is Leo still doing game night on Sunday? What time?': 0.7, 'Game night moved to Sunday, my place at six': 0.95 };
  const texts = (messages: { text: string }[]) => messages.map((m) => m.text);

  it('"What did Leo and Jonas say about Sunday?", with the judge reading neither: the writer reads both chats\' hits, the strongest first, so it never speaks for Jonas without his messages', async () => {
    const { deps, events, writer } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, scan: SUNDAY,
      writes: [{ words: ['Leo: game night Sunday at six, his place. Jonas asked if it is on.'], steps: [{ head: ['from', '4'] }] }],
    });
    await new Turn(deps, start()).final('What did Leo and Jonas say about Sunday?');
    expect(writer.jobs).toHaveLength(1);
    const job = writer.jobs[0] as Extract<WriteJob, { kind: 'ask' }>;
    expect(job).toMatchObject({ kind: 'ask', question: 'What did Leo and Jonas say about Sunday?', who: 'Leo Salminen', network: 'discord' });
    expect(texts(job.messages)).toEqual(['We almost had it', 'Game night moved to Sunday, my place at six']);
    expect(job.more?.map((c) => ({ who: c.who, network: c.network, texts: texts(c.messages) }))).toEqual([
      { who: 'Jonas Berg', network: 'telegram', texts: ['See you there', 'Is Leo still doing game night on Sunday? What time?'] },
    ]);
    // The writer's from line counts on across the chats: message 4 is Jonas's, so the card is his and the tap shows his message.
    expect(events.at(-1)).toMatchObject({
      t: 'answer', text: 'Leo: game night Sunday at six, his place. Jonas asked if it is on.',
      person: { chat: 's_jonas', others: 0 }, source: { from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?' },
    });
  });

  it('heard, with the first name picked while the words came in: the whole line read as naming neither still has both chats read', async () => {
    const { deps, writer } = rig({
      partial: { for_fidget: 0.9, person: 's_leo', asks: 0.9 }, judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, scan: SUNDAY,
      words: ['Leo: game night Sunday at six. Jonas asked if it is on.'],
    });
    const turn = new Turn(deps, start());
    turn.partial('What did Leo');
    await turn.final('What did Leo and Jonas say about Sunday?');
    const job = writer.jobs[0] as Extract<WriteJob, { kind: 'ask' }>;
    expect(job.who).toBe('Leo Salminen');
    expect(job.more?.map((c) => c.who)).toEqual(['Jonas Berg']);
  });

  it('when only one of the chats has a hit, the writer reads that chat alone', async () => {
    const { deps, writer } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, scan: { 'The venue is the old boathouse on Rantatie, doors at seven': 0.95 }, words: ['The old boathouse.'] });
    await new Turn(deps, start()).final('What did Sofia say about the venue?');
    expect(writer.jobs[0]).toMatchObject({ kind: 'ask', who: 'Sophia Lind' });
    expect('more' in writer.jobs[0]).toBe(false);
  });

  it('the ask writer is shown each chat under its own heading, numbered on, and told whose message each part comes from', () => {
    const one: WriteJob = {
      kind: 'ask', question: 'What did Leo and Jonas say about Sunday?', who: 'Leo Salminen', network: 'discord', now: '2026-11-25T13:00:00Z',
      messages: [
        { from: 'Leo Salminen', text: 'We almost had it', at: '2026-11-20T20:31:00Z', mine: true },
        { from: 'Leo Salminen', text: 'Game night moved to Sunday, my place at six', at: '2026-11-24T05:10:00Z', mine: false },
      ],
    };
    // One chat: as it always was, to the byte.
    expect(userFor(one, 'Europe/Helsinki')).toBe('The wearer asks: «What did Leo and Jonas say about Sunday?»\nIt is now Wednesday 25 November 2026, 15:00 (Europe/Helsinki).\n\nMessages from the chat with «Leo Salminen» on discord, oldest first, numbered:\n1. The wearer, Fri, 20 Nov 2026, 22:31: «We almost had it»\n2. «Leo Salminen», Tue, 24 Nov 2026, 07:10: «Game night moved to Sunday, my place at six»');
    const two: WriteJob = {
      ...one,
      more: [{
        who: 'Jonas Berg', network: 'telegram', messages: [
          { from: 'Jonas Berg', text: 'See you there', at: '2026-11-24T19:15:00Z', mine: true },
          { from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?', at: '2026-11-25T12:10:00Z', mine: false },
        ],
      }],
    };
    const u = userFor(two, 'Europe/Helsinki');
    expect(u).toContain('These messages come from more than one chat.');
    expect(u).toContain('2. «Leo Salminen», Tue, 24 Nov 2026, 07:10: «Game night moved to Sunday, my place at six»\n\nMessages from the chat with «Jonas Berg» on telegram, oldest first, numbered on:\n3. The wearer, Tue, 24 Nov 2026, 21:15: «See you there»\n4. «Jonas Berg», Wed, 25 Nov 2026, 14:10: «Is Leo still doing game night on Sunday? What time?»');
  });

  it('when the chat the judge picked has the answer, no other chat is read', async () => {
    const { deps, events, jev, inbox } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sofia' }, scan: { 'The report deadline is the 15th': 0.9 }, words: ['The 15th.'] });
    await new Turn(deps, start()).final('What did Sofia say about the deadline?');
    expect(scannedChats(jev)).toEqual(['Sofia Marin']);
    expect(inbox.reads.map((r) => r.chat)).toEqual(['s_sofia']);
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_sofia' } });
  });

  it('Not found comes only once the namesakes\' chats are scanned too, and names the person the judge picked', async () => {
    const { deps, events, jev, writer } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sofia' }, words: ['x'] });
    expect(await new Turn(deps, start()).final('What did Sofia say about the budget?')).toEqual({ kind: 'nothing' });
    expect(scannedChats(jev)).toEqual(['Sofia Marin', 'Sophia Lind']);
    expect(events.at(-1)).toEqual({ t: 'notfound', person: { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 } });
    expect(writer.jobs).toHaveLength(0);
  });

  it('a namesake\'s chat that cannot be read counts as no hit: the answer is as for the chat picked', async () => {
    const wrap = (inner: Inbox): Inbox => ({ ...inner, messages: async (chat, limit, before) => { if (chat === 's_sophia') throw new InboxError('down'); return inner.messages(chat, limit, before); } });
    const { deps, events } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sofia' }, scan: { [VENUE]: 0.95 }, words: ['x'], wrap });
    await new Turn(deps, start()).final('What did Sofia say about the venue?');
    expect(events.at(-1)).toEqual({ t: 'notfound', person: { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 } });
  });

  it('a swipe up from the answer asks the next chat alone', async () => {
    const { deps, events, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sofia' }, scan: { [VENUE]: 0.95 }, words: ['The old boathouse on Rantatie.'] });
    const turn = new Turn(deps, start());
    await turn.final('What did Sofia say about the venue?');
    const scans = scannedChats(jev).length;
    expect(await turn.other()).toEqual({ kind: 'nothing' });
    expect(scannedChats(jev).slice(scans)).toEqual(['Sofia Marin']);
    expect(events.at(-1)).toEqual({ t: 'notfound', person: { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 } });
  });

  it('a line about one person with no namesake reads that chat alone, as before', async () => {
    const { deps, events, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_jonas' }, words: ['x'] });
    await new Turn(deps, start()).final('What did Jonas say about the budget?');
    expect(scannedChats(jev)).toEqual(['Jonas Berg']);
    expect(steps(events)).toEqual(['reading', 'further']);
    expect(events.at(-1)).toMatchObject({ t: 'notfound', person: { chat: 's_jonas' } });
  });
});

describe('a message meant for two people: after the send, the same words for the second, for a tap', () => {
  const LATE = "I'm running late.";
  const TWO: SessionScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' }, also: 's_leo', lines: [{ words: [`answers: none\n${LATE}`] }] };
  const sendDraft = (id: string) => JSON.stringify({ t: 'send', draft: id });

  it('the draft to Leo comes once the sent card has stood, with the same words, and is sent only by its own tap', async () => {
    const t = await session(TWO);
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    const [jonas] = drafts(t.events);
    expect(jonas).toMatchObject({ person: { chat: 's_jonas', others: 0 }, text: LATE });
    expect(t.alsoAsked).toEqual([quoted("Tell Jonas and Leo I'm running late.")]);
    await t.s.onText(sendDraft(jonas.id));
    expect(t.events.at(-1)).toMatchObject({ t: 'sent', id: jonas.id });
    await t.clock.advance(2_499);
    expect(drafts(t.events)).toHaveLength(1);
    await t.clock.advance(1);
    const leo = drafts(t.events)[1];
    expect(leo).toEqual({ t: 'draft', id: expect.not.stringMatching(jonas.id), person: { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 }, text: LATE });
    expect(t.sends.map((x) => x.chat)).toEqual(['s_jonas']);
    await t.s.onText(sendDraft(leo.id));
    expect(t.sends).toEqual([{ chat: 's_jonas', text: LATE, key: jonas.id }, { chat: 's_leo', text: LATE, key: leo.id }]);
  });

  it('the offered draft never goes by itself: untouched, it waits its minute and goes', async () => {
    const t = await session(TWO);
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    await t.s.onText(sendDraft(drafts(t.events)[0].id));
    await t.clock.advance(2_500);
    const leo = drafts(t.events)[1];
    await t.clock.advance(61_000);
    await t.s.onText(sendDraft(leo.id));
    expect(t.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(t.sends.map((x) => x.chat)).toEqual(['s_jonas']);
  });

  it('the wearer\'s own words send the offered draft, as any draft that waits', async () => {
    const t = await session({ ...TWO, judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas', sends: 0.9 }, confirm: 'Send.' });
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    await t.s.onText(sendDraft(drafts(t.events)[0].id));
    await t.clock.advance(2_500);
    const leo = drafts(t.events)[1];
    await t.s.onText(JSON.stringify({ t: 'say', text: 'Send it.', heard: true }));
    expect(t.events.at(-1)).toEqual({ t: 'sendit', id: leo.id });
  });

  it('a change of the draft before its send keeps the offer: the words as changed and sent come for Leo', async () => {
    const TEN = "I'm running ten minutes late.";
    const script: SessionScript = { ...TWO, lines: [{ words: [`answers: none\n${LATE}`] }, { words: [`answers: none\n${TEN}`] }] };
    const t = await session(script);
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    const [jonas] = drafts(t.events);
    script.judge = { for_fidget: 0.97, verb: 'tell', person: 'none', edits: 0.9 };
    await t.s.onText(say('Make it ten minutes late.'));
    const changed = drafts(t.events).at(-1)!;
    expect(changed).toMatchObject({ person: { chat: 's_jonas' }, text: TEN });
    expect(changed.id).not.toBe(jonas.id);
    await t.s.onText(sendDraft(changed.id));
    expect(t.events.at(-1)).toMatchObject({ t: 'sent', id: changed.id });
    await t.clock.advance(2_500);
    expect(drafts(t.events).at(-1)).toMatchObject({ person: { chat: 's_leo', others: 0 }, text: TEN });
    expect(t.alsoAsked).toHaveLength(1);
  });

  it('a new message in the draft\'s place puts it behind with its offer: none after that message\'s send, the words for Leo after its own', async () => {
    const script: SessionScript = { ...TWO, lines: [{ words: [`answers: none\n${LATE}`] }, { words: ["answers: none\nI'm on my way."] }] };
    const t = await session(script);
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    const [jonas] = drafts(t.events);
    script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    await t.s.onText(say("Tell Mia I'm on my way."));
    const mia = drafts(t.events).at(-1)!;
    expect(mia.person.chat).toBe('s_mia');
    await t.s.onText(sendDraft(mia.id));
    await t.clock.advance(10_000);
    // The draft to Jonas is back once Mia's sent card has stood, and nothing is offered to Leo for Mia's message.
    expect(drafts(t.events).map((d) => d.person.chat)).toEqual(['s_jonas', 's_mia', 's_jonas']);
    expect(drafts(t.events).at(-1)).toMatchObject({ id: jonas.id, age: expect.any(Number) });
    await t.s.onText(sendDraft(jonas.id));
    await t.clock.advance(2_500);
    expect(drafts(t.events).at(-1)).toMatchObject({ person: { chat: 's_leo' }, text: LATE });
    expect(t.sends.map((x) => x.chat)).toEqual(['s_mia', 's_jonas']);
  });

  it('a second person whose name has a namesake: the judge reads the name once, the one the split puts first is offered, and a swipe up gives the same words to the other', async () => {
    const t = await session({
      judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' }, lines: [{ words: [`answers: none\n${LATE}`] }],
      alsoJudge: { pick: 's_sophia', who: { s_sofia: 0.62, s_sophia: 0.35, none: 0.03 } },
    });
    await t.s.onText(say("Tell Jonas and Sofia I'm running late."));
    const [jonas] = drafts(t.events);
    expect(jonas.person).toMatchObject({ chat: 's_jonas', others: 0 });
    // One option for the name heard, naming both people it may be, and the split between them beside it.
    const [asked] = t.alsoQuestions;
    expect(Object.keys(asked.also.criteria)).toEqual(['s_sophia', 'none']);
    expect(asked.also.criteria.s_sophia).toContain(quoted('Sophia Lind'));
    expect(asked.also.criteria.s_sophia).toContain(quoted('Sofia Marin'));
    expect(Object.keys(asked.also_who.criteria)).toEqual(['s_sophia', 's_sofia', 'none']);
    await t.s.onText(sendDraft(jonas.id));
    await t.clock.advance(2_500);
    const sofia = drafts(t.events)[1];
    expect(sofia).toMatchObject({ person: { name: 'Sofia Marin', chat: 's_sofia', others: 1 }, text: LATE });
    const writes = t.anthropic.calls.length;
    await t.s.onText('{"t":"other"}');
    const sophia = drafts(t.events)[2];
    expect(sophia).toMatchObject({ person: { name: 'Sophia Lind', chat: 's_sophia', others: 1 }, text: LATE });
    expect(sophia.id).not.toBe(sofia.id);
    await t.s.onText('{"t":"other"}');
    const back = drafts(t.events)[3];
    expect(back).toMatchObject({ person: { chat: 's_sofia', others: 1 }, text: LATE });
    expect(t.anthropic.calls.length).toBe(writes);
    // Only the draft on the lens can be sent, and only by its own tap.
    await t.s.onText(sendDraft(sophia.id));
    expect(t.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await t.s.onText(sendDraft(back.id));
    expect(t.sends.map((x) => x.chat)).toEqual(['s_jonas', 's_sofia']);
  });

  it('with no split to go by, the namesakes are offered newest first', async () => {
    const t = await session({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' }, lines: [{ words: [`answers: none\n${LATE}`] }], also: 's_sophia' });
    await t.s.onText(say("Tell Jonas and Sophia I'm running late."));
    await t.s.onText(sendDraft(drafts(t.events)[0].id));
    await t.clock.advance(2_500);
    expect(drafts(t.events)[1]).toMatchObject({ person: { chat: 's_sophia', others: 1 }, text: LATE });
  });

  it('the judge must read the second person at 0.9 or over: under it, nothing is offered', async () => {
    for (const [p, offers] of [[0.89, 1], [0.9, 2]] as const) {
      const t = await session({ ...TWO, alsoJudge: { pick: 's_leo', p } });
      await t.s.onText(say("Tell Jonas and Leo I'm running late."));
      await t.s.onText(sendDraft(drafts(t.events)[0].id));
      await t.clock.advance(10_000);
      expect(drafts(t.events)).toHaveLength(offers);
    }
  });

  it('a name without namesakes is asked as one option, with no split beside it', async () => {
    const t = await session(TWO);
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    const [asked] = t.alsoQuestions;
    expect(Object.keys(asked)).toEqual(['also']);
    expect(asked.also.criteria).toEqual({
      s_leo: `The line has the same message go to ${quoted('Leo Salminen')}, on discord, too, or to a name that sounds like it.`,
      none: 'The line has it go to nobody else in this list: it only speaks of them, or it is not clear.',
    });
  });

  it('a dropped draft, or a line that takes the lens during the sent card, brings no offer', async () => {
    const dropped = await session(TWO);
    await dropped.s.onText(say("Tell Jonas and Leo I'm running late."));
    await dropped.s.onText('{"t":"drop"}');
    await dropped.clock.advance(10_000);
    expect(drafts(dropped.events)).toHaveLength(1);
    const script: SessionScript = { ...TWO, lines: [{ words: [`answers: none\n${LATE}`] }, { words: ['from: 4\nAt eight.'] }] };
    const moved = await session(script);
    await moved.s.onText(say("Tell Jonas and Leo I'm running late."));
    await moved.s.onText(sendDraft(drafts(moved.events)[0].id));
    script.judge = { for_fidget: 0.97, verb: 'ask', person: 's_sophia' };
    script.scan = { "Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock": 0.95 };
    await moved.clock.advance(1_000);
    await moved.s.onText(say('What time is dinner with Sophia?'));
    await moved.clock.advance(10_000);
    expect(drafts(moved.events)).toHaveLength(1);
  });

  it('the judge\'s reading that comes only after a new line took the lens brings no offer', async () => {
    const script: SessionScript = { ...TWO, alsoJudge: { pick: 's_leo', hold: true }, lines: [{ words: [`answers: none\n${LATE}`] }, { words: ['from: 4\nAt eight.'] }] };
    const t = await session(script);
    await t.s.onText(say("Tell Jonas and Leo I'm running late."));
    await t.s.onText(sendDraft(drafts(t.events)[0].id));
    script.judge = { for_fidget: 0.97, verb: 'ask', person: 's_sophia' };
    script.scan = { "Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock": 0.95 };
    await t.clock.advance(1_000);
    await t.s.onText(say('What time is dinner with Sophia?'));
    expect(t.events.at(-1)).toMatchObject({ t: 'answer', text: 'At eight.' });
    t.releaseAlso();
    await t.clock.advance(25_000);
    expect(drafts(t.events)).toHaveLength(1);
  });

  it('off the record from the phone menu lets the offer go, during the sent card or before the send', async () => {
    const during = await session(TWO);
    await during.s.onText(say("Tell Jonas and Leo I'm running late."));
    await during.s.onText(sendDraft(drafts(during.events)[0].id));
    await during.clock.advance(500);
    await during.s.onText('{"t":"record","off":true}');
    await during.clock.advance(5_000);
    await during.s.onText('{"t":"record","off":false}');
    await during.clock.advance(5_000);
    expect(drafts(during.events)).toHaveLength(1);
    const before = await session(TWO);
    await before.s.onText(say("Tell Jonas and Leo I'm running late."));
    await before.s.onText('{"t":"record","off":true}');
    await before.s.onText(sendDraft(drafts(before.events)[0].id));
    expect(before.sends.map((x) => x.chat)).toEqual(['s_jonas']);
    await before.s.onText('{"t":"record","off":false}');
    await before.clock.advance(5_000);
    expect(drafts(before.events)).toHaveLength(1);
  });

  it('a line naming one person and their namesakes asks nobody else, and one that only speaks of someone gets no offer', async () => {
    const one = await session({ ...TWO, judge: { for_fidget: 0.97, verb: 'tell', person: 's_sophia' } });
    await one.s.onText(say("Tell Sophia I'm running late."));
    expect(one.alsoAsked).toEqual([]);
    const about = await session({ ...TWO, judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, also: undefined });
    await about.s.onText(say("Tell Mia when Sophia's train gets in."));
    expect(about.alsoAsked).toHaveLength(1);
    await about.s.onText(sendDraft(drafts(about.events)[0].id));
    await about.clock.advance(10_000);
    expect(drafts(about.events)).toHaveLength(1);
  });
});

describe('the scan is told whose chat it reads only when the line may name them otherwise', () => {
  /** Each scan's chat note, in order: the person it names, or null when it has none. */
  const notes = (jev: ReturnType<typeof judge>) => jev.calls.filter((c) => 'm0' in c.questions).map((c) => {
    const chat = c.state.chat;
    return typeof chat === 'string' ? NAMES.find((n) => chat.includes(quoted(n))) ?? chat : null;
  });

  it('a person picked from the recent chats: every scan of their chat says it is theirs', async () => {
    const { deps, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', unlisted: 0.95 }, recent: 's_jonas', scan: { 'The client call moved to Thursday at 10': 0.95 }, words: ['Thursday at 10.'] });
    await new Turn(deps, start()).final('What did Yonas say about the client call?');
    expect(notes(jev)).toEqual(['Jonas Berg']);
    expect(jev.alone[0].questions.person.type === 'choice' && jev.alone[0].questions.person.criteria.s_jonas).toBe('The name in the line is «Jonas Berg», on telegram, as heard or in another form.');
  });

  it('a namesake\'s chat says it is theirs; the chat of the person picked as spelled does not', async () => {
    const { deps, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sofia' }, scan: { 'The venue is the old boathouse on Rantatie, doors at seven': 0.95 }, words: ['The old boathouse.'] });
    await new Turn(deps, start()).final('What did Sofia say about the venue?');
    expect(notes(jev)).toEqual([null, 'Sophia Lind']);
  });

  it('a question about one person as spelled, and the chats the judge could not tell apart, carry no note', async () => {
    const one = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_jonas' }, scan: { 'Meet by the station clock at 17:40': 0.95 }, words: ['By the station clock.'] });
    await new Turn(one.deps, start()).final('Where did Jonas say to meet?');
    expect(notes(one.jev)).toEqual([null]);
    const two = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, scan: { 'Game night moved to Sunday, my place at six': 0.95 }, words: ['Sunday at six.'] });
    await new Turn(two.deps, start()).final('What did Leo and Jonas say about Sunday?');
    expect(notes(two.jev)).toEqual([null, null]);
  });

  it('a recent pick on a lens that shows someone else still scans the chat under its own person', async () => {
    const mia = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', lastAt: null, unread: 0 };
    const { deps, jev } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', unlisted: 0.95 }, recent: 's_jonas', scan: { 'The client call moved to Thursday at 10': 0.95 }, words: ['Thursday at 10.'] });
    await new Turn(deps, start({ lens: mia })).final('What did Yonas say about the client call?');
    const scan = jev.calls.find((c) => 'm0' in c.questions)!;
    expect(Object.values(scan.questions).every((q) => q.instructions.startsWith('«Jonas Berg» wrote') || q.instructions.startsWith('The viewer wrote'))).toBe(true);
  });
});
