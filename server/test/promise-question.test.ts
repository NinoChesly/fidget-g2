// A question about promises, spoken to him, never ends with nothing on the lens: read as a question, it is answered from the open
// promises before the promise keeper is tried; and a line the keeper reads as no promise goes on as whatever else the judge read.
import { describe, expect, it } from 'vitest';
import type { Pledge, ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { decide, type Signals } from '../src/engine/world';
import type { About, Verb } from '../src/jev/questions';
import type { Writer } from '../src/writer/claude';
import { systemFor } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

const QUESTION = 'What did Leo promise me?';
const LEO = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
const TICKETS: Pledge = {
  id: 'p1', text: 'Leo sends you the tickets in two hours.', mine: false, name: 'Leo', person: LEO, due: '2026-11-24T20:00:00+02:00', at: '2026-11-24T18:00:00+02:00', from: 'talk',
};
const ANSWER = 'Leo promised to send you the tickets by eight.';
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);

// ---- the rule ----

const pick = (choice: string, p = 0.95) => ({ choice, confidence: p, probabilities: { [choice]: p } });

/** A line in the wearer's voice with a dark lens: typed unless a test says otherwise. */
function line(s: { verb?: Verb; about?: About; pledge?: number; for_fidget?: number; named?: number }, over: Partial<Signals> = {}): Signals {
  return {
    answers: {
      for_fidget: { noul: s.for_fidget ?? 0.97 }, named: { noul: s.named ?? 0.1 }, verb: pick(s.verb ?? 'none'), about: pick(s.about ?? 'fact'),
      answerable: { noul: 0.1 }, person: pick('none'), pledge: { noul: s.pledge ?? 0.1 },
    },
    voice: 'self', held: true, nameAlone: false, saysName: false, person: false, stranger: false, shows: 'nothing', spokeAgoMs: null,
    hushed: false, busy: false, follow: null, incoming: false, drafting: false, ...over,
  };
}

const ASKED = { act: 'messages', about: 'promises', quiet: false, overheard: false };
const KEPT = { act: 'pledge', quiet: false };

describe('spoken to him, a question about promises that also reads as a promise', () => {
  it('read as a question, it goes to the promises answer before the promise keeper: typed, held or by his name', () => {
    expect(decide(line({ verb: 'ask', about: 'promises', pledge: 0.8 }))).toEqual(ASKED);
    expect(decide(line({ verb: 'ask', about: 'promises', pledge: 0.99 }))).toEqual(ASKED);
    expect(decide(line({ verb: 'ask', about: 'promises', pledge: 0.8, named: 0.95 }, { held: false, saysName: true }))).toEqual(ASKED);
  });

  it('with no question the judge is sure of, the keeper comes first; once it reads no promise, the line is the question about promises', () => {
    const unsure = line({ verb: 'none', about: 'promises', pledge: 0.8 });
    expect(decide(unsure)).toEqual(KEPT);
    expect(decide({ ...unsure, noPromise: true })).toEqual(ASKED);
  });

  it('a promise is still kept: a question about anything else, or a line that asks nothing, goes to the keeper', () => {
    expect(decide(line({ verb: 'none', about: 'fact', pledge: 0.9 }))).toEqual(KEPT);
    expect(decide(line({ verb: 'ask', about: 'fact', pledge: 0.9 }))).toEqual(KEPT);
    expect(decide(line({ verb: 'ask', about: 'world', pledge: 0.9 }))).toEqual(KEPT);
    expect(decide(line({ verb: 'none', about: 'promises', pledge: 0.69 }))).toEqual(ASKED);
  });

  it('a line read as no promise by its keeper goes on with what else the judge read: the world, a question about messages, a follow-up', () => {
    const no = (s: Parameters<typeof line>[0], over: Partial<Signals> = {}) => decide(line({ pledge: 0.9, ...s }, { noPromise: true, ...over }));
    expect(no({ verb: 'none', about: 'fact' })).toEqual({ act: 'world', quiet: false });
    expect(no({ verb: 'ask', about: 'world' })).toEqual({ act: 'world', quiet: false });
    expect(no({ verb: 'ask', about: 'fact' })).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: false });
    const after = line({ pledge: 0.9 }, { noPromise: true, follow: 'card' });
    after.answers.follows = { noul: 0.8 };
    expect(decide(after)).toEqual({ act: 'follow', quiet: false, overheard: false });
  });

  it('overheard, nothing moves: a question about promises wins only when the judge reads it as asked of him, and a promise is kept quietly', () => {
    const heard = { held: false };
    expect(decide(line({ verb: 'ask', about: 'promises', pledge: 0.8 }, heard))).toEqual({ ...ASKED, overheard: true });
    expect(decide(line({ verb: 'none', about: 'promises', pledge: 0.8 }, heard))).toEqual({ act: 'pledge', quiet: true });
    expect(decide(line({ verb: 'ask', about: 'promises', pledge: 0.8, for_fidget: 0.3 }, heard))).toEqual({ act: 'pledge', quiet: true });
  });
});

// ---- a turn ----

type RigOptions = JevScript & { writes?: WriteScript[]; writer?: Writer; open?: Pledge[] };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const jev = scriptedJev(opts);
  const scripted = scriptedWriter(opts.writes ?? {});
  let n = 0;
  const deps: TurnDeps = {
    inbox: recordingInbox(() => NOW), jev, writer: opts.writer ?? scripted, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}`,
    pledges: () => opts.open ?? [],
  };
  return { deps, events, writer: scripted, calls: jev.calls };
}

const typed = (over: Partial<TurnStart> = {}): TurnStart => ({ held: true, lens: null, ...over });
// The judge's pick of Leo under its bar: at the bar, a line for him with no verb it is sure of is taken as a question already.
const QUESTION_READ = { for_fidget: 0.97, person: 'none', about: 'promises' as const, pledge: 0.8 };

describe('typed "What did Leo promise me?", which the judge also reads as a promise', () => {
  it('read as a question: answered from the open promises, and the promise keeper is never asked', async () => {
    const r = rig({ judge: { ...QUESTION_READ, verb: 'ask' }, open: [TICKETS], writes: [{ words: [ANSWER] }] });
    const end = await new Turn(r.deps, typed()).final(QUESTION);
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['promises']);
    expect(r.writer.jobs[0]).toMatchObject({ question: QUESTION, open: [expect.objectContaining({ text: TICKETS.text, name: 'Leo' })] });
    expect(end).toEqual({ kind: 'answer', person: null });
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', text: ANSWER });
    expect(kinds(r.events)).not.toContain('dismiss');
  });

  it('with no question the judge is sure of: the keeper says Skip., and the line is answered from the promises instead of closing', async () => {
    const r = rig({ judge: { ...QUESTION_READ, verb: 'none' }, open: [TICKETS], writes: [{ words: ['Skip.'] }, { words: [ANSWER] }] });
    const end = await new Turn(r.deps, typed()).final(QUESTION);
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['pledge', 'promises']);
    expect(end).toEqual({ kind: 'answer', person: null });
    expect(kinds(r.events).filter((t) => t !== 'step')).toEqual(['catch', 'heard', 'catch', 'words', 'answer']);
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', text: ANSWER });
  });

  it('by his name, with no card out before the keeper: the same answer, and nothing of a promise on the lens', async () => {
    const r = rig({ judge: { ...QUESTION_READ, verb: 'none', named: 0.95 }, open: [TICKETS], writes: [{ words: ['Skip.'] }, { words: [ANSWER] }] });
    await new Turn(r.deps, typed({ held: false })).final(`Fidget, ${QUESTION.toLowerCase()}`);
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['pledge', 'promises']);
    expect(kinds(r.events).filter((t) => t !== 'step')).toEqual(['catch', 'heard', 'words', 'answer']);
    expect(kinds(r.events)).not.toContain('pledging');
  });
});

describe('a line spoken to him that its promise writer reads as no promise', () => {
  it('is answered as anything else spoken to him is: "I\'ll have the soup." gets his answer, never a closed card', async () => {
    const r = rig({ judge: { for_fidget: 0.2, verb: 'none', person: 'none', pledge: 0.8 }, writes: [{ words: ['Skip.'] }, { words: ['Enjoy it.'] }] });
    const end = await new Turn(r.deps, typed()).final("I'll have the soup.");
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['pledge', 'chat']);
    expect(end).toEqual({ kind: 'answer', person: null });
    expect(kinds(r.events)).not.toContain('dismiss');
  });

  it('a promise the writer writes is kept, in his card', async () => {
    const lines = 'Send Leo the deck by Friday.\nwho: Leo\ndue: none\nowed: them';
    const r = rig({ judge: { for_fidget: 0.2, verb: 'none', person: 'none', pledge: 0.9 }, writes: [{ words: ['Send Leo the deck by Friday.', lines] }] });
    const end = await new Turn(r.deps, typed()).final("I'll send Leo the deck by Friday.");
    expect(end).toEqual({ kind: 'pledge' });
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['pledge']);
    expect(r.events.at(-1)).toMatchObject({ t: 'pledge', quiet: false, pledge: { text: 'Send Leo the deck by Friday.', mine: true } });
  });

  it('overheard, a Skip. still ends dark with nothing written after it', async () => {
    const around = (): Around => ({ talk: [], shows: 'nothing', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null });
    const r = rig({ judge: { for_fidget: 0.1, verb: 'none', person: 'none', pledge: 0.8 }, writes: [{ words: ['Skip.'] }, { words: ['Enjoy it.'] }] });
    expect(await new Turn(r.deps, typed({ held: false, around })).final("I'll have the soup.")).toEqual({ kind: 'nothing' });
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['pledge']);
    expect(r.events).toEqual([]);
  });

  it('a writer whose promise words are out before its Skip. closes that card, and the line is not read on', async () => {
    const jobs: string[] = [];
    const writer: Writer = {
      async write(job, onWords) {
        jobs.push(job.kind);
        onWords('Have the soup.');
        return { ok: false, why: 'skipped' };
      },
    };
    const r = rig({ judge: { for_fidget: 0.2, verb: 'none', person: 'none', pledge: 0.8 }, writer });
    expect(await new Turn(r.deps, typed()).final("I'll have the soup.")).toEqual({ kind: 'nothing' });
    expect(jobs).toEqual(['pledge']);
    expect(r.events.slice(-3)).toEqual([{ t: 'pledging', said: "I'll have the soup." }, { t: 'words', text: 'Have the soup.' }, { t: 'dismiss', why: 'not_for_fidget', pledge: true }]);
  });
});

// ---- in a session ----

describe('a typed promise question in a session', () => {
  it('after Leo\'s promise is kept, "What did Leo promise me?" ends with its answer on the lens, whichever way the judge read it', async () => {
    for (const verb of ['ask', 'none'] as const) {
      const script: JevScript = { judge: { ...QUESTION_READ, verb } };
      const clock = fakeClock(NOW);
      const { events, emit } = recorder();
      // Read as a question, only the promises answer is written; else the keeper's Skip. comes first.
      const anthropic = fakeAnthropic(verb === 'ask' ? [{ words: [ANSWER] }] : [{ words: ['Skip.'] }, { words: [ANSWER] }]);
      let n = 0;
      const deps: SessionDeps = {
        anthropic, jevKey: 'jk_test', fetch: jevFetch(script), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
        newId: () => { n += 1; return `d${n}`; },
        sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true, earlyCatch: false,
        makeInbox: () => recordingInbox(clock.now),
        connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
      };
      const session = new Session(deps);
      await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] }));
      await session.onText(JSON.stringify({ t: 'pledges', open: [TICKETS] }));
      const mark = events.length;
      await session.onText(JSON.stringify({ t: 'say', text: QUESTION }));
      await clock.advance(0);
      const after = events.slice(mark);
      expect(after.at(-1), verb).toMatchObject({ t: 'answer', text: ANSWER });
      expect(kinds(after), verb).not.toContain('dismiss');
      expect(kinds(after), verb).not.toContain('pledge');
      expect(anthropic.calls.map((c) => c.system), verb).toEqual(verb === 'ask' ? [systemFor('promises')] : [systemFor('pledge'), systemFor('promises')]);
    }
  });
});
