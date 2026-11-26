// Who a line means: the namesakes a person may be taken for, and what is offered when no name is spelled close.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { InboxError, type Inbox, type InboxPerson } from '../src/inbox/types';
import {
  NAMES, NOW, ZONE, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter,
  type InboxScript, type JevScript, type RecordingInbox, type WriteScript,
} from './fakes';

type RigOptions = JevScript & InboxScript & { words?: string[]; writes?: WriteScript[]; names?: string[]; wrap?: (inbox: Inbox) => Inbox };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const jev = scriptedJev(opts);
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
const personOptions = (jev: ReturnType<typeof scriptedJev>) => {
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

async function session(script: JevScript & InboxScript & { lines: { words: string[]; hold?: boolean }[]; wrap?: (inbox: Inbox) => Inbox }) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = fakeAnthropic(script.lines);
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
  return { s, events, clock, fetch, anthropic, get sends() { return inbox?.sends ?? []; } };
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
    // Sofia's chat is tried and gives nothing: her card closes, and the draft to Sophia is on the lens again, whole.
    expect(after.filter((e) => e.t === 'person')).toEqual([{ t: 'person', person: { name: 'Sofia Marin', network: 'telegram', chat: 's_sofia', others: 1 } }]);
    expect(after.at(-2)).toEqual({ t: 'dismiss', why: 'not_for_fidget' });
    expect(after.at(-1)).toEqual(first);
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
    expect(after.at(-1)).toEqual(first);
    await t.s.onText(JSON.stringify({ t: 'send', draft: first.id }));
    expect(t.sends.map((x) => x.chat)).toEqual(['s_sophia']);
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
