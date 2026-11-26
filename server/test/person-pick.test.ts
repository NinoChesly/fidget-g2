// Who a line means: the namesakes a person may be taken for, and what is offered when no name is spelled close.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Inbox, InboxPerson } from '../src/inbox/types';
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

async function session(script: JevScript & InboxScript & { lines: { words: string[] }[] }) {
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
    makeInbox: () => { inbox = recordingInbox(clock.now, script); return inbox; },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const s = new Session(deps);
  await s.onText(HELLO);
  return { s, events, clock, fetch, get sends() { return inbox?.sends ?? []; } };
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
