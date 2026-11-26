// With a person's card on the lens, a line of the wearer's that is also read as a promise is with that person when the judge's
// likeliest pick for whom the line means is them: as a message to write it is a draft to them, and kept as a promise that names
// nobody it is kept with them, not with nobody.
import { describe, expect, it } from 'vitest';
import type { Pledge, ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Jev } from '../src/jev/client';
import { NAMES, NOW, ZONE, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, samplePerson, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

/** The judge's pick of a person in the main call, as its likeliest at this probability. */
const person = (key: string, p: number) => ({ choice: key, confidence: p, probabilities: { [key]: p, ...(key === 'none' ? {} : { none: 1 - p }) } });

type RigOptions = JevScript & { writes?: WriteScript[]; leaning?: [string, number]; open?: Pledge[] };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const scripted = scriptedJev(opts);
  const leaning = opts.leaning;
  const jev: Jev = leaning === undefined ? scripted : {
    async ask(state, questions, t) {
      const out = await scripted.ask(state, questions, t);
      return 'verb' in questions ? { ...out, answers: { ...out.answers, person: person(...leaning) } } : out;
    },
  };
  const writer = scriptedWriter(opts.writes ?? {});
  let n = 0;
  const deps: TurnDeps = {
    inbox: recordingInbox(() => NOW), jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}`, pledges: () => opts.open ?? [],
  };
  return { deps, events, writer };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, ...over });
/** An answer about someone is on the lens; nothing was said just before. */
const answered = (): Around => ({ talk: [], shows: 'answer', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null });
/** The promise writer's four lines. */
const kept = (text: string, who = 'none', owed: 'wearer' | 'them' = 'them', due = '2026-11-24T21:00'): WriteScript => ({ words: [text], result: { ok: true, text: `${text}\nwho: ${who}\ndue: ${due}\nowed: ${owed}` } });
const pledges = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'pledge' ? [e.pledge] : []));

const CALL_BACK = "I'll call her back tonight.";
const FRIDAY = "Tell her I'll be there on Friday.";
/** A promise the judge does not read as a message to write: no verb at its bar. */
const PROMISE = { for_fidget: 0.3, verb: 'none' as const, person: 'none', pledge: 0.9 };

describe('a promise heard with a person\'s card on the lens', () => {
  it(`"${CALL_BACK}" with Mia's card up, Mia the judge's likeliest pick under its bar: kept with Mia`, async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], writes: [kept('Call her back tonight.')] });
    expect(await new Turn(r.deps, start({ lens: mia, around: answered })).final(CALL_BACK)).toEqual({ kind: 'pledge' });
    expect(pledges(r.events)).toEqual([expect.objectContaining({ text: 'Call her back tonight.', mine: true, name: 'Mia', person: { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 } })]);
    expect(r.events.at(-1)).toMatchObject({ t: 'pledge', quiet: true });
  });

  it('picked at the bar it is the same, and so is one she made that the wearer tells of', async () => {
    const mia = await samplePerson('s_mia');
    const sure = rig({ judge: PROMISE, leaning: ['s_mia', 0.8], writes: [kept('Call her back tonight.')] });
    await new Turn(sure.deps, start({ lens: mia, around: answered })).final(CALL_BACK);
    expect(pledges(sure.events)).toEqual([expect.objectContaining({ mine: true, name: 'Mia', person: expect.objectContaining({ chat: 's_mia' }) })]);
    const owed = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], writes: [kept('They call you back tonight.', 'none', 'wearer')] });
    await new Turn(owed.deps, start({ lens: mia, around: answered })).final("She said she'd call me back tonight.");
    expect(pledges(owed.events)).toEqual([expect.objectContaining({ mine: false, name: 'Mia', person: expect.objectContaining({ chat: 's_mia' }) })]);
  });

  it('typed, the promise in his card is with her too', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], writes: [kept('Call her back tonight.')] });
    await new Turn(r.deps, start({ held: true, lens: mia })).final(CALL_BACK);
    expect(r.events.at(-1)).toMatchObject({ t: 'pledge', quiet: false, pledge: { name: 'Mia', person: { chat: 's_mia' } } });
  });
});

describe(`a heard "${FRIDAY}" with Mia's card up, also read as a promise, Mia the judge's likeliest pick`, () => {
  it('read as a message to write: a draft to Mia, as any message to her is', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', pledge: 0.75 }, leaning: ['s_mia', 0.55], writes: [{ words: ["I'll be there on Friday."] }] });
    expect(await new Turn(r.deps, start({ lens: mia, around: answered })).final(FRIDAY)).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: "I'll be there on Friday." });
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['tell']);
  });

  it('read as a promise and not, at its bar, as a message to write: kept with Mia, not with nobody', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: { for_fidget: 0.98, verb: 'none', person: 'none', pledge: 0.75 }, leaning: ['s_mia', 0.55], writes: [kept('Be there on Friday.', 'none', 'them', '2026-11-27T09:00')] });
    expect(await new Turn(r.deps, start({ lens: mia, around: answered })).final(FRIDAY)).toEqual({ kind: 'pledge' });
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['pledge']);
    expect(pledges(r.events)).toEqual([expect.objectContaining({ text: 'Be there on Friday.', mine: true, name: 'Mia', person: expect.objectContaining({ chat: 's_mia' }) })]);
  });
});

describe('what keeps a promise with nobody, or with whom its writer named', () => {
  it('nobody the judge\'s likeliest pick: "Sure, I\'ll send them to you in an hour." with Jonas\'s card up stays with nobody', async () => {
    const jonas = await samplePerson('s_jonas');
    const r = rig({ judge: { for_fidget: 0.6, verb: 'none', person: 'none', pledge: 0.98 }, leaning: ['none', 0.78], writes: [kept('Send the photos from Saturday.')] });
    await new Turn(r.deps, start({ lens: jonas, around: answered })).final("Sure, I'll send them to you in an hour.");
    expect(pledges(r.events)).toEqual([expect.objectContaining({ text: 'Send the photos from Saturday.', name: null, person: null })]);
  });

  it('the judge reads the line as meaning someone else, though the person on the lens is its likeliest pick: nobody', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: { ...PROMISE, someone_else: 0.9 }, leaning: ['s_mia', 0.55], writes: [kept('Call your brother on Sunday.')] });
    await new Turn(r.deps, start({ lens: mia, around: answered })).final("I'll call my brother on Sunday.");
    expect(pledges(r.events)).toEqual([expect.objectContaining({ name: null, person: null })]);
  });

  it('a promise whose writer names someone is with them, whoever is on the lens', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], writes: [kept('Send Leo the deck by Friday.', 'Leo', 'them', '2026-11-27T09:00')] });
    await new Turn(r.deps, start({ lens: mia, around: answered })).final("I'll send Leo the deck by Friday.");
    expect(pledges(r.events)).toEqual([expect.objectContaining({ name: 'Leo', person: expect.objectContaining({ chat: 's_leo' }) })]);
  });

  it('another voice\'s promise, owed to the wearer by whoever spoke, is not put on the person on the lens', async () => {
    const mia = await samplePerson('s_mia');
    const talk = [{ who: 'self' as const, text: 'Can someone ring her?', at: NOW.getTime() - 3_000 }];
    const r = rig({ judge: { ...PROMISE, same_talk: 0.9 }, leaning: ['s_mia', 0.55], writes: [kept('They call her back tonight.', 'none', 'wearer')] });
    await new Turn(r.deps, start({ lens: mia, voice: 'other', around: () => ({ ...answered(), talk, spokeAgoMs: 3_000 }) })).final(CALL_BACK);
    expect(pledges(r.events)).toEqual([expect.objectContaining({ mine: false, name: null, person: null })]);
  });

  it('with no card on the lens there is nobody to keep it with', async () => {
    const r = rig({ judge: PROMISE, writes: [kept('Call her back tonight.')] });
    await new Turn(r.deps, start()).final(CALL_BACK);
    expect(pledges(r.events)).toEqual([expect.objectContaining({ name: null, person: null })]);
  });
});

describe('a promise with the person on the lens, said again', () => {
  const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
  const OPEN: Pledge = { id: 'p1', text: 'Call her back tonight.', mine: true, name: 'Mia', person: MIA, due: '2026-11-24T21:00:00+02:00', at: '2026-11-24T17:00:00+02:00', from: 'talk' };

  it('heard, the judge reading it as the open one with her: nothing is kept twice and nothing shows', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], open: [OPEN], again: { [OPEN.text]: 0.9 }, writes: [kept('Ring her back this evening.')] });
    expect(await new Turn(r.deps, start({ lens: mia, around: answered })).final("I'll ring her back this evening.")).toEqual({ kind: 'nothing' });
    expect(r.events).toEqual([]);
  });

  it('typed, his card answers with the open promise, which keeps its id', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], open: [OPEN], again: { [OPEN.text]: 0.9 }, writes: [kept('Ring her back this evening.')] });
    await new Turn(r.deps, start({ held: true, lens: mia })).final("I'll ring her back this evening.");
    expect(r.events.at(-1)).toEqual({ t: 'pledge', pledge: OPEN, quiet: false });
  });

  it('read as another promise, it is kept beside the open one, with her', async () => {
    const mia = await samplePerson('s_mia');
    const r = rig({ judge: PROMISE, leaning: ['s_mia', 0.55], open: [OPEN], again: { [OPEN.text]: 0.05 }, writes: [kept('Bring her the charger tomorrow.', 'none', 'them', '2026-11-25T09:00')] });
    await new Turn(r.deps, start({ lens: mia, around: answered })).final("I'll bring her the charger tomorrow.");
    expect(pledges(r.events)).toEqual([expect.objectContaining({ text: 'Bring her the charger tomorrow.', name: 'Mia', person: expect.objectContaining({ chat: 's_mia' }) })]);
    expect(pledges(r.events)[0].id).not.toBe(OPEN.id);
  });
});

// ---- in a session ----

describe('in a session, after an answer about Mia', () => {
  it(`a heard "${CALL_BACK}" is kept with Mia`, async () => {
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'ask', person: 's_mia' }, scan: { "I'm wearing the yellow coat, you can't miss me": 0.9 } };
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    const inner = jevFetch(script);
    // The judge's person pick for the promise line: Mia its likeliest, under the bar.
    let lean: [string, number] | null = null;
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await inner(input, init);
      const asked = JSON.parse(String(init?.body ?? '{}')) as { questions?: Record<string, unknown> };
      if (lean === null || !asked.questions || !('verb' in asked.questions)) return res;
      const body = await res.json() as { answers: Record<string, unknown> };
      return new Response(JSON.stringify({ ...body, answers: { ...body.answers, person: person(...lean) } }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof globalThis.fetch;
    const anthropic = fakeAnthropic([
      { words: ['from: 2\nShe is wearing the yellow coat.'] },
      { words: ['Call her back tonight.\nwho: none\ndue: 2026-11-24T21:00\nowed: them'] },
    ]);
    let n = 0;
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
      newId: () => { n += 1; return `d${n}`; },
      sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
      makeInbox: () => recordingInbox(clock.now),
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText('{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}');
    await session.onText(JSON.stringify({ t: 'say', text: 'What did Mia say about her coat?' }));
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_mia' } });
    await clock.advance(3_000);
    script.judge = PROMISE;
    lean = ['s_mia', 0.55];
    await session.onText(JSON.stringify({ t: 'say', text: CALL_BACK, heard: true, who: 'self' }));
    await flush();
    expect(pledges(events)).toEqual([expect.objectContaining({ text: 'Call her back tonight.', mine: true, name: 'Mia', person: expect.objectContaining({ chat: 's_mia' }) })]);
  });
});
